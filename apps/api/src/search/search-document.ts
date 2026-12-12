import type { Prisma } from "@prisma/client";
import type { SearchHit } from "@shopbns/types";

const activeRetailVariant = { status: "ACTIVE", retailPricePaise: { gt: 0 } } as const;
export const searchableProduct = {
  status: "PUBLISHED",
  variants: { some: activeRetailVariant },
} satisfies Prisma.ProductWhereInput;

export const searchProductSelect = {
  id: true,
  status: true,
  name: true,
  slug: true,
  description: true,
  shortDescription: true,
  tags: true,
  categories: {
    where: { category: { status: "PUBLISHED", parent: { status: "PUBLISHED" } } },
    orderBy: [{ isPrimary: "desc" }, { categoryId: "asc" }],
    select: { category: { select: { name: true, parent: { select: { name: true } } } } },
  },
  variants: {
    where: activeRetailVariant,
    orderBy: { sku: "asc" },
    select: {
      sku: true,
      options: true,
      retailPricePaise: true,
      inventory: { select: { onHand: true, held: true } },
    },
  },
} satisfies Prisma.ProductSelect;

export type SearchProduct = Prisma.ProductGetPayload<{
  select: typeof searchProductSelect;
}>;
export type SearchDocument = SearchHit & { description: string; tags: string[] };

export const HIT_FIELDS = [
  "id",
  "slug",
  "name",
  "shortDescription",
  "categoryNames",
  "parentCategoryNames",
  "skus",
  "variantValues",
  "retailPriceFromPaise",
  "inStock",
] as const satisfies readonly (keyof SearchHit)[];

function publicOptionValues(options: Prisma.JsonValue): string[] {
  if (!options || typeof options !== "object" || Array.isArray(options)) return [];
  // Variant options are public labels. Do not pass through keys, nested JSON, or reserved fields.
  return Object.entries(options).flatMap(([key, value]) => {
    const canonicalKey = key.toLowerCase().replace(/[^a-z]/g, "");
    if (
      /wholesale|moq|minimumorder|internal|private|^cost|^onhand|^held|stock|quantity/.test(
        canonicalKey,
      )
    )
      return [];
    return typeof value === "string" && value.length <= 120 && value.trim()
      ? [value.trim()]
      : [];
  });
}

export function toSearchDocument(product: SearchProduct): SearchDocument | null {
  const [firstVariant] = product.variants;
  if (product.status !== "PUBLISHED" || !firstVariant) return null;
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    shortDescription: product.shortDescription,
    description: product.description,
    tags: [...product.tags],
    categoryNames: [...new Set(product.categories.map(({ category }) => category.name))],
    parentCategoryNames: [
      ...new Set(product.categories.map(({ category }) => category.parent.name)),
    ],
    skus: product.variants.map(({ sku }) => sku),
    variantValues: [
      ...new Set(product.variants.flatMap(({ options }) => publicOptionValues(options))),
    ].sort(),
    retailPriceFromPaise: product.variants.reduce(
      (min, variant) => Math.min(min, variant.retailPricePaise),
      firstVariant.retailPricePaise,
    ),
    inStock: product.variants.some(({ inventory }) =>
      Boolean(inventory && inventory.onHand > inventory.held),
    ),
  };
}
