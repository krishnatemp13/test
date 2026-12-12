import { useEffect, useState, type ReactNode } from "react";
import type {
  ContentPreviewLink,
  ContentPreviewMenuItem,
  StoreContentPreview,
} from "@shopbns/types";
import { API_URL } from "../../env";
import { api, ApiError } from "../../lib/api";
import { EditorError, secondaryButton } from "../settings/editor-ui";

function PreviewSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-brand-sand px-4 py-3">
      <h3 className="text-sm font-semibold text-green-800">{title}</h3>
      {children}
    </section>
  );
}

function Destination({ href }: { href: string | null }) {
  return href && <span className="block break-all text-xs text-ink-600">{href}</span>;
}

function PreviewLinks({ links, empty }: { links: ContentPreviewLink[]; empty: string }) {
  return links.length ? (
    <ul className="space-y-2">
      {links.map(({ label, href }, index) => (
        <li key={`${index}:${href}`}>
          <span className="block break-words text-sm font-medium">{label}</span>
          <Destination href={href} />
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-xs text-ink-600">{empty}</p>
  );
}

function MenuPreview({ items }: { items: ContentPreviewMenuItem[] }) {
  if (!items.length) return <p className="text-xs text-ink-600">No visible links.</p>;
  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={`${index}:${item.label}`}>
          <p className="break-words text-sm font-medium">{item.label}</p>
          <Destination href={item.href} />
          {item.items.length > 0 && (
            <div className="ml-2 mt-1.5 border-l border-brand-sand pl-3">
              <PreviewLinks links={item.items} empty="" />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function mediaSrc(url: string): string {
  if (!url.startsWith("/")) return url;
  return new URL(url, new URL(API_URL, window.location.origin)).href;
}

function ProofSheet({ preview }: { preview: StoreContentPreview }) {
  const [mobile, setMobile] = useState(false);
  const { business, announcement, banners, asOf } = preview;
  const captured = new Date(asOf);
  const contact = [
    ["Address", business.address],
    ["Phone", business.phone],
    ["WhatsApp", business.whatsappNumber],
    ["Email", business.email],
    ["Hours", business.hours],
    ["Map", business.mapUrl],
  ];
  return (
    <div className="min-w-0 overflow-hidden rounded-sm border border-brand-sand bg-white">
      <div className="bg-green-800 px-4 py-4 text-white">
        <p className="break-words font-display text-3xl font-semibold leading-tight">
          {business.shopName}
        </p>
        <p className="mt-1 text-xs text-green-100">
          As of <time dateTime={asOf}>{captured.toLocaleString()}</time>
        </p>
      </div>
      {announcement && (
        <div className="break-words border-b border-brand-sand bg-green-50 px-4 py-2 text-sm font-semibold text-green-800">
          {announcement.text}
          <Destination href={announcement.href} />
        </div>
      )}
      <PreviewSection title="Homepage banners">
        {banners.some((banner) => banner.mobileImage) && (
          <button
            type="button"
            aria-pressed={mobile}
            className={secondaryButton}
            onClick={() => setMobile(!mobile)}
          >
            {mobile ? "Show desktop images" : "Show mobile images"}
          </button>
        )}
        {!banners.length && (
          <p className="text-xs text-ink-600">No banners are active now.</p>
        )}
        {banners.map((banner, index) => {
          const image = (mobile ? banner.mobileImage : null) ?? banner.image;
          return (
            <figure
              className="overflow-hidden rounded-sm border border-brand-sand"
              key={`${index}:${banner.title}`}
            >
              <img
                src={mediaSrc(image.url)}
                alt={image.alt}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="max-h-48 w-full bg-brand-cream object-contain"
              />
              <figcaption className="break-words px-3 py-2 text-sm font-medium">
                {banner.title}
                <Destination href={banner.href} />
              </figcaption>
            </figure>
          );
        })}
      </PreviewSection>
      <PreviewSection title="Featured categories">
        <PreviewLinks links={preview.featuredCategories} empty="No visible categories." />
      </PreviewSection>
      <PreviewSection title="Featured products">
        <PreviewLinks links={preview.featuredProducts} empty="No visible products." />
      </PreviewSection>
      <PreviewSection title="Header menu">
        <MenuPreview items={preview.menus.HEADER} />
      </PreviewSection>
      <PreviewSection title="Footer menu">
        <MenuPreview items={preview.menus.FOOTER} />
      </PreviewSection>
      <PreviewSection title="Published pages">
        {!preview.pages.length && (
          <p className="text-xs text-ink-600">No pages are published.</p>
        )}
        {preview.pages.map((page) => (
          <details key={page.slug} className="border-b border-brand-sand pb-2">
            <summary className="cursor-pointer break-words text-sm font-semibold text-green-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600">
              {page.title}
            </summary>
            <div className="mt-2 space-y-2 break-words">
              <Destination href={`/pages/${page.slug}`} />
              {page.blocks.map((block, i) =>
                block.kind === "HEADING" ? (
                  <h4 key={i} className="text-sm font-semibold">
                    {block.text}
                  </h4>
                ) : (
                  <p key={i} className="whitespace-pre-wrap text-sm text-ink-700">
                    {block.text}
                  </p>
                ),
              )}
            </div>
          </details>
        ))}
      </PreviewSection>
      <PreviewSection title="Business contact">
        {contact.some(([, value]) => !!value) ? (
          <dl className="space-y-2 text-sm">
            {contact.map(
              ([label, value]) =>
                value && (
                  <div key={label}>
                    <dt className="font-medium">{label}</dt>
                    <dd className="whitespace-pre-wrap break-words text-xs text-ink-600">
                      {value}
                    </dd>
                  </div>
                ),
            )}
          </dl>
        ) : (
          <p className="text-xs text-ink-600">Add contact details in Store settings.</p>
        )}
        {preview.wholesaleApplyLinkVisible && (
          <p className="text-sm font-semibold text-green-800">Apply for wholesale</p>
        )}
      </PreviewSection>
    </div>
  );
}

export function ContentPreview({ version, dirty }: { version: number; dirty: boolean }) {
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<
    { key: string; data: StoreContentPreview } | { key: string; error: string } | null
  >(null);
  const key = `${version}:${refresh}`;
  useEffect(() => {
    const abort = new AbortController();
    void api<StoreContentPreview>("/admin/content/preview", { signal: abort.signal })
      .then((data) => {
        if (!abort.signal.aborted) setResult({ key, data });
      })
      .catch((err: unknown) => {
        if (!abort.signal.aborted)
          setResult({
            key,
            error:
              err instanceof ApiError
                ? err.message
                : "Couldn't load the preview. Try refreshing it.",
          });
      });
    return () => abort.abort();
  }, [key]);
  const isLoading = result?.key !== key;
  return (
    <aside
      aria-labelledby="store-preview"
      className="order-first min-w-0 space-y-3 xl:order-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="store-preview" className="font-semibold text-green-800">
          Saved storefront preview
        </h2>
        <button
          type="button"
          className={secondaryButton}
          disabled={isLoading}
          onClick={() => setRefresh((count) => count + 1)}
        >
          Refresh preview
        </button>
      </div>
      <p className="text-xs leading-relaxed text-ink-600">
        {dirty ? "Save your changes to see them here. " : ""}Only published content,
        active banners and available destinations are shown.
      </p>
      {isLoading ? (
        <p role="status" className="text-sm text-ink-600">
          Loading preview…
        </p>
      ) : "error" in result ? (
        <EditorError>{result.error}</EditorError>
      ) : (
        <ProofSheet preview={result.data} />
      )}
    </aside>
  );
}
