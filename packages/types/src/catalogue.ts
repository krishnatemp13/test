import { z } from "zod";

const noNullByte = (value: string) => !value.includes("\0");
const text = (max: number) => z.string().trim().max(max).refine(noNullByte);
const nonempty = (max: number) => z.string().trim().min(1).max(max).refine(noNullByte);
const optionalText = (max: number) =>
  text(max)
    .transform((v) => v || null)
    .nullable()
    .optional();
const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,127}$/i);
const reservedKeys = new Set(
  Object.getOwnPropertyNames(Object.prototype).map((key) => key.toLowerCase()),
);
const key = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,47}$/)
  .refine((value) => !reservedKeys.has(value));
const slug = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:-[\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*$/u)
  .transform((v) => v.normalize("NFC").toLowerCase());
const version = z.number().int().positive().max(2_147_483_647);
const sortOrder = z.number().int().min(0).max(1_000_000);
const positiveAmount = z.number().int().min(1).max(2_147_483_647);
const nonnegativeInt = z.number().int().min(0).max(2_147_483_647);
const unique = <T>(items: T[]) => new Set(items).size === items.length;
export const CatalogueStatusSchema = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]);
export const VariantStatusSchema = z.enum(["ACTIVE", "ARCHIVED"]);
export const AttributeTypeSchema = z.enum(["TEXT", "SELECT"]);
const isoDateTime = z.string().datetime();
const idList = (max: number) =>
  z.array(id).max(max).refine(unique, "Each selection must be unique.");
const keyedValues = z
  .record(key, nonempty(120))
  .refine((obj) => Object.keys(obj).length <= 32, "Use at most 32 fields.");
const optionDefinitions = z
  .array(
    z
      .object({
        name: key,
        values: z.array(nonempty(120)).min(1).max(100).refine(unique),
      })
      .strict(),
  )
  .max(12)
  .refine(
    (items) => unique(items.map(({ name }) => name)),
    "Option names must be unique.",
  );
const nullableYouTube = z
  .string()
  .trim()
  .max(400)
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port &&
        ["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname)
      );
    } catch {
      return false;
    }
  }, "Enter an HTTPS YouTube link.")
  .nullable()
  .optional();

export const CatalogueIdParams = z.object({ id }).strict();
export const CatalogueVariantParams = z.object({ id, variantId: id }).strict();
export const CatalogueEmpty = z.object({}).strict();
const listQuery = z
  .object({
    q: text(120).optional(),
    page: z
      .string()
      .regex(/^[1-9][0-9]{0,4}$/)
      .transform(Number)
      .default("1"),
    pageSize: z
      .string()
      .regex(/^(?:[1-9][0-9]?|100)$/)
      .transform(Number)
      .default("25"),
  })
  .strict();
export const CatalogueListQuery = listQuery
  .extend({ status: CatalogueStatusSchema.optional() })
  .strict();
export const CategoryListQuery = CatalogueListQuery.extend({
  parentId: id.optional(),
}).strict();
export const ProductListQuery = CatalogueListQuery.extend({
  categoryId: id.optional(),
}).strict();
export const AttributeListQuery = listQuery;

const categoryFields = z
  .object({
    name: nonempty(160),
    slug: slug.optional(),
    description: text(12_000).optional(),
    imageId: id.nullable().optional(),
    seoTitle: optionalText(120),
    seoDescription: optionalText(320),
    status: CatalogueStatusSchema.optional(),
    sortOrder: sortOrder.optional(),
  })
  .strict();
export const ParentCategoryCreate = categoryFields
  .extend({ showInMenu: z.boolean().optional() })
  .strict();
export const ParentCategoryUpdate = ParentCategoryCreate.partial()
  .extend({ version })
  .strict();
export const CategoryCreate = categoryFields
  .extend({ parentId: id, filterKeys: z.array(key).max(24).refine(unique).optional() })
  .strict();
export const CategoryUpdate = CategoryCreate.partial().extend({ version }).strict();

export const AttributeCreate = z
  .object({
    key,
    label: nonempty(120),
    type: AttributeTypeSchema,
    values: z.array(nonempty(120)).max(100).refine(unique),
  })
  .strict();
export const AttributeUpdate = AttributeCreate.partial().extend({ version }).strict();
export const CatalogueOrderUpdate = z
  .object({
    items: z
      .array(z.object({ id, version, sortOrder }).strict())
      .min(1)
      .max(100)
      .refine((items) => unique(items.map(({ id }) => id))),
  })
  .strict();

export const ProductCreate = z
  .object({
    name: nonempty(160),
    slug: slug.optional(),
    description: text(24_000).optional(),
    shortDescription: text(500).optional(),
    tags: z.array(nonempty(50)).max(32).refine(unique).optional(),
    attributes: keyedValues.optional(),
    optionDefinitions: optionDefinitions.optional(),
    seoTitle: optionalText(120),
    seoDescription: optionalText(320),
    youtubeUrl: nullableYouTube,
    sizeGuideId: id.nullable().optional(),
    categoryIds: idList(32).optional(),
    primaryCategoryId: id.nullable().optional(),
    mediaIds: idList(32).optional(),
  })
  .strict();
export const ProductUpdate = ProductCreate.partial().extend({ version }).strict();
export const ProductStatusUpdate = z
  .object({ version, status: CatalogueStatusSchema })
  .strict();
export const VariantCreate = z
  .object({
    sku: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/)
      .transform((value) => value.toUpperCase()),
    options: keyedValues.optional(),
    retailPricePaise: positiveAmount,
    compareAtPricePaise: positiveAmount.nullable().optional(),
    wholesalePricePaise: positiveAmount.nullable().optional(),
    wholesaleMinQty: positiveAmount.optional(),
    lowStockLevel: nonnegativeInt.optional(),
    weightGrams: nonnegativeInt.nullable().optional(),
    sortOrder: sortOrder.optional(),
    status: VariantStatusSchema.optional(),
  })
  .strict();
export const VariantUpdate = VariantCreate.partial().extend({ version }).strict();

const categoryRecord = categoryFields
  .extend({
    id,
    version,
    slug: z.string(),
    description: z.string(),
    imageId: id.nullable(),
    seoTitle: z.string().nullable(),
    seoDescription: z.string().nullable(),
    status: CatalogueStatusSchema,
    sortOrder,
  })
  .strict();
export const ParentCategoryResponse = categoryRecord
  .extend({ showInMenu: z.boolean() })
  .strict();
export const CategoryResponse = categoryRecord
  .extend({
    parentId: id,
    parent: z.object({ id, name: z.string(), slug: z.string() }).strict(),
    filterKeys: z.array(z.string()),
  })
  .strict();
export const AttributeResponse = AttributeCreate.extend({ id, version }).strict();
export const CatalogueMediaSummary = z
  .object({ id, url: z.string(), alt: z.string() })
  .strict();
export const VariantResponse = z
  .object({
    id,
    version,
    sku: z.string(),
    options: keyedValues,
    retailPricePaise: positiveAmount,
    compareAtPricePaise: positiveAmount.nullable(),
    wholesalePricePaise: positiveAmount.nullable(),
    wholesaleMinQty: positiveAmount,
    lowStockLevel: nonnegativeInt,
    weightGrams: nonnegativeInt.nullable(),
    sortOrder,
    status: VariantStatusSchema,
  })
  .strict();
export const ProductResponse = z
  .object({
    id,
    version,
    name: z.string(),
    slug: z.string(),
    description: z.string(),
    shortDescription: z.string(),
    tags: z.array(z.string()),
    attributes: keyedValues,
    optionDefinitions,
    seoTitle: z.string().nullable(),
    seoDescription: z.string().nullable(),
    youtubeUrl: z.string().nullable(),
    sizeGuideId: id.nullable(),
    categoryIds: z.array(id),
    primaryCategoryId: id.nullable(),
    mediaIds: z.array(id),
    media: z.array(CatalogueMediaSummary),
    variants: z.array(VariantResponse),
    status: CatalogueStatusSchema,
    publishedAt: isoDateTime.nullable(),
  })
  .strict();
export const ProductSummaryResponse = ProductResponse.pick({
  id: true,
  version: true,
  name: true,
  slug: true,
  status: true,
})
  .extend({
    thumbnailUrl: z.string().nullable(),
    variantCount: nonnegativeInt,
    primaryCategoryLabel: z.string().nullable(),
  })
  .strict();
export const CataloguePublishCheckResponse = z
  .object({
    problems: z.array(z.object({ code: z.string(), message: z.string() }).strict()),
  })
  .strict();
export const CatalogueProductPreview = z
  .object({
    name: z.string(),
    slug: z.string(),
    description: z.string(),
    images: z.array(CatalogueMediaSummary),
    breadcrumb: z.array(z.object({ name: z.string(), slug: z.string() }).strict()),
    variants: z.array(
      z
        .object({
          sku: z.string(),
          options: keyedValues,
          retailPricePaise: positiveAmount,
          compareAtPricePaise: positiveAmount.nullable(),
          stockStatus: z.enum(["IN_STOCK", "LOW_STOCK", "SOLD_OUT"]),
        })
        .strict(),
    ),
  })
  .strict();
export const CataloguePageResponse = <T extends z.ZodTypeAny>(item: T) =>
  z
    .object({
      items: z.array(item),
      page: version,
      pageSize: version,
      total: nonnegativeInt,
    })
    .strict();

export type ParentCategoryCreate = z.infer<typeof ParentCategoryCreate>;
export type ParentCategoryUpdate = z.infer<typeof ParentCategoryUpdate>;
export type CategoryCreate = z.infer<typeof CategoryCreate>;
export type CategoryUpdate = z.infer<typeof CategoryUpdate>;
export type AttributeCreate = z.infer<typeof AttributeCreate>;
export type AttributeUpdate = z.infer<typeof AttributeUpdate>;
export type ProductCreate = z.infer<typeof ProductCreate>;
export type ProductUpdate = z.infer<typeof ProductUpdate>;
export type ProductStatusUpdate = z.infer<typeof ProductStatusUpdate>;
export type VariantCreate = z.infer<typeof VariantCreate>;
export type VariantUpdate = z.infer<typeof VariantUpdate>;
export type CatalogueListQuery = z.infer<typeof CatalogueListQuery>;
export type CategoryListQuery = z.infer<typeof CategoryListQuery>;
export type ProductListQuery = z.infer<typeof ProductListQuery>;
export type AttributeListQuery = z.infer<typeof AttributeListQuery>;
export type CatalogueOrderUpdate = z.infer<typeof CatalogueOrderUpdate>;
export type ParentCategoryDto = z.infer<typeof ParentCategoryResponse>;
export type CategoryDto = z.infer<typeof CategoryResponse>;
export type AttributeDto = z.infer<typeof AttributeResponse>;
export type ProductDto = z.infer<typeof ProductResponse>;
export type ProductSummaryDto = z.infer<typeof ProductSummaryResponse>;
export type CatalogueProductPreview = z.infer<typeof CatalogueProductPreview>;
