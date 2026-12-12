import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  AttributeResponse,
  CataloguePageResponse,
  CategoryResponse,
  ParentCategoryResponse,
  type AttributeCreate,
  type AttributeListQuery,
  type AttributeUpdate,
  type CatalogueListQuery,
  type CatalogueOrderUpdate,
  type CategoryCreate,
  type CategoryListQuery,
  type CategoryUpdate,
  type ParentCategoryCreate,
  type ParentCategoryUpdate,
} from "@shopbns/types";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { markSearchProducts } from "../search/search-outbox";
import {
  catalogueWrite,
  categoryPath,
  chooseSlug,
  fail,
  missing,
  parentPath,
  recordRedirect,
  redirectedElsewhere,
  stale,
} from "./catalogue-rules";

const categoryFields = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageId: true,
  seoTitle: true,
  seoDescription: true,
  status: true,
  sortOrder: true,
  version: true,
} as const;
const parentSelect = {
  ...categoryFields,
  showInMenu: true,
} satisfies Prisma.ParentCategorySelect;
export const categorySelect = {
  ...categoryFields,
  parentId: true,
  filterKeys: true,
  parent: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.CategorySelect;
const attributeSelect = {
  id: true,
  version: true,
  key: true,
  label: true,
  type: true,
  values: true,
} satisfies Prisma.AttributeSelect;
const hierarchyOrder = [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }] as const;
const pageOf = ({ page, pageSize }: { page: number; pageSize: number }) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});
const referenceStatuses = { not: "ARCHIVED" } as const;
export const literalLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");
function filterCategories(q: CatalogueListQuery) {
  const contains = literalLike(q.q ?? "");
  return {
    status: q.status ?? referenceStatuses,
    ...(contains
      ? {
          OR: [
            { name: { contains, mode: "insensitive" as const } },
            { slug: { contains, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
}

export async function assertMediaExists(
  tx: Prisma.TransactionClient,
  ids: readonly (string | null | undefined)[],
) {
  const distinct = [...new Set(ids.filter((id): id is string => !!id))];
  if (
    distinct.length &&
    (await tx.media.count({ where: { id: { in: distinct } } })) !== distinct.length
  )
    missing("Selected image");
}

@Injectable()
export class HierarchyService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listParents(query: CatalogueListQuery) {
    const { page, pageSize } = query;
    const where = filterCategories(query);
    const [items, total] = await this.db.$transaction(
      [
        this.db.parentCategory.findMany({
          where,
          select: parentSelect,
          orderBy: [...hierarchyOrder],
          ...pageOf(query),
        }),
        this.db.parentCategory.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    return CataloguePageResponse(ParentCategoryResponse).parse({
      items,
      total,
      page,
      pageSize,
    });
  }

  async getParent(id: string) {
    const record = await this.db.parentCategory.findUnique({
      where: { id },
      select: parentSelect,
    });
    return ParentCategoryResponse.parse(record ?? missing("Parent category"));
  }

  async createParent(input: ParentCategoryCreate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      await assertMediaExists(tx, [input.imageId]);
      const slug = await chooseSlug(
        input.slug,
        input.name,
        async (slug) =>
          !!(await tx.parentCategory.findUnique({
            where: { slug },
            select: { id: true },
          })) || redirectedElsewhere(tx, parentPath(slug), "PARENT"),
      );
      const record = await tx.parentCategory.create({
        data: { ...input, slug },
        select: parentSelect,
      });
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId,
          action: "catalogue.parent.created",
          entityType: "ParentCategory",
          entityId: record.id,
        },
        tx,
      );
      return ParentCategoryResponse.parse(record);
    });
  }

  async updateParent(id: string, input: ParentCategoryUpdate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const prior =
        (await tx.parentCategory.findUnique({ where: { id }, select: parentSelect })) ??
        missing("Parent category");
      const { version, ...patch } = input;
      if (version !== prior.version) stale();
      const slug = patch.slug ?? prior.slug;
      if (
        patch.status === "ARCHIVED" &&
        (await tx.category.count({ where: { parentId: id, status: referenceStatuses } }))
      ) {
        fail(409, "HAS_CHILDREN", "Archive or move this parent's categories first.");
      }
      if (
        patch.status === "DRAFT" &&
        (await tx.category.count({ where: { parentId: id, status: "PUBLISHED" } }))
      ) {
        fail(
          409,
          "HAS_PUBLISHED_CHILDREN",
          "Unpublish or move the published categories first.",
        );
      }
      await assertMediaExists(tx, [patch.imageId]);
      const updated = await tx.parentCategory.update({
        where: { id, version },
        data: { ...patch, version: { increment: 1 } },
        select: parentSelect,
      });
      if (slug !== prior.slug) {
        await recordRedirect(tx, "PARENT", id, parentPath(prior.slug), parentPath(slug));
        const categories = await tx.category.findMany({
          where: { parentId: id },
          select: { id: true, slug: true },
          orderBy: { id: "asc" },
        });
        for (const child of categories)
          await recordRedirect(
            tx,
            "CATEGORY",
            child.id,
            categoryPath(prior.slug, child.slug),
            categoryPath(slug, child.slug),
          );
      }
      if (patch.slug || patch.name || patch.status) {
        const products = await tx.product.findMany({
          where: {
            status: "PUBLISHED",
            categories: { some: { category: { parentId: id } } },
          },
          select: { id: true },
        });
        await markSearchProducts(
          tx,
          products.map(({ id }) => id),
        );
      }
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId,
          action: "catalogue.parent.updated",
          entityType: "ParentCategory",
          entityId: id,
          metadata: { fields: Object.keys(patch), status: updated.status },
        },
        tx,
      );
      return ParentCategoryResponse.parse(updated);
    });
  }

  async listCategories(query: CategoryListQuery) {
    const { page, pageSize, parentId } = query;
    const where = { ...filterCategories(query), parentId };
    const [items, total] = await this.db.$transaction(
      [
        this.db.category.findMany({
          where,
          select: categorySelect,
          orderBy: [...hierarchyOrder],
          ...pageOf(query),
        }),
        this.db.category.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    return CataloguePageResponse(CategoryResponse).parse({
      items,
      total,
      page,
      pageSize,
    });
  }

  async getCategory(id: string) {
    const record = await this.db.category.findUnique({
      where: { id },
      select: categorySelect,
    });
    return CategoryResponse.parse(record ?? missing("Category"));
  }

  private async categoryReferences(
    tx: Prisma.TransactionClient,
    parentId: string,
    status: string,
    keys: readonly string[] | undefined,
    imageId?: string | null,
  ) {
    const parent =
      (await tx.parentCategory.findUnique({
        where: { id: parentId },
        select: { id: true, slug: true, status: true },
      })) ?? missing("Parent category");
    if (parent.status === "ARCHIVED" && status !== "ARCHIVED")
      fail(409, "PARENT_ARCHIVED", "Choose a parent that has not been archived.");
    if (status === "PUBLISHED" && parent.status !== "PUBLISHED")
      fail(409, "PARENT_NOT_PUBLISHED", "Publish the parent category first.");
    if (
      keys?.length &&
      (await tx.attribute.count({ where: { key: { in: [...keys] } } })) !== keys.length
    )
      missing("Filter attribute");
    await assertMediaExists(tx, [imageId]);
    return parent;
  }

  async createCategory(input: CategoryCreate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const parent = await this.categoryReferences(
        tx,
        input.parentId,
        input.status ?? "DRAFT",
        input.filterKeys,
        input.imageId,
      );
      const slug = await chooseSlug(
        input.slug,
        input.name,
        async (slug) =>
          !!(await tx.category.findUnique({
            where: { parentId_slug: { parentId: parent.id, slug } },
            select: { id: true },
          })) || redirectedElsewhere(tx, categoryPath(parent.slug, slug), "CATEGORY"),
      );
      const record = await tx.category.create({
        data: { ...input, slug },
        select: categorySelect,
      });
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId,
          action: "catalogue.category.created",
          entityType: "Category",
          entityId: record.id,
        },
        tx,
      );
      return CategoryResponse.parse(record);
    });
  }

  async updateCategory(id: string, input: CategoryUpdate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const prior =
        (await tx.category.findUnique({ where: { id }, select: categorySelect })) ??
        missing("Category");
      const { version, ...patch } = input;
      if (version !== prior.version) stale();
      const parent = await this.categoryReferences(
        tx,
        patch.parentId ?? prior.parentId,
        patch.status ?? prior.status,
        patch.filterKeys,
        patch.imageId,
      );
      if (
        patch.status === "ARCHIVED" &&
        (await tx.productCategory.count({
          where: { categoryId: id, product: { status: referenceStatuses } },
        }))
      ) {
        fail(
          409,
          "HAS_PRODUCTS",
          "Reassign the products in this category before archiving it.",
        );
      }
      if (
        patch.status === "DRAFT" &&
        (await tx.productCategory.count({
          where: { categoryId: id, isPrimary: true, product: { status: "PUBLISHED" } },
        }))
      ) {
        fail(
          409,
          "HAS_PUBLISHED_PRODUCTS",
          "Unpublish the products or choose another primary category first.",
        );
      }
      const updated = await tx.category.update({
        where: { id, version },
        data: { ...patch, version: { increment: 1 } },
        select: categorySelect,
      });
      await recordRedirect(
        tx,
        "CATEGORY",
        id,
        categoryPath(prior.parent.slug, prior.slug),
        categoryPath(parent.slug, updated.slug),
      );
      if (patch.slug || patch.name || patch.status || patch.parentId) {
        const items = await tx.productCategory.findMany({
          where: { categoryId: id, product: { status: "PUBLISHED" } },
          select: { productId: true },
        });
        await markSearchProducts(
          tx,
          items.map(({ productId }) => productId),
        );
      }
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId,
          action: "catalogue.category.updated",
          entityType: "Category",
          entityId: id,
          metadata: { fields: Object.keys(patch), status: updated.status },
        },
        tx,
      );
      return CategoryResponse.parse(updated);
    });
  }

  reorder(
    kind: "ParentCategory" | "Category",
    input: CatalogueOrderUpdate,
    actorId: string,
  ) {
    return catalogueWrite(this.db, async (tx) => {
      for (const { id, version, sortOrder } of [...input.items].sort((a, b) =>
        a.id.localeCompare(b.id),
      )) {
        const data = { sortOrder, version: { increment: 1 } };
        const where = { id, version };
        const result =
          kind === "Category"
            ? await tx.category.updateMany({ where, data })
            : await tx.parentCategory.updateMany({ where, data });
        if (!result.count) stale();
        await this.audit.write(
          {
            actorType: "ADMIN",
            actorId,
            action: "catalogue.reordered",
            entityType: kind,
            entityId: id,
            metadata: { sortOrder },
          },
          tx,
        );
      }
      return { updated: input.items.length };
    });
  }

  async listAttributes(query: AttributeListQuery) {
    const { page, pageSize } = query;
    const contains = literalLike(query.q ?? "");
    const where: Prisma.AttributeWhereInput = contains
      ? {
          OR: [
            { key: { contains, mode: "insensitive" } },
            { label: { contains, mode: "insensitive" } },
          ],
        }
      : {};
    const [items, total] = await this.db.$transaction(
      [
        this.db.attribute.findMany({
          where,
          select: attributeSelect,
          orderBy: { key: "asc" },
          ...pageOf(query),
        }),
        this.db.attribute.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    return CataloguePageResponse(AttributeResponse).parse({
      items,
      total,
      page,
      pageSize,
    });
  }

  async getAttribute(id: string) {
    const record = await this.db.attribute.findUnique({
      where: { id },
      select: attributeSelect,
    });
    return AttributeResponse.parse(record ?? missing("Attribute"));
  }

  createAttribute(input: AttributeCreate, actorId: string) {
    checkAttribute(input.type, input.values);
    return catalogueWrite(this.db, async (tx) => {
      const record = await tx.attribute.create({ data: input, select: attributeSelect });
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId,
          action: "catalogue.attribute.created",
          entityType: "Attribute",
          entityId: record.id,
        },
        tx,
      );
      return AttributeResponse.parse(record);
    });
  }

  updateAttribute(id: string, input: AttributeUpdate, actorId: string) {
    return catalogueWrite(this.db, async (tx) => {
      const prior =
        (await tx.attribute.findUnique({ where: { id }, select: attributeSelect })) ??
        missing("Attribute");
      const { version, ...patch } = input;
      if (version !== prior.version) stale();
      const type = patch.type ?? prior.type;
      const values = patch.values ?? prior.values;
      checkAttribute(type, values);
      const affected = (patch.key && patch.key !== prior.key) || type === "SELECT";
      if (affected) {
        const used = await tx.$queryRaw<
          { value: string }[]
        >`SELECT DISTINCT "attributes" ->> ${prior.key} AS value FROM "Product" WHERE "attributes" ? ${prior.key}`;
        const keyChanged = patch.key !== undefined && patch.key !== prior.key;
        const usedInFilters = keyChanged
          ? await tx.category.count({ where: { filterKeys: { has: prior.key } } })
          : 0;
        if (
          (keyChanged && (used.length || usedInFilters)) ||
          (type === "SELECT" && used.some(({ value }) => !values.includes(value)))
        ) {
          fail(
            409,
            "ATTRIBUTE_IN_USE",
            "The changed key or option is still in use. Update affected products and filters first.",
          );
        }
      }
      const record = await tx.attribute.update({
        where: { id, version },
        data: { ...patch, version: { increment: 1 } },
        select: attributeSelect,
      });
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId,
          action: "catalogue.attribute.updated",
          entityType: "Attribute",
          entityId: id,
          metadata: { fields: Object.keys(patch) },
        },
        tx,
      );
      return AttributeResponse.parse(record);
    });
  }
}

function checkAttribute(type: string, values: string[]) {
  if ((type === "TEXT" && values.length) || (type === "SELECT" && !values.length)) {
    fail(
      400,
      "INVALID_ATTRIBUTE_VALUES",
      "A selection needs allowed values; a text field cannot have predefined values.",
    );
  }
}
