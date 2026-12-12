import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  StoreHttpsUrl,
  type ContentPreviewImage,
  type ContentReferenceKind,
  type ContentReferenceOption,
  type StoreContentTarget,
  type StoreContentUpdate,
} from "@shopbns/types";

interface ReferenceUse {
  kind: ContentReferenceKind | "PAGE";
  id: string;
  field: string;
}

export interface ResolvedReferences {
  options: ContentReferenceOption[];
  links: Map<string, { label: string; href: string }>;
  images: Map<string, ContentPreviewImage>;
}

const catalogueSelect = { id: true, name: true, slug: true, status: true } as const;
const categorySelect = {
  ...catalogueSelect,
  parent: { select: { name: true, slug: true } },
} as const;
const mediaOptionSelect = { id: true, alt: true } as const;
const mediaPath = /^\/v1\/media\/[a-z\d_-]+\/(?:original|1200|800|400)\.webp$/i;
const loopbackImage =
  /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?(\/v1\/media\/[^?]+)$/i;
const refKindLabel = {
  PARENT_CATEGORY: "parent category",
  CATEGORY: "category",
  PRODUCT: "product",
  MEDIA: "image",
  PAGE: "page",
} as const;

type CatalogueRow = Prisma.ParentCategoryGetPayload<{ select: typeof catalogueSelect }>;
type CategoryRow = Prisma.CategoryGetPayload<{ select: typeof categorySelect }>;

type RefQuery = Pick<
  Prisma.TransactionClient,
  "parentCategory" | "category" | "product" | "media"
>;

export const referenceKey = (kind: ReferenceUse["kind"], id: string) => `${kind}:${id}`;

export function mediaImage(row: {
  url: string;
  alt: string;
}): ContentPreviewImage | null {
  const https = StoreHttpsUrl.safeParse(row.url);
  if (https.success) return { url: https.data, alt: row.alt };
  // The filesystem provider uses the API's public WebP route, including HTTP on loopback during development.
  const path = loopbackImage.exec(row.url)?.[1] ?? row.url;
  return mediaPath.test(path) ? { url: row.url, alt: row.alt } : null;
}

export function collectReferences(content: StoreContentUpdate): ReferenceUse[] {
  const refs: ReferenceUse[] = [];
  const add = (kind: ReferenceUse["kind"], id: string | null, field: string) => {
    if (id !== null) refs.push({ kind, id, field });
  };
  const addTarget = (target: StoreContentTarget | null, field: string) => {
    if (target !== null && target.kind !== "URL")
      add(target.kind, target.value, `${field}.value`);
  };
  addTarget(content.announcement.target, "announcement.target");
  content.banners.forEach((banner, index) => {
    const field = `banners.${index}`;
    add("MEDIA", banner.imageId, `${field}.imageId`);
    add("MEDIA", banner.mobileImageId, `${field}.mobileImageId`);
    addTarget(banner.target, `${field}.target`);
  });
  content.featuredCategories.forEach((item, index) =>
    add(item.kind, item.id, `featuredCategories.${index}.id`),
  );
  content.featuredProducts.forEach((id, index) =>
    add("PRODUCT", id, `featuredProducts.${index}`),
  );
  for (const location of ["HEADER", "FOOTER"] as const) {
    content.menus[location].forEach((item, index) => {
      const field = `menus.${location}.${index}`;
      addTarget(item.target, `${field}.target`);
      item.items.forEach((child, childIndex) =>
        addTarget(child.target, `${field}.items.${childIndex}.target`),
      );
    });
  }
  return refs;
}

function catalogueOption(
  kind: "PARENT_CATEGORY" | "PRODUCT",
  row: CatalogueRow,
): ContentReferenceOption {
  return { kind, id: row.id, label: row.name, detail: row.slug, status: row.status };
}
function categoryOption(row: CategoryRow): ContentReferenceOption {
  return {
    kind: "CATEGORY",
    id: row.id,
    label: row.name,
    detail: row.parent.name,
    status: row.status,
  };
}
function imageOption(row: { id: string; alt: string }): ContentReferenceOption {
  return { kind: "MEDIA", id: row.id, label: row.alt || "Image", detail: row.id };
}

export async function loadReferences(
  db: RefQuery,
  uses: ReferenceUse[],
  publicOnly = false,
): Promise<ResolvedReferences> {
  const ids = (kind: ContentReferenceKind) => [
    ...new Set(uses.filter((ref) => ref.kind === kind).map((ref) => ref.id)),
  ];
  const parents = ids("PARENT_CATEGORY");
  const categories = ids("CATEGORY");
  const products = ids("PRODUCT");
  const media = ids("MEDIA");
  const published = { status: "PUBLISHED" } as const;
  const [parentRows, categoryRows, productRows, mediaRows] = await Promise.all([
    parents.length
      ? db.parentCategory.findMany({
          where: { id: { in: parents }, ...(publicOnly ? published : {}) },
          select: catalogueSelect,
        })
      : [],
    categories.length
      ? db.category.findMany({
          where: {
            id: { in: categories },
            ...(publicOnly ? { ...published, parent: published } : {}),
          },
          select: categorySelect,
        })
      : [],
    products.length
      ? db.product.findMany({
          where: {
            id: { in: products },
            ...(publicOnly
              ? {
                  ...published,
                  categories: {
                    some: {
                      isPrimary: true,
                      category: { ...published, parent: published },
                    },
                  },
                }
              : {}),
          },
          select: {
            ...catalogueSelect,
            categories: {
              where: { isPrimary: true },
              select: { categoryId: true },
              take: 2,
            },
          },
        })
      : [],
    media.length
      ? db.media.findMany({
          where: { id: { in: media } },
          select: { ...mediaOptionSelect, url: true },
        })
      : [],
  ]);
  const result: ResolvedReferences = { options: [], links: new Map(), images: new Map() };
  const add = (option: ContentReferenceOption, href: string) => {
    if (publicOnly)
      result.links.set(referenceKey(option.kind, option.id), {
        label: option.label,
        href,
      });
    else result.options.push(option);
  };
  parentRows.forEach((row) =>
    add(catalogueOption("PARENT_CATEGORY", row), `/c/${encodeURIComponent(row.slug)}`),
  );
  categoryRows.forEach((row) =>
    add(
      categoryOption(row),
      `/c/${encodeURIComponent(row.parent.slug)}/${encodeURIComponent(row.slug)}`,
    ),
  );
  productRows.forEach((row) => {
    if (publicOnly && row.categories.length !== 1) return;
    add(catalogueOption("PRODUCT", row), `/p/${encodeURIComponent(row.slug)}`);
  });
  mediaRows.forEach((row) => {
    if (!publicOnly) result.options.push(imageOption(row));
    else {
      const image = mediaImage(row);
      if (image) result.images.set(row.id, image);
    }
  });
  return result;
}

export function requireReferences(
  uses: ReferenceUse[],
  content: StoreContentUpdate,
  references: ContentReferenceOption[],
) {
  const available = new Set(references.map((ref) => referenceKey(ref.kind, ref.id)));
  content.pages.forEach((page) => available.add(referenceKey("PAGE", page.id)));
  const missing = uses.find((ref) => !available.has(referenceKey(ref.kind, ref.id)));
  if (missing)
    throw new BadRequestException({
      code: "INVALID_CONTENT_REFERENCE",
      field: missing.field,
      message: `A selected ${refKindLabel[missing.kind]} no longer exists. Choose another or remove its link.`,
    });
}

export async function searchReferences(
  db: RefQuery,
  kind: ContentReferenceKind,
  q: string,
): Promise<ContentReferenceOption[]> {
  const match = { contains: q, mode: "insensitive" } as const;
  const catalogueWhere = q.length
    ? { OR: [{ id: q }, { name: match }, { slug: match }] }
    : {};
  const query = {
    where: catalogueWhere,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 20,
  } satisfies Prisma.ProductFindManyArgs;
  switch (kind) {
    case "PARENT_CATEGORY":
      return (
        await db.parentCategory.findMany({ ...query, select: catalogueSelect })
      ).map((row) => catalogueOption(kind, row));
    case "CATEGORY":
      return (await db.category.findMany({ ...query, select: categorySelect })).map(
        categoryOption,
      );
    case "PRODUCT":
      return (await db.product.findMany({ ...query, select: catalogueSelect })).map(
        (row) => catalogueOption(kind, row),
      );
    case "MEDIA":
      return (
        await db.media.findMany({
          where: q.length ? { OR: [{ id: q }, { alt: match }] } : {},
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          take: 20,
          select: mediaOptionSelect,
        })
      ).map(imageOption);
  }
}
