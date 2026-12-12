import type { Prisma } from "@prisma/client";
import type { StoreContentTarget, StoreContentUpdate } from "@shopbns/types";

const targetSelect = { targetKind: true, targetValue: true } as const;
const menuSelect = { id: true, label: true, status: true, ...targetSelect } as const;
const positionOrder = { position: "asc" } as const;

export const contentSelect = {
  version: true,
  updatedAt: true,
  announcementActive: true,
  announcementText: true,
  announcementTargetKind: true,
  announcementTargetValue: true,
  banners: {
    orderBy: positionOrder,
    select: {
      id: true,
      title: true,
      status: true,
      imageId: true,
      mobileImageId: true,
      startsAt: true,
      endsAt: true,
      ...targetSelect,
    },
  },
  featuredCategories: {
    orderBy: positionOrder,
    select: { kind: true, categoryId: true },
  },
  featuredProducts: { orderBy: positionOrder, select: { productId: true } },
  menuItems: {
    orderBy: [{ location: "asc" }, positionOrder],
    select: {
      ...menuSelect,
      location: true,
      items: { orderBy: positionOrder, select: menuSelect },
    },
  },
  pages: {
    orderBy: positionOrder,
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      kind: true,
      blocks: { orderBy: positionOrder, select: { kind: true, text: true } },
    },
  },
} as const satisfies Prisma.StoreContentSelect;

export type ContentRow = Prisma.StoreContentGetPayload<{ select: typeof contentSelect }>;

type TargetKind = StoreContentTarget["kind"];

function target(
  kind: TargetKind | null,
  value: string | null,
): StoreContentTarget | null {
  return kind && value ? { kind, value } : null;
}

export function contentFromRow(row: ContentRow): StoreContentUpdate {
  const menus: StoreContentUpdate["menus"] = { HEADER: [], FOOTER: [] };
  for (const item of row.menuItems) {
    menus[item.location].push({
      id: item.id,
      label: item.label,
      status: item.status,
      target: target(item.targetKind, item.targetValue),
      items: item.items.map(({ id, label, status, targetKind, targetValue }) => ({
        id,
        label,
        status,
        target: { kind: targetKind, value: targetValue },
      })),
    });
  }
  return {
    version: row.version,
    announcement: {
      active: row.announcementActive,
      text: row.announcementText,
      target: target(row.announcementTargetKind, row.announcementTargetValue),
    },
    banners: row.banners.map(
      ({ targetKind, targetValue, startsAt, endsAt, ...banner }) => ({
        ...banner,
        target: target(targetKind, targetValue),
        startsAt: startsAt?.toISOString() ?? null,
        endsAt: endsAt?.toISOString() ?? null,
      }),
    ),
    featuredCategories: row.featuredCategories.map(({ kind, categoryId }) => ({
      kind,
      id: categoryId,
    })),
    featuredProducts: row.featuredProducts.map(({ productId }) => productId),
    menus,
    pages: row.pages,
  };
}

export function contentCreates(
  input: StoreContentUpdate,
): Pick<
  Prisma.StoreContentUpdateInput,
  "banners" | "featuredCategories" | "featuredProducts" | "menuItems" | "pages"
> {
  return {
    banners: {
      createMany: {
        data: input.banners.map(({ target, ...banner }, position) => ({
          ...banner,
          position,
          targetKind: target?.kind ?? null,
          targetValue: target?.value ?? null,
        })),
      },
    },
    featuredCategories: {
      createMany: {
        data: input.featuredCategories.map(({ id, kind }, position) => ({
          categoryId: id,
          kind,
          position,
        })),
      },
    },
    featuredProducts: {
      createMany: {
        data: input.featuredProducts.map((productId, position) => ({
          productId,
          position,
        })),
      },
    },
    menuItems: {
      create: (["HEADER", "FOOTER"] as const).flatMap((location) =>
        input.menus[location].map(({ target, items, ...item }, position) => ({
          ...item,
          location,
          position,
          targetKind: target?.kind ?? null,
          targetValue: target?.value ?? null,
          items: {
            createMany: {
              data: items.map(({ target: childTarget, ...child }, childPosition) => ({
                ...child,
                position: childPosition,
                targetKind: childTarget.kind,
                targetValue: childTarget.value,
              })),
            },
          },
        })),
      ),
    },
    pages: {
      create: input.pages.map(({ blocks, ...page }, position) => ({
        ...page,
        position,
        blocks: {
          createMany: {
            data: blocks.map((block, blockPosition) => ({
              ...block,
              position: blockPosition,
            })),
          },
        },
      })),
    },
  };
}
