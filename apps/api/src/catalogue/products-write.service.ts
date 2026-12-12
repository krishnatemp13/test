import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type {
  ProductCreate,
  ProductStatusUpdate,
  ProductUpdate,
  VariantCreate,
  VariantUpdate,
} from "@shopbns/types";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { markSearchProducts } from "../search/search-outbox";
import {
  catalogueWrite,
  checkCategorySelection,
  checkVariantOptions,
  checkVariantPrice,
  chooseSlug,
  fail,
  missing,
  productPath,
  publicationProblems,
  recordRedirect,
  redirectedElsewhere,
  stale,
} from "./catalogue-rules";
import { assertMediaExists } from "./hierarchy.service";
import { findProduct, productDto } from "./products-read.service";

const MAX_VARIANTS = 100;
type Tx = Prisma.TransactionClient;
type ProductRecord = ReturnType<typeof productDto>;

async function categoryAssignments(tx: Tx, ids: string[], primary: string | null) {
  checkCategorySelection(ids, primary);
  if (
    ids.length &&
    (await tx.category.count({
      where: {
        id: { in: ids },
        status: { not: "ARCHIVED" },
        parent: { status: { not: "ARCHIVED" } },
      },
    })) !== ids.length
  ) {
    return fail(
      400,
      "INVALID_CATEGORY",
      "Choose categories with an active parent and that have not been archived.",
    );
  }
  return ids.map((categoryId) => ({ categoryId, isPrimary: categoryId === primary }));
}

const mediaAssignments = (ids: string[]) =>
  ids.map((mediaId, sortOrder) => ({ mediaId, sortOrder }));

async function checkAttributes(tx: Tx, attributes: Record<string, string>) {
  const keys = Object.keys(attributes);
  if (!keys.length) return;
  const masters = await tx.attribute.findMany({
    where: { key: { in: keys } },
    select: { key: true, type: true, values: true },
  });
  if (
    masters.length !== keys.length ||
    masters.some(
      (master) =>
        master.type === "SELECT" && !master.values.includes(attributes[master.key] ?? ""),
    )
  ) {
    fail(
      400,
      "INVALID_PRODUCT_ATTRIBUTES",
      "Use existing attributes and their allowed values.",
    );
  }
}

function checkReady(row: Awaited<ReturnType<typeof findProduct>>) {
  const problems = publicationProblems(row);
  if (problems.length)
    fail(400, "PRODUCT_NOT_READY", "Resolve the publication requirements first.", {
      problems,
    });
}

function assertVariantCombination(
  product: ProductRecord,
  options: Record<string, string>,
  self?: string,
) {
  checkVariantOptions(product.optionDefinitions, options);
  if (
    product.variants.some(
      (v) =>
        v.id !== self &&
        v.status === "ACTIVE" &&
        Object.keys(v.options).length === Object.keys(options).length &&
        Object.entries(options).every(([key, value]) => v.options[key] === value),
    )
  ) {
    fail(
      409,
      "DUPLICATE_VARIANT_OPTIONS",
      "An active variant already has these options.",
    );
  }
}

function availableProductSlug(tx: Tx, explicit: string | undefined, name: string) {
  return chooseSlug(
    explicit,
    name,
    async (slug) =>
      !!(await tx.product.findUnique({ where: { slug }, select: { id: true } })) ||
      redirectedElsewhere(tx, productPath(slug), "PRODUCT"),
  );
}

@Injectable()
export class ProductsWriteService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async changed(
    tx: Tx,
    productId: string,
    actorId: string,
    action: string,
    metadata?: Prisma.InputJsonObject,
  ) {
    await markSearchProducts(tx, [productId]);
    await this.audit.write(
      {
        actorType: "ADMIN",
        actorId,
        action: `catalogue.product.${action}`,
        entityType: "Product",
        entityId: productId,
        metadata,
      },
      tx,
    );
  }

  create(input: ProductCreate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const {
        categoryIds = [],
        primaryCategoryId = null,
        mediaIds = [],
        ...fields
      } = input;
      const slug = await availableProductSlug(tx, fields.slug, fields.name);
      const categories = await categoryAssignments(tx, categoryIds, primaryCategoryId);
      await assertMediaExists(tx, [...mediaIds, fields.sizeGuideId]);
      await checkAttributes(tx, fields.attributes ?? {});
      const { id } = await tx.product.create({
        data: {
          ...fields,
          slug,
          categories: { createMany: { data: categories } },
          media: { createMany: { data: mediaAssignments(mediaIds) } },
        },
        select: { id: true },
      });
      await this.changed(tx, id, actorId, "created");
      return productDto(await findProduct(tx, id));
    });
  }

  update(id: string, input: ProductUpdate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const prior = await findProduct(tx, id);
      const { version, categoryIds, primaryCategoryId, mediaIds, ...patch } = input;
      if (prior.version !== version) stale();
      if (patch.attributes) await checkAttributes(tx, patch.attributes);
      if (patch.optionDefinitions) {
        for (const variant of productDto(prior).variants.filter(
          (variant) => variant.status === "ACTIVE",
        )) {
          checkVariantOptions(patch.optionDefinitions, variant.options);
        }
      }
      await assertMediaExists(tx, [...(mediaIds ?? []), patch.sizeGuideId]);
      const slug = patch.slug ?? prior.slug;
      await recordRedirect(tx, "PRODUCT", id, productPath(prior.slug), productPath(slug));
      await tx.product.update({
        where: { id, version },
        data: { ...patch, version: { increment: 1 } },
        select: { id: true },
      });
      if (categoryIds !== undefined || primaryCategoryId !== undefined) {
        const categories = await categoryAssignments(
          tx,
          categoryIds ?? prior.categories.map(({ categoryId }) => categoryId),
          primaryCategoryId === undefined
            ? (prior.categories.find(({ isPrimary }) => isPrimary)?.categoryId ?? null)
            : primaryCategoryId,
        );
        await tx.productCategory.deleteMany({ where: { productId: id } });
        if (categories.length)
          await tx.productCategory.createMany({
            data: categories.map((fields) => ({ productId: id, ...fields })),
          });
      }
      if (mediaIds !== undefined) {
        await tx.productMedia.deleteMany({ where: { productId: id } });
        if (mediaIds.length)
          await tx.productMedia.createMany({
            data: mediaAssignments(mediaIds).map((fields) => ({
              productId: id,
              ...fields,
            })),
          });
      }
      const row = await findProduct(tx, id);
      if (row.status === "PUBLISHED") checkReady(row);
      await this.changed(tx, id, actorId, "updated", {
        fields: Object.keys(input).filter((key) => key !== "version"),
      });
      return productDto(row);
    });
  }

  setStatus(id: string, input: ProductStatusUpdate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const prior = await findProduct(tx, id);
      if (prior.version !== input.version) stale();
      if (input.status === "PUBLISHED") checkReady(prior);
      if (
        input.status === "ARCHIVED" &&
        prior.variants.some((variant) => (variant.inventory?.held ?? 0) > 0)
      )
        fail(409, "STOCK_HELD", "This product still has reserved stock.");
      const data = {
        status: input.status,
        version: { increment: 1 },
        publishedAt:
          prior.publishedAt ?? (input.status === "PUBLISHED" ? new Date() : null),
      };
      await tx.product.update({
        where: { id, version: input.version },
        data,
        select: { id: true },
      });
      await this.changed(tx, id, actorId, "status_changed", {
        from: prior.status,
        to: input.status,
      });
      return productDto(await findProduct(tx, id));
    });
  }

  duplicate(id: string, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const from = productDto(await findProduct(tx, id));
      const {
        name,
        description,
        shortDescription,
        tags,
        attributes,
        optionDefinitions,
        seoTitle,
        seoDescription,
        youtubeUrl,
        sizeGuideId,
        mediaIds,
        variants,
      } = from;
      const slug = await availableProductSlug(
        tx,
        undefined,
        `${from.slug.slice(0, 72)}-copy`,
      );
      const categories = await tx.productCategory.findMany({
        where: {
          productId: id,
          category: {
            status: { not: "ARCHIVED" },
            parent: { status: { not: "ARCHIVED" } },
          },
        },
        select: { categoryId: true, isPrimary: true },
        orderBy: [{ isPrimary: "desc" }, { categoryId: "asc" }],
      });
      if (categories.length && !categories.some(({ isPrimary }) => isPrimary))
        categories[0]!.isPrimary = true;
      const copy = await tx.product.create({
        data: {
          name: `${name.slice(0, 153)} (copy)`,
          slug,
          description,
          shortDescription,
          tags,
          attributes,
          optionDefinitions,
          seoTitle,
          seoDescription,
          youtubeUrl,
          sizeGuideId,
          categories: { createMany: { data: categories } },
          media: { createMany: { data: mediaAssignments(mediaIds) } },
        },
        select: { id: true },
      });
      for (const variant of variants) {
        const {
          sku: base,
          options,
          retailPricePaise,
          compareAtPricePaise,
          wholesalePricePaise,
          wholesaleMinQty,
          weightGrams,
          sortOrder,
          status,
          lowStockLevel,
        } = variant;
        let sku: string | undefined;
        for (let n = 1; n <= 100; n++) {
          const suffix = n === 1 ? "-COPY" : `-COPY-${n}`;
          const candidate = base.slice(0, 128 - suffix.length) + suffix;
          if (
            !(await tx.productVariant.findUnique({
              where: { sku: candidate },
              select: { id: true },
            }))
          ) {
            sku = candidate;
            break;
          }
        }
        if (!sku)
          return fail(
            409,
            "NO_COPY_SKU",
            "Could not allocate a free SKU for every copied variant.",
          );
        await tx.productVariant.create({
          data: {
            productId: copy.id,
            sku,
            options,
            retailPricePaise,
            compareAtPricePaise,
            wholesalePricePaise,
            wholesaleMinQty,
            weightGrams,
            sortOrder,
            status,
            inventory: { create: { lowStockLevel } },
          },
          select: { id: true },
        });
      }
      await this.changed(tx, copy.id, actorId, "duplicated", { fromProductId: id });
      return productDto(await findProduct(tx, copy.id));
    });
  }

  addVariant(id: string, input: VariantCreate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const product = productDto(await findProduct(tx, id));
      if (product.status === "ARCHIVED")
        fail(
          409,
          "PRODUCT_ARCHIVED",
          "Restore the product to a draft before adding variants.",
        );
      if (product.variants.length >= MAX_VARIANTS)
        fail(409, "VARIANT_LIMIT", "This product has reached its variant limit.");
      const { lowStockLevel, ...fields } = input;
      checkVariantPrice(
        fields.retailPricePaise,
        fields.compareAtPricePaise ?? null,
        fields.wholesalePricePaise ?? null,
      );
      if (fields.status !== "ARCHIVED")
        assertVariantCombination(product, fields.options ?? {});
      else checkVariantOptions(product.optionDefinitions, fields.options ?? {});
      const variant = await tx.productVariant.create({
        data: { ...fields, productId: id, inventory: { create: { lowStockLevel } } },
        select: { id: true },
      });
      await tx.product.update({
        where: { id, version: product.version },
        data: { version: { increment: 1 } },
        select: { id: true },
      });
      await this.changed(tx, id, actorId, "variant_created", { variantId: variant.id });
      return productDto(await findProduct(tx, id));
    });
  }

  updateVariant(id: string, variantId: string, input: VariantUpdate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const prior = await findProduct(tx, id);
      const product = productDto(prior);
      if (product.status === "ARCHIVED")
        fail(
          409,
          "PRODUCT_ARCHIVED",
          "Restore the product to a draft before editing variants.",
        );
      const variant =
        product.variants.find((item) => item.id === variantId) ?? missing("Variant");
      const { version, lowStockLevel, ...patch } = input;
      if (variant.version !== version) stale();
      const compareAt =
        patch.compareAtPricePaise === undefined
          ? variant.compareAtPricePaise
          : patch.compareAtPricePaise;
      const wholesale =
        patch.wholesalePricePaise === undefined
          ? variant.wholesalePricePaise
          : patch.wholesalePricePaise;
      checkVariantPrice(
        patch.retailPricePaise ?? variant.retailPricePaise,
        compareAt,
        wholesale,
      );
      if ((patch.status ?? variant.status) === "ACTIVE")
        assertVariantCombination(product, patch.options ?? variant.options, variantId);
      else if (patch.options)
        checkVariantOptions(product.optionDefinitions, patch.options);
      if (
        patch.status === "ARCHIVED" &&
        (prior.variants.find(({ id }) => id === variantId)?.inventory?.held ?? 0) > 0
      )
        fail(409, "STOCK_HELD", "This variant still has reserved stock.");
      await tx.productVariant.update({
        where: { id: variantId, productId: id, version },
        data: { ...patch, version: { increment: 1 } },
        select: { id: true },
      });
      if (lowStockLevel !== undefined && lowStockLevel !== variant.lowStockLevel) {
        await tx.inventory.update({
          where: { variantId },
          data: { lowStockLevel, version: { increment: 1 } },
          select: { variantId: true },
        });
      }
      await tx.product.update({
        where: { id, version: product.version },
        data: { version: { increment: 1 } },
        select: { id: true },
      });
      const row = await findProduct(tx, id);
      if (row.status === "PUBLISHED") checkReady(row);
      await this.changed(tx, id, actorId, "variant_updated", {
        variantId,
        fields: Object.keys(input).filter((key) => key !== "version"),
      });
      return productDto(row);
    });
  }
}
