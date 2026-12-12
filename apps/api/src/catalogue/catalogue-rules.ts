import { HttpException } from "@nestjs/common";
import { Prisma, type SlugTarget } from "@prisma/client";
import type { PrismaService } from "../core/prisma/prisma.service";

export const fail = (
  status: number,
  code: string,
  message: string,
  details?: object,
): never => {
  throw new HttpException({ code, message, details }, status);
};
export const missing = (label: string): never =>
  fail(404, "NOT_FOUND", `${label} was not found.`);
export const stale = (): never =>
  fail(409, "STALE_WRITE", "Someone else changed this record. Reload it before saving.");

export async function catalogueWrite<T>(
  db: PrismaService,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(work, {
        isolationLevel: "Serializable",
        timeout: 15_000,
      });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError)) throw e;
      if ((e.code === "P2034" || e.code === "P2028") && attempt < 2) continue;
      if (e.code === "P2034" || e.code === "P2028") return stale();
      if (e.code === "P2002")
        return fail(
          409,
          "DUPLICATE_VALUE",
          "A record already uses this slug, key or SKU.",
        );
      if (e.code === "P2003")
        return fail(
          409,
          "REFERENCE_CONFLICT",
          "Another record still references this item.",
        );
      if (e.code === "P2025") return stale();
      throw e;
    }
  }
}

export function slugFromName(value: string): string {
  const slug = value
    .normalize("NFD")
    .toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
    .replace(/^[\p{M}-]+|[-]+$/gu, "");
  return fitSlug(slug, 80) || "item";
}

function fitSlug(slug: string, length: number) {
  const clipped = slug.slice(0, length);
  // A JS string can end in the first half of a surrogate pair after slicing.
  return clipped.replace(/[\uD800-\uDBFF]$/, "").replace(/-+$/, "");
}

export async function chooseSlug(
  explicit: string | undefined,
  fallback: string,
  unavailable: (slug: string) => Promise<boolean>,
): Promise<string> {
  const base = explicit ?? slugFromName(fallback);
  for (let n = 1; n <= (explicit === undefined ? 100 : 1); n++) {
    const suffix = n === 1 ? "" : `-${n}`;
    const slug = fitSlug(base, 80 - suffix.length) + suffix;
    if (!(await unavailable(slug))) return slug;
  }
  return fail(
    409,
    "SLUG_TAKEN",
    "That address is already in use. Choose a different slug.",
  );
}

export const parentPath = (slug: string) => `/c/${slug}`;
export const categoryPath = (parent: string, slug: string) => `/c/${parent}/${slug}`;
export const productPath = (slug: string) => `/p/${slug}`;

export async function redirectedElsewhere(
  tx: Prisma.TransactionClient,
  fromPath: string,
  targetType: SlugTarget,
  targetId?: string,
) {
  const record = await tx.slugRedirect.findUnique({
    where: { fromPath },
    select: { targetType: true, targetId: true },
  });
  return (
    record !== null && (record.targetType !== targetType || record.targetId !== targetId)
  );
}

export async function recordRedirect(
  tx: Prisma.TransactionClient,
  targetType: SlugTarget,
  targetId: string,
  previous: string,
  next: string,
) {
  if (previous === next) return;
  if (await redirectedElsewhere(tx, next, targetType, targetId))
    return fail(409, "SLUG_TAKEN", "That address belongs to another record's redirect.");
  // Restore of a former address must not point it at itself. Other history resolves
  // directly by stable ID, so repeated moves never create a redirect chain.
  await tx.slugRedirect.deleteMany({ where: { fromPath: next, targetType, targetId } });
  await tx.slugRedirect.upsert({
    where: { fromPath: previous },
    create: { fromPath: previous, targetType, targetId },
    update: {},
  });
}

export function checkVariantPrice(
  retail: number,
  compareAt: number | null,
  wholesale: number | null,
) {
  if (compareAt !== null && compareAt < retail)
    return fail(
      400,
      "INVALID_COMPARISON_PRICE",
      "The comparison price cannot be below the retail price.",
    );
  if (wholesale !== null && wholesale > retail)
    return fail(
      400,
      "INVALID_WHOLESALE_PRICE",
      "The wholesale price cannot exceed the retail price.",
    );
}

export function checkVariantOptions(
  definitions: readonly { name: string; values: readonly string[] }[],
  selected: Record<string, string>,
) {
  if (
    definitions.length !== Object.keys(selected).length ||
    definitions.some(({ name, values }) => !values.includes(selected[name] ?? ""))
  ) {
    return fail(
      400,
      "INVALID_VARIANT_OPTIONS",
      "Choose one allowed value for every product option.",
    );
  }
}

export function checkCategorySelection(ids: readonly string[], primary: string | null) {
  if (
    (ids.length === 0 && primary !== null) ||
    (ids.length > 0 && (primary === null || !ids.includes(primary)))
  ) {
    return fail(
      400,
      "PRIMARY_CATEGORY_REQUIRED",
      "Select one of the assigned categories as the primary category.",
    );
  }
}

export function publicationProblems(product: {
  name: string;
  slug: string;
  categories: readonly {
    isPrimary: boolean;
    category: { status: string; parent: { status: string } };
  }[];
  variants: readonly {
    status: string;
    retailPricePaise: number;
    sku: string;
    inventory: { lowStockLevel: number } | null;
  }[];
  media: readonly unknown[];
}) {
  const problems: { code: string; message: string }[] = [];
  if (!product.name.trim())
    problems.push({ code: "NO_NAME", message: "Enter a product name." });
  if (!product.slug.trim())
    problems.push({ code: "NO_SLUG", message: "Enter a URL slug." });
  if (!product.categories.length)
    problems.push({ code: "NO_CATEGORY", message: "Assign at least one category." });
  const primary = product.categories.filter(({ isPrimary }) => isPrimary);
  if (primary.length !== 1) {
    problems.push({
      code: "PRIMARY_REQUIRED",
      message: "Choose exactly one primary category.",
    });
  } else if (
    primary[0]?.category.status !== "PUBLISHED" ||
    primary[0].category.parent.status !== "PUBLISHED"
  ) {
    problems.push({
      code: "PRIMARY_NOT_PUBLISHED",
      message: "Publish the primary category and its parent first.",
    });
  }
  const active = product.variants.filter(({ status }) => status === "ACTIVE");
  if (!active.length)
    problems.push({ code: "NO_VARIANT", message: "Add an active variant." });
  if (
    active.some(
      ({ sku, retailPricePaise, inventory }) =>
        !sku || retailPricePaise <= 0 || !inventory,
    )
  ) {
    problems.push({
      code: "INVALID_VARIANT",
      message: "Every active variant needs a SKU, retail price and inventory record.",
    });
  }
  if (!product.media.length)
    problems.push({ code: "NO_IMAGE", message: "Add at least one image." });
  return problems;
}
