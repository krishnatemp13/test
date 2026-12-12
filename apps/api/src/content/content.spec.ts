import { GUARDS_METADATA } from "@nestjs/common/constants";
import {
  StoreContentUpdateBody,
  StoreDestinationUrl,
  type StoreContentUpdate,
} from "@shopbns/types";
import type { AuditService } from "../audit/audit.service";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import type { PrismaService } from "../core/prisma/prisma.service";
import { SettingsController } from "../settings/settings.controller";
import { ContentController } from "./content.controller";
import type { ContentRow } from "./content-records";
import { ContentService } from "./content.service";

const now = new Date("2026-06-15T10:00:00.000Z");
const draftId = "f983149c-93a9-4915-89df-7be19b0d7c3c";
const pageId = "d4b21777-205e-4ff5-b49f-eb71b9465b6d";
const bannerId = "80e103eb-9f35-411a-a1de-2e3767cafd5c";
const desktop = "http://localhost:4000/v1/media/banner-media/original.webp";
const defaults: StoreContentUpdate = {
  version: 1,
  announcement: { active: false, text: null, target: null },
  banners: [],
  featuredCategories: [],
  featuredProducts: [],
  menus: { HEADER: [], FOOTER: [] },
  pages: [],
};
const emptyRow: ContentRow = {
  version: 1,
  updatedAt: now,
  announcementActive: false,
  announcementText: null,
  announcementTargetKind: null,
  announcementTargetValue: null,
  banners: [],
  featuredCategories: [],
  featuredProducts: [],
  menuItems: [],
  pages: [],
};
const business = {
  shopName: "ShopWithBNS",
  address: "Market Road",
  phone: "+919876543210",
  whatsappNumber: null,
  email: null,
  hours: null,
  mapUrl: "https://maps.example/shop",
  wholesaleApplyLinkVisible: true,
  wholesaleProgramEnabled: false,
  blockedPincodes: ["313001"],
  cashOnDeliveryFeePaise: 1000,
  version: 20,
};
const activeBanner = {
  id: bannerId,
  title: "Same-minute start",
  status: "PUBLISHED",
  imageId: "banner-media",
  mobileImageId: "mobile-media",
  startsAt: now,
  endsAt: null,
  targetKind: "PAGE",
  targetValue: draftId,
} as const;

function fixture(row: ContentRow = emptyRow, count = 1) {
  const tx = {
    storeContent: {
      findUnique: jest.fn().mockResolvedValue(row),
      updateMany: jest.fn().mockResolvedValue({ count }),
      update: jest.fn(),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ ...row, version: 2 }),
    },
    storeSettings: { findUnique: jest.fn().mockResolvedValue(business) },
    storeBanner: { deleteMany: jest.fn() },
    storeFeaturedCategory: { deleteMany: jest.fn() },
    storeFeaturedProduct: { deleteMany: jest.fn() },
    storeMenuItem: { deleteMany: jest.fn() },
    storePage: { deleteMany: jest.fn() },
    media: { findMany: jest.fn().mockResolvedValue([]) },
    parentCategory: { findMany: jest.fn().mockResolvedValue([]) },
    category: { findMany: jest.fn().mockResolvedValue([]) },
    product: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const transact = jest.fn((operation: (transaction: typeof tx) => unknown) =>
    operation(tx),
  );
  const write = jest.fn().mockResolvedValue(undefined);
  const service = new ContentService(
    { $transaction: transact } as unknown as PrismaService,
    { write } as unknown as AuditService,
  );
  return { service, tx, write };
}

describe("store content", () => {
  it("requires full admin sessions on both controllers", () => {
    for (const controller of [SettingsController, ContentController]) {
      expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toContain(
        FullAdminSessionGuard,
      );
    }
  });

  it("validates banner schedule, publication requirements, structured text and destination URLs", () => {
    expect(StoreDestinationUrl.parse("https://example.com/offers")).toBe(
      "https://example.com/offers",
    );
    for (const url of [
      "//example.com",
      "https://site.example@other.example",
      "javascript:void(0)",
      "/admin",
      "/pages/hidden",
      "https:\\example.com",
    ]) {
      expect(StoreDestinationUrl.safeParse(url).success).toBe(false);
    }
    const banner = {
      id: bannerId,
      title: "Offer",
      status: "PUBLISHED",
      imageId: "banner-media",
      mobileImageId: null,
      startsAt: "2026-06-15T15:30:00+05:30",
      endsAt: "2026-06-15T11:00:00Z",
      target: null,
    };
    expect(
      StoreContentUpdateBody.parse({ ...defaults, banners: [banner] }).banners[0]
        ?.startsAt,
    ).toBe(now.toISOString());
    const invalid = [
      { banners: [{ ...banner, endsAt: now.toISOString() }] },
      { banners: [{ ...banner, startsAt: "2026-06-15T15:30:00+77:30" }] },
      { banners: [{ ...banner, imageId: null }] },
      { featuredProducts: ["product1", "product1"] },
      {
        announcement: {
          active: true,
          text: "<strong>unsafe markup</strong>",
          target: null,
        },
      },
      {
        pages: [
          {
            id: pageId,
            kind: "POLICY",
            slug: "privacy",
            title: "Privacy",
            status: "PUBLISHED",
            blocks: [],
          },
        ],
      },
    ];
    for (const change of invalid)
      expect(StoreContentUpdateBody.safeParse({ ...defaults, ...change }).success).toBe(
        false,
      );
  });

  it("claims the version, rejects missing references and skips write work on a stale version", async () => {
    const missing = fixture();
    await expect(
      missing.service.update(
        { ...defaults, featuredProducts: ["missing-product"] },
        "admin",
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { code: "INVALID_CONTENT_REFERENCE", field: "featuredProducts.0" },
    });
    expect(missing.tx.storeFeaturedProduct.deleteMany).not.toHaveBeenCalled();
    expect(missing.write).not.toHaveBeenCalled();
    const stale = fixture(emptyRow, 0);
    await expect(
      stale.service.update({ ...defaults, featuredProducts: ["product"] }, "admin"),
    ).rejects.toMatchObject({ status: 409 });
    expect(stale.tx.product.findMany).not.toHaveBeenCalled();
    expect(stale.write).not.toHaveBeenCalled();
  });

  it("replaces only edited lists in the versioned transaction and writes the audit together", async () => {
    const { service, tx, write } = fixture();
    const product = {
      id: "product",
      name: "Velvet poshak",
      status: "DRAFT",
      slug: "velvet-poshak",
      categories: [],
    };
    tx.product.findMany.mockResolvedValue([product]);
    tx.storeContent.findUniqueOrThrow.mockResolvedValue({
      ...emptyRow,
      version: 2,
      featuredProducts: [{ productId: product.id }],
    });
    const result = await service.update(
      { ...defaults, featuredProducts: [product.id] },
      "admin",
    );
    expect(tx.storeContent.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "store", version: 1 } }),
    );
    expect(tx.storeFeaturedProduct.deleteMany).toHaveBeenCalledWith({
      where: { contentId: "store" },
    });
    expect(tx.storeBanner.deleteMany).not.toHaveBeenCalled();
    expect(tx.storeContent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          featuredProducts: {
            createMany: { data: [{ productId: "product", position: 0 }] },
          },
        },
      }),
    );
    expect(write).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "admin",
        metadata: { changedSections: ["featuredProducts"], version: 2 },
      }),
      tx,
    );
    expect(result).toMatchObject({
      version: 2,
      featuredProducts: ["product"],
      references: [{ id: "product", status: "DRAFT" }],
    });
  });

  it("returns only the currently scheduled and public-safe storefront projection", async () => {
    const { service, tx } = fixture({
      ...emptyRow,
      announcementActive: true,
      announcementText: "New arrivals",
      announcementTargetKind: "PAGE",
      announcementTargetValue: pageId,
      banners: [
        activeBanner,
        { ...activeBanner, title: "Ends right now", startsAt: null, endsAt: now },
        {
          ...activeBanner,
          title: "Future launch",
          startsAt: new Date(now.getTime() + 1000),
        },
        { ...activeBanner, title: "Draft banner", status: "DRAFT" },
        { ...activeBanner, title: "Missing desktop", imageId: "gone" },
      ],
      featuredCategories: [
        { kind: "CATEGORY", categoryId: "category" },
        { kind: "PARENT_CATEGORY", categoryId: "draft-parent" },
      ],
      featuredProducts: [
        { productId: "public-product" },
        { productId: "private-product" },
        { productId: "multiple-primaries" },
      ],
      pages: [
        {
          id: pageId,
          title: "Returns",
          slug: "returns",
          status: "PUBLISHED",
          kind: "POLICY",
          blocks: [{ kind: "PARAGRAPH", text: "Return window: 14 days." }],
        },
        {
          id: draftId,
          title: "Private page",
          slug: "hidden-draft",
          status: "DRAFT",
          kind: "INFO",
          blocks: [],
        },
      ],
      menuItems: [
        {
          id: "m1",
          label: "Policies",
          targetKind: null,
          targetValue: null,
          status: "PUBLISHED",
          location: "HEADER",
          items: [
            {
              id: "child-1",
              label: "Returns",
              targetKind: "PAGE",
              targetValue: pageId,
              status: "PUBLISHED",
            },
            {
              id: "child-2",
              label: "Draft destination",
              targetKind: "PAGE",
              targetValue: draftId,
              status: "PUBLISHED",
            },
            {
              id: "child-3",
              label: "Draft child",
              targetKind: "PAGE",
              targetValue: pageId,
              status: "DRAFT",
            },
          ],
        },
        {
          id: "m2",
          label: "Draft menu",
          targetKind: "PAGE",
          targetValue: pageId,
          status: "DRAFT",
          location: "FOOTER",
          items: [],
        },
      ],
    });
    tx.category.findMany.mockResolvedValue([
      {
        id: "category",
        name: "Poshak",
        slug: "poshak",
        status: "PUBLISHED",
        parent: { name: "Shringar", slug: "shringar" },
      },
    ]);
    tx.product.findMany.mockResolvedValue([
      {
        id: "public-product",
        name: "Velvet poshak",
        slug: "velvet-poshak",
        status: "PUBLISHED",
        categories: [{ categoryId: "category" }],
        wholesalePricePaise: 2500,
      },
      {
        id: "multiple-primaries",
        name: "Invalid product",
        slug: "bad",
        status: "PUBLISHED",
        categories: [{ categoryId: "category" }, { categoryId: "other" }],
      },
    ]);
    tx.media.findMany.mockResolvedValue([
      {
        id: "banner-media",
        url: desktop,
        alt: "Traditional poshak",
        storageKey: "private-key",
      },
      { id: "mobile-media", url: "javascript:void(0)", alt: "Not a safe image URL" },
    ]);
    const preview = await service.preview(now);
    expect(preview).toEqual({
      asOf: now.toISOString(),
      business: {
        shopName: business.shopName,
        address: business.address,
        phone: business.phone,
        whatsappNumber: null,
        email: null,
        hours: null,
        mapUrl: business.mapUrl,
      },
      wholesaleApplyLinkVisible: false,
      announcement: { text: "New arrivals", href: "/pages/returns" },
      banners: [
        {
          title: "Same-minute start",
          image: { url: desktop, alt: "Traditional poshak" },
          mobileImage: null,
          href: null,
        },
      ],
      featuredCategories: [{ label: "Poshak", href: "/c/shringar/poshak" }],
      featuredProducts: [{ label: "Velvet poshak", href: "/p/velvet-poshak" }],
      menus: {
        HEADER: [
          {
            label: "Policies",
            href: null,
            items: [{ label: "Returns", href: "/pages/returns" }],
          },
        ],
        FOOTER: [],
      },
      pages: [
        {
          title: "Returns",
          slug: "returns",
          kind: "POLICY",
          blocks: [{ kind: "PARAGRAPH", text: "Return window: 14 days." }],
        },
      ],
    });
    expect(tx.category.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "PUBLISHED",
          parent: { status: "PUBLISHED" },
        }),
      }),
    );
    expect(tx.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "PUBLISHED",
          categories: {
            some: {
              isPrimary: true,
              category: { status: "PUBLISHED", parent: { status: "PUBLISHED" } },
            },
          },
        }),
      }),
    );
  });
});
