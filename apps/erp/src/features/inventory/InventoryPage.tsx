import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  INVENTORY_MAX_SEARCH_LENGTH,
  type InventoryItemDto,
  type InventoryListDto,
  type InventoryStockStatus,
} from "@shopbns/types";
import { useState } from "react";
import { Button } from "../../components/Button";
import { api } from "../../lib/api";
import { InventoryAdjustmentDialog } from "./InventoryAdjustmentDialog";
import { InventoryCsvDialog } from "./InventoryCsvDialog";
import {
  InventoryPager,
  inventoryAlert,
  inventoryError,
  inventoryInput,
  inventorySecondaryButton,
  inventoryTextButton,
} from "./InventoryDialog";
import { InventoryHistoryDialog } from "./InventoryHistoryDialog";

type Filter = InventoryStockStatus | "ALL";
type Panel = { kind: "csv" } | { kind: "adjustment" | "history"; item: InventoryItemDto };

const statusLabels: Record<Filter, string> = {
  ALL: "All stock",
  IN_STOCK: "In stock",
  LOW_STOCK: "Low stock",
  SOLD_OUT: "Sold out",
};
const stockColors: Record<InventoryStockStatus, string> = {
  IN_STOCK: "bg-green-50 text-green-800",
  LOW_STOCK: "bg-amber-100 text-amber-950",
  SOLD_OUT: "bg-ink-100 text-ink-700",
};
const filters: Filter[] = ["ALL", "IN_STOCK", "LOW_STOCK", "SOLD_OUT"];

export function InventoryPage() {
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [cursors, setCursors] = useState<string[]>([]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState("");
  const cursor = cursors.at(-1);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["inventory", "list", submittedSearch, filter, cursor],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (submittedSearch) params.set("q", submittedSearch);
      if (filter !== "ALL") params.set("status", filter);
      if (cursor) params.set("cursor", cursor);
      const qs = params.toString();
      return api<InventoryListDto>(`/admin/inventory${qs ? `?${qs}` : ""}`, { signal });
    },
  });
  const nextCursor = query.data?.nextCursor;
  const closePanel = () => setPanel(null);

  function refreshInventory(message: string) {
    closePanel();
    setNotice(message);
    void client.invalidateQueries({ queryKey: ["inventory"] });
  }

  return (
    <section
      className="min-w-0 [container-type:inline-size]"
      aria-labelledby="inventory-heading"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1
            id="inventory-heading"
            className="font-display text-4xl font-semibold leading-none text-ink-800"
          >
            Inventory
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-600">
            Track stock by SKU. Held units are reserved and aren’t available to sell.
          </p>
        </div>
        <Button type="button" onClick={() => setPanel({ kind: "csv" })}>
          Import CSV
        </Button>
      </header>
      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-sm border border-green-100 bg-green-50 px-4 py-3 text-sm font-medium text-green-900"
        >
          {notice}
        </p>
      ) : null}

      <div className="mt-5 rounded-md border border-brand-sand bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-sand p-3 sm:p-4">
          <form
            className="flex min-w-0 flex-1 basis-64 gap-2 sm:max-w-lg"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              setSubmittedSearch(search.trim());
              setCursors([]);
            }}
          >
            <input
              aria-label="Product name or SKU"
              type="search"
              className={`${inventoryInput} min-w-0 text-sm`}
              placeholder="Product name or SKU"
              maxLength={INVENTORY_MAX_SEARCH_LENGTH}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button className={inventorySecondaryButton} type="submit">
              Search
            </button>
          </form>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Stock status">
            {filters.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filter === status}
                className={`min-h-11 rounded-sm px-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 ${filter === status ? "bg-green-800 text-white" : "text-green-800 hover:bg-green-50"}`}
                onClick={() => {
                  setFilter(status);
                  setCursors([]);
                }}
              >
                {statusLabels[status]}
              </button>
            ))}
          </div>
        </div>

        {query.isPending ? (
          <p role="status" className="p-5 text-sm text-ink-700">
            Loading inventory
          </p>
        ) : null}
        {query.isError ? (
          <div className="space-y-3 p-4">
            <p role="alert" className={inventoryAlert}>
              {inventoryError(query.error, "Inventory could not be loaded.")}
            </p>
            <button
              type="button"
              className={inventorySecondaryButton}
              onClick={() => void query.refetch()}
            >
              Retry
            </button>
          </div>
        ) : null}
        {query.data && !query.isError ? (
          query.data.items.length ? (
            <div
              role="region"
              aria-label="Variant stock"
              tabIndex={0}
              className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600"
            >
              <table className="w-full min-w-[41rem] text-left text-sm">
                <thead className="bg-ink-100 text-ink-700">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Product / SKU
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">
                      On hand
                    </th>
                    <th scope="col" className="px-3 py-3 text-right">
                      Held
                    </th>
                    <th
                      scope="col"
                      className="bg-green-100 px-3 py-3 text-right text-green-900"
                    >
                      Available
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((item) => {
                    const options = Object.entries(item.options)
                      .map(([name, value]) => `${name}: ${value}`)
                      .join(", ");
                    return (
                      <tr
                        key={item.variantId}
                        className="border-t border-ink-100 align-middle hover:bg-green-50/60"
                      >
                        <th
                          scope="row"
                          className="min-w-36 max-w-[18rem] break-words px-4 py-3 font-normal"
                        >
                          <span className="block font-semibold text-ink-800">
                            {item.productName}
                          </span>
                          <span className="block text-xs text-ink-600">{item.sku}</span>
                          {options ? (
                            <span className="mt-1 block text-xs text-ink-600">
                              {options}
                            </span>
                          ) : null}
                          {item.variantStatus === "ARCHIVED" ? (
                            <span className="mt-1 block text-xs font-semibold text-ink-600">
                              Archived variant
                            </span>
                          ) : null}
                        </th>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {item.onHand}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{item.held}</td>
                        <td className="bg-green-50 px-3 py-2 text-right font-semibold tabular-nums text-green-900">
                          {item.available}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`whitespace-nowrap rounded-sm px-2 py-1 text-xs font-semibold ${stockColors[item.stockStatus]}`}
                          >
                            {statusLabels[item.stockStatus]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-1 text-right">
                          <button
                            type="button"
                            className={inventoryTextButton}
                            aria-label={`Stock history for ${item.sku}`}
                            onClick={() => setPanel({ kind: "history", item })}
                          >
                            History
                          </button>
                          <button
                            type="button"
                            className={inventoryTextButton}
                            aria-label={`Adjust stock for ${item.sku}`}
                            onClick={() => setPanel({ kind: "adjustment", item })}
                          >
                            Adjust
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-5 text-sm text-ink-700">
              {submittedSearch || filter !== "ALL"
                ? "No variants match this search or stock filter."
                : "No stock records yet. Create a product variant in Catalogue to start tracking stock."}
            </p>
          )
        ) : null}
        {cursor || nextCursor ? (
          <div className="border-t border-ink-100">
            <InventoryPager
              page={cursors.length + 1}
              previous={
                cursor ? () => setCursors((current) => current.slice(0, -1)) : undefined
              }
              next={
                nextCursor
                  ? () => setCursors((current) => [...current, nextCursor])
                  : undefined
              }
            />
          </div>
        ) : null}
      </div>

      {panel?.kind === "adjustment" ? (
        <InventoryAdjustmentDialog
          item={panel.item}
          onClose={closePanel}
          onChanged={({ item }) =>
            refreshInventory(
              `Stock adjusted. ${item.sku} now has ${item.onHand} on hand.`,
            )
          }
          onStale={() =>
            refreshInventory(
              "Reloading inventory. Reopen the variant to review its current stock.",
            )
          }
        />
      ) : null}
      {panel?.kind === "history" ? (
        <InventoryHistoryDialog item={panel.item} onClose={closePanel} />
      ) : null}
      {panel?.kind === "csv" ? (
        <InventoryCsvDialog
          onClose={closePanel}
          onApplied={({ changedCount }) =>
            refreshInventory(
              `Stock counts applied to ${changedCount} ${changedCount === 1 ? "SKU" : "SKUs"}.`,
            )
          }
        />
      ) : null}
    </section>
  );
}
