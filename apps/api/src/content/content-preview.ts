import {
  StoreDestinationUrl,
  StoreHttpsUrl,
  type StoreContentPreview,
  type StoreContentTarget,
  type StoreContentUpdate,
} from "@shopbns/types";
import { referenceKey, type ResolvedReferences } from "./content-references";

export function previewableContent(
  input: StoreContentUpdate,
  now: Date,
): StoreContentUpdate {
  const menu = (items: StoreContentUpdate["menus"]["HEADER"]) =>
    items
      .filter((item) => item.status === "PUBLISHED")
      .map((item) => ({
        ...item,
        items: item.items.filter((child) => child.status === "PUBLISHED"),
      }));
  const timestamp = now.getTime();
  return {
    ...input,
    announcement: input.announcement.active
      ? input.announcement
      : { active: false, text: null, target: null },
    banners: input.banners.filter(
      (banner) =>
        banner.status === "PUBLISHED" &&
        (banner.startsAt === null || Date.parse(banner.startsAt) <= timestamp) &&
        (banner.endsAt === null || timestamp < Date.parse(banner.endsAt)),
    ),
    menus: { HEADER: menu(input.menus.HEADER), FOOTER: menu(input.menus.FOOTER) },
    pages: input.pages.filter((page) => page.status === "PUBLISHED"),
  };
}

type PreviewSettings = StoreContentPreview["business"] & {
  wholesaleProgramEnabled: boolean;
  wholesaleApplyLinkVisible: boolean;
};

/** Only accepts the scheduled and published subset plus references resolved with public visibility rules. */
export function projectPreview(
  content: StoreContentUpdate,
  refs: ResolvedReferences,
  settings: PreviewSettings,
  now: Date,
): StoreContentPreview {
  const pageLinks = new Map(
    content.pages.map((page) => [page.id, `/pages/${encodeURIComponent(page.slug)}`]),
  );
  const hrefFor = (target: StoreContentTarget | null): string | null => {
    if (!target) return null;
    if (target.kind === "PAGE") return pageLinks.get(target.value) ?? null;
    if (target.kind === "URL") {
      const result = StoreDestinationUrl.safeParse(target.value);
      return result.success ? result.data : null;
    }
    return refs.links.get(referenceKey(target.kind, target.value))?.href ?? null;
  };
  const menu = (items: StoreContentUpdate["menus"]["HEADER"]) =>
    items.flatMap((item) => {
      const href = hrefFor(item.target);
      if (item.target && !href) return [];
      const children = item.items.flatMap((child) => {
        const childHref = hrefFor(child.target);
        return childHref ? [{ label: child.label, href: childHref }] : [];
      });
      return href || children.length
        ? [{ label: item.label, href, items: children }]
        : [];
    });
  const { shopName, address, phone, whatsappNumber, email, hours } = settings;
  const mapUrl = StoreHttpsUrl.safeParse(settings.mapUrl);
  return {
    asOf: now.toISOString(),
    business: {
      shopName,
      address,
      phone,
      whatsappNumber,
      email,
      hours,
      mapUrl: mapUrl.success ? mapUrl.data : null,
    },
    wholesaleApplyLinkVisible:
      settings.wholesaleProgramEnabled && settings.wholesaleApplyLinkVisible,
    announcement:
      content.announcement.active && content.announcement.text
        ? { text: content.announcement.text, href: hrefFor(content.announcement.target) }
        : null,
    banners: content.banners.flatMap((banner) => {
      const image = banner.imageId ? refs.images.get(banner.imageId) : undefined;
      if (!image) return [];
      return [
        {
          title: banner.title,
          image,
          href: hrefFor(banner.target),
          mobileImage:
            (banner.mobileImageId && refs.images.get(banner.mobileImageId)) || null,
        },
      ];
    }),
    featuredCategories: content.featuredCategories.flatMap(
      ({ kind, id }) => refs.links.get(referenceKey(kind, id)) ?? [],
    ),
    featuredProducts: content.featuredProducts.flatMap(
      (id) => refs.links.get(referenceKey("PRODUCT", id)) ?? [],
    ),
    menus: { HEADER: menu(content.menus.HEADER), FOOTER: menu(content.menus.FOOTER) },
    pages: content.pages.map(({ slug, title, kind, blocks }) => ({
      slug,
      title,
      kind,
      blocks: blocks.map((block) => ({ kind: block.kind, text: block.text })),
    })),
  };
}
