import { useQuery } from "@tanstack/react-query";
import { getRetailPreview } from "./catalogueApi";
import { mediaUrl } from "./MediaEditor";
import { formatPrice } from "./VariantEditor";
import { QueryFailure, hint } from "./controls";

const stockLabels = {
  IN_STOCK: "In stock",
  LOW_STOCK: "Low stock",
  SOLD_OUT: "Sold out",
};

export function RetailPreview({ id, version }: { id: string; version: number }) {
  const preview = useQuery({
    queryKey: ["catalogue", "products", "preview", id, version],
    queryFn: ({ signal }) => getRetailPreview(id, signal),
    staleTime: 0,
  });
  if (preview.isPending)
    return (
      <p className={hint} role="status">
        Loading retail preview…
      </p>
    );
  if (preview.isError)
    return <QueryFailure error={preview.error} retry={() => void preview.refetch()} />;
  return (
    <div className="space-y-3 rounded-sm border border-brand-sand bg-ink-50 p-4">
      <p className={hint}>
        Preview of the saved retail details. This is not a storefront page.
      </p>
      {preview.data.breadcrumb.length > 0 && (
        <p className={hint}>
          {preview.data.breadcrumb.map(({ name }) => name).join(" / ")}
        </p>
      )}
      <h4 className="break-words text-base font-semibold text-ink-800">
        {preview.data.name}
      </h4>
      {preview.data.description && (
        <p className="max-w-prose whitespace-pre-line break-words text-ink-700">
          {preview.data.description}
        </p>
      )}
      {preview.data.images.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Retail preview images">
          {preview.data.images.map((image) => (
            <li key={image.id}>
              <img
                alt={image.alt}
                src={mediaUrl(image.url)}
                loading="lazy"
                className="h-20 w-20 rounded-sm border border-brand-sand bg-white object-contain"
              />
            </li>
          ))}
        </ul>
      )}
      <ul className="divide-y divide-brand-sand" aria-label="Retail preview varieties">
        {preview.data.variants.map((variant) => (
          <li
            key={variant.sku}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <div className="min-w-0 break-words">
              <p className="font-medium text-ink-800">
                {Object.entries(variant.options)
                  .map(([name, value]) => `${name}: ${value}`)
                  .join(" / ") || "Standard variant"}
              </p>
              <p className={hint}>{stockLabels[variant.stockStatus]}</p>
            </div>
            <p className="flex flex-wrap gap-x-2 tabular-nums text-ink-800">
              <span className="font-semibold">
                {formatPrice(variant.retailPricePaise)}
              </span>
              {variant.compareAtPricePaise !== null && (
                <del className="text-ink-600">
                  {formatPrice(variant.compareAtPricePaise)}
                </del>
              )}
            </p>
          </li>
        ))}
      </ul>
      {preview.data.variants.length === 0 && (
        <p className={hint}>There are no active variants to preview.</p>
      )}
    </div>
  );
}
