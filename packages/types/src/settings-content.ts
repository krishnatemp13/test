import { z } from "zod";

const text = (max: number, multiline = false) =>
  z
    .string()
    .max(max)
    .trim()
    .min(1, "Enter some text.")
    .refine(
      (value) =>
        !/[<>\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\p{Bidi_Control}]/u.test(value) &&
        (multiline || !/[\r\n\t]/.test(value)),
      "Enter plain text without angle brackets or control characters.",
    )
    .transform((value) => value.replace(/\r\n?/g, "\n"));

const version = z.number().int().min(1).max(2_147_483_646);
const paise = z.number().int().min(0).max(2_147_483_647);
const phone = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, "Use an international number, e.g. +919876543210.");
const pincode = z.string().regex(/^[1-9]\d{5}$/, "Use a six-digit Indian pincode.");
const entityId = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);
const contentId = z.string().uuid();
const slug = z
  .string()
  .trim()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits and hyphens.");

const isHttps = (value: string) => {
  if (!/^https:\/\/[^/]/i.test(value) || /[\\\s\u0000-\u001F\u007F]/u.test(value))
    return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
};

export const StoreHttpsUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(isHttps, "Use an HTTPS URL without credentials.");
export const StoreDestinationUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) => ["/", "/search", "/video-call"].includes(value) || isHttps(value),
    "Use an HTTPS URL, /, /search or /video-call. Select a catalogue item or page for its store link.",
  );

export const StoreSettingsUpdateBody = z
  .object({
    version,
    shopName: text(120),
    address: text(500, true).nullable(),
    phone: phone.nullable(),
    whatsappNumber: phone.nullable(),
    email: z.string().trim().max(254).email().nullable(),
    hours: text(400, true).nullable(),
    mapUrl: StoreHttpsUrl.nullable(),
    deliveryEnabled: z.boolean(),
    deliveryFlatFeePaise: paise,
    freeDeliveryThresholdPaise: paise.nullable(),
    storePickupEnabled: z.boolean(),
    blockedPincodes: z
      .array(pincode)
      .max(200)
      .refine(
        (values) => new Set(values).size === values.length,
        "Remove duplicate pincodes.",
      ),
    cashOnDeliveryEnabled: z.boolean(),
    cashOnDeliveryLimitPaise: paise.positive().nullable(),
    cashOnDeliveryFeePaise: paise,
    wholesaleProgramEnabled: z.boolean(),
    wholesaleApplyLinkVisible: z.boolean(),
  })
  .strict();

export type StoreSettingsUpdate = z.infer<typeof StoreSettingsUpdateBody>;
export type StoreSettingsDto = StoreSettingsUpdate & { id: "store"; updatedAt: string };

export const ContentReferenceKind = z.enum([
  "PARENT_CATEGORY",
  "CATEGORY",
  "PRODUCT",
  "MEDIA",
]);
export type ContentReferenceKind = z.infer<typeof ContentReferenceKind>;
export const ContentReferenceQuery = z
  .object({
    kind: ContentReferenceKind,
    q: z.string().trim().max(100).optional(),
  })
  .strict();

export const StoreContentTarget = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("URL"), value: StoreDestinationUrl }).strict(),
  z.object({ kind: z.literal("PARENT_CATEGORY"), value: entityId }).strict(),
  z.object({ kind: z.literal("CATEGORY"), value: entityId }).strict(),
  z.object({ kind: z.literal("PRODUCT"), value: entityId }).strict(),
  z.object({ kind: z.literal("PAGE"), value: contentId }).strict(),
]);
export type StoreContentTarget = z.infer<typeof StoreContentTarget>;

const status = z.enum(["DRAFT", "PUBLISHED"]);
const instant = z
  .string()
  .datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)), "Enter a valid date and time.")
  .transform((value) => new Date(value).toISOString());
const announcement = z
  .object({
    active: z.boolean(),
    text: text(200).nullable(),
    target: StoreContentTarget.nullable(),
  })
  .strict()
  .refine((item) => !item.active || item.text !== null, {
    path: ["text"],
    message: "Add announcement text before turning it on.",
  });

const banner = z
  .object({
    id: contentId,
    title: text(120),
    imageId: entityId.nullable(),
    mobileImageId: entityId.nullable(),
    target: StoreContentTarget.nullable(),
    startsAt: instant.nullable(),
    endsAt: instant.nullable(),
    status,
  })
  .strict()
  .superRefine((item, ctx) => {
    if (item.status === "PUBLISHED" && !item.imageId) {
      ctx.addIssue({
        code: "custom",
        path: ["imageId"],
        message: "Choose a desktop image before publishing.",
      });
    }
    if (
      item.startsAt &&
      item.endsAt &&
      Date.parse(item.startsAt) >= Date.parse(item.endsAt)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "End time must be after start time.",
      });
    }
  });

const featuredCategory = z
  .object({
    kind: z.enum(["PARENT_CATEGORY", "CATEGORY"]),
    id: entityId,
  })
  .strict();

const menuChild = z
  .object({
    id: contentId,
    label: text(100),
    target: StoreContentTarget,
    status,
  })
  .strict();
const menuItem = z
  .object({
    id: contentId,
    label: text(100),
    target: StoreContentTarget.nullable(),
    status,
    items: z.array(menuChild).max(12),
  })
  .strict()
  .refine(
    (item) =>
      item.status === "DRAFT" ||
      item.target ||
      item.items.some((child) => child.status === "PUBLISHED"),
    {
      path: ["target"],
      message: "Give the published item a destination or a published child link.",
    },
  );

const pageBlock = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("HEADING"), text: text(120) }).strict(),
  z.object({ kind: z.literal("PARAGRAPH"), text: text(2000, true) }).strict(),
]);
const page = z
  .object({
    id: contentId,
    kind: z.enum(["INFO", "POLICY"]),
    slug,
    title: text(120),
    status,
    blocks: z.array(pageBlock).max(16),
  })
  .strict()
  .refine(
    (item) =>
      item.status === "DRAFT" || item.blocks.some((block) => block.kind === "PARAGRAPH"),
    {
      path: ["blocks"],
      message: "Add a paragraph before publishing this page.",
    },
  );

export const storeContentLimits = {
  banners: 12,
  featuredCategories: 24,
  featuredProducts: 32,
  menuItems: 16,
  childLinks: 12,
  pages: 12,
  pageBlocks: 16,
  bodyBytes: 90 * 1024,
} as const;

export const StoreContentUpdateBody = z
  .object({
    version,
    announcement,
    banners: z.array(banner).max(storeContentLimits.banners),
    featuredCategories: z
      .array(featuredCategory)
      .max(storeContentLimits.featuredCategories),
    featuredProducts: z.array(entityId).max(storeContentLimits.featuredProducts),
    menus: z
      .object({
        HEADER: z.array(menuItem).max(storeContentLimits.menuItems),
        FOOTER: z.array(menuItem).max(storeContentLimits.menuItems),
      })
      .strict(),
    pages: z.array(page).max(storeContentLimits.pages),
  })
  .strict()
  .superRefine((body, ctx) => {
    const check = (values: string[], path: string[], message: string) => {
      if (new Set(values).size !== values.length)
        ctx.addIssue({ code: "custom", path, message });
    };
    check(
      body.banners.map((item) => item.id),
      ["banners"],
      "Banner IDs must be unique.",
    );
    check(
      body.featuredCategories.map((item) => `${item.kind}:${item.id}`),
      ["featuredCategories"],
      "Remove duplicate featured categories.",
    );
    check(
      body.featuredProducts,
      ["featuredProducts"],
      "Remove duplicate featured products.",
    );
    const items = [...body.menus.HEADER, ...body.menus.FOOTER];
    check(
      items.map((item) => item.id),
      ["menus"],
      "Menu item IDs must be unique.",
    );
    check(
      items.flatMap((item) => item.items.map((child) => child.id)),
      ["menus"],
      "Child link IDs must be unique.",
    );
    check(
      body.pages.map((item) => item.id),
      ["pages"],
      "Page IDs must be unique.",
    );
    check(
      body.pages.map((item) => item.slug),
      ["pages"],
      "Page slugs must be unique.",
    );
  });

export type StoreContentUpdate = z.infer<typeof StoreContentUpdateBody>;
export type StoreBannerDto = z.infer<typeof banner>;
export type StoreMenuItemDto = z.infer<typeof menuItem>;
export type StoreMenuChildDto = z.infer<typeof menuChild>;
export type StorePageDto = z.infer<typeof page>;
export type StorePageBlockDto = z.infer<typeof pageBlock>;

export interface ContentReferenceOption {
  kind: ContentReferenceKind;
  id: string;
  label: string;
  detail?: string;
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
}

export interface StoreContentDto extends StoreContentUpdate {
  id: "store";
  updatedAt: string;
  references: ContentReferenceOption[];
}

export interface ContentPreviewImage {
  url: string;
  alt: string;
}

export interface ContentPreviewLink {
  label: string;
  href: string;
}

export interface ContentPreviewMenuItem {
  label: string;
  href: string | null;
  items: ContentPreviewLink[];
}

/** Public-safe fields; access to the preview itself still requires an admin session. */
export interface StoreContentPreview {
  asOf: string;
  business: Pick<
    StoreSettingsDto,
    "shopName" | "address" | "phone" | "whatsappNumber" | "email" | "hours" | "mapUrl"
  >;
  wholesaleApplyLinkVisible: boolean;
  announcement: { text: string; href: string | null } | null;
  banners: {
    title: string;
    image: ContentPreviewImage;
    mobileImage: ContentPreviewImage | null;
    href: string | null;
  }[];
  featuredCategories: ContentPreviewLink[];
  featuredProducts: ContentPreviewLink[];
  menus: Record<"HEADER" | "FOOTER", ContentPreviewMenuItem[]>;
  pages: {
    slug: string;
    title: string;
    kind: StorePageDto["kind"];
    blocks: StorePageBlockDto[];
  }[];
}
