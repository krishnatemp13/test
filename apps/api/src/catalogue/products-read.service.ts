import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  CataloguePageResponse,
  CatalogueProductPreview,
  CataloguePublishCheckResponse,
  ProductResponse,
  ProductSummaryResponse,
  inventoryStockStatus,
  type ProductListQuery,
} from "@shopbns/types";
import { PrismaService } from "../core/prisma/prisma.service";
import { missing, publicationProblems } from "./catalogue-rules";
import { literalLike } from "./hierarchy.service";

const mediaSelect = { id: true, url: true, alt: true } as const;
export const productDetailSelect = {
  id: true,
  version: true,
  name: true,
  slug: true,
  description: true,
  shortDescription: true,
  tags: true,
  attributes: true,
  optionDefinitions: true,
  seoTitle: true,
  seoDescription: true,
  youtubeUrl: true,
  sizeGuideId: true,
  status: true,
  publishedAt: true,
  categories: {
    orderBy: [{ isPrimary: "desc" }, { categoryId: "asc" }],
    select: {
      categoryId: true,
      isPrimary: true,
      category: {
        select: {
          name: true,
          slug: true,
          status: true,
          parent: { select: { name: true, slug: true, status: true } },
        },
      },
    },
  },
  media: { orderBy: { sortOrder: "asc" }, select: { media: { select: mediaSelect } } },
  variants: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: {
      id: true,
      version: true,
      sku: true,
      options: true,
      retailPricePaise: true,
      compareAtPricePaise: true,
      wholesalePricePaise: true,
      wholesaleMinQty: true,
      weightGrams: true,
      sortOrder: true,
      status: true,
      inventory: { select: { onHand: true, held: true, lowStockLevel: true } },
    },
  },
} as const satisfies Prisma.ProductSelect;

export type ProductDetailRow = Prisma.ProductGetPayload<{
  select: typeof productDetailSelect;
}>;
export async function findProduct(
  tx: Pick<Prisma.TransactionClient, "product">,
  id: string,
): Promise<ProductDetailRow> {
  return (
    (await tx.product.findUnique({ where: { id }, select: productDetailSelect })) ??
    missing("Product")
  );
}

export function productDto(row: ProductDetailRow) {
  const { categories, media, variants, publishedAt, ...product } = row;
  return ProductResponse.parse({
    ...product,
    publishedAt: publishedAt?.toISOString() ?? null,
    categoryIds: categories.map(({ categoryId }) => categoryId),
    primaryCategoryId: categories.find(({ isPrimary }) => isPrimary)?.categoryId ?? null,
    mediaIds: media.map(({ media }) => media.id),
    media: media.map(({ media }) => media),
    variants: variants.map(({ inventory, ...variant }) => ({
      ...variant,
      lowStockLevel: inventory?.lowStockLevel ?? 5,
    })),
  });
}

export function productPreview(row: ProductDetailRow) {
  const category = row.categories.find(({ isPrimary }) => isPrimary)?.category;
  return CatalogueProductPreview.parse({
    name: row.name,
    slug: row.slug,
    description: row.description,
    images: row.media.map(({ media }) => media),
    breadcrumb: category
      ? [
          { name: category.parent.name, slug: category.parent.slug },
          { name: category.name, slug: category.slug },
        ]
      : [],
    variants: row.variants
      .filter(({ status }) => status === "ACTIVE")
      .map((v) => ({
        sku: v.sku,
        options: v.options,
        retailPricePaise: v.retailPricePaise,
        compareAtPricePaise: v.compareAtPricePaise,
        stockStatus: v.inventory
          ? inventoryStockStatus(
              v.inventory.onHand - v.inventory.held,
              v.inventory.lowStockLevel,
            )
          : "SOLD_OUT",
      })),
  });
}

@Injectable()
export class ProductsReadService {
  constructor(private readonly db: PrismaService) {}

  async list(query: ProductListQuery) {
    const { page, pageSize, q, categoryId, status } = query;
    const contains = literalLike(q ?? "");
    const where: Prisma.ProductWhereInput = {
      status: status ?? { not: "ARCHIVED" },
      ...(categoryId ? { categories: { some: { categoryId } } } : {}),
      ...(contains
        ? {
            OR: [
              { name: { contains, mode: "insensitive" } },
              { slug: { contains, mode: "insensitive" } },
              { variants: { some: { sku: { contains: contains.toUpperCase() } } } },
            ],
          }
        : {}),
    };
    const [records, total] = await this.db.$transaction(
      [
        this.db.product.findMany({
          relationLoadStrategy: "join",
          where,
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: {
            id: true,
            version: true,
            name: true,
            slug: true,
            status: true,
            _count: { select: { variants: true } },
            media: {
              orderBy: { sortOrder: "asc" },
              take: 1,
              select: { media: { select: { url: true } } },
            },
            categories: {
              where: { isPrimary: true },
              take: 1,
              select: {
                category: { select: { name: true, parent: { select: { name: true } } } },
              },
            },
          },
        }),
        this.db.product.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    const items = records.map(({ _count, media, categories, ...row }) => {
      const primary = categories[0]?.category;
      return {
        ...row,
        variantCount: _count.variants,
        thumbnailUrl: media[0]?.media.url ?? null,
        primaryCategoryLabel: primary ? `${primary.parent.name} / ${primary.name}` : null,
      };
    });
    return CataloguePageResponse(ProductSummaryResponse).parse({
      items,
      page,
      pageSize,
      total,
    });
  }

  async get(id: string) {
    return productDto(await findProduct(this.db, id));
  }
  async publishCheck(id: string) {
    return CataloguePublishCheckResponse.parse({
      problems: publicationProblems(await findProduct(this.db, id)),
    });
  }
  async preview(id: string) {
    return productPreview(await findProduct(this.db, id));
  }
}
