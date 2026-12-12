import { useQuery } from "@tanstack/react-query";
import type { InventoryHistoryDto, InventoryItemDto } from "@shopbns/types";
import { useState } from "react";
import { api } from "../../lib/api";
import {
  formatDelta,
  InventoryDialog,
  InventoryPager,
  inventoryAlert,
  inventoryError,
  inventorySecondaryButton,
  reasonLabels,
} from "./InventoryDialog";

const historyDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function InventoryHistoryDialog({
  item,
  onClose,
}: {
  item: InventoryItemDto;
  onClose: () => void;
}) {
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const query = useQuery({
    queryKey: ["inventory", "history", item.variantId, cursor],
    queryFn: ({ signal }) =>
      api<InventoryHistoryDto>(
        `/admin/inventory/${encodeURIComponent(item.variantId)}/movements${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
        { signal },
      ),
  });
  const nextCursor = query.data?.nextCursor;

  return (
    <InventoryDialog
      title="Stock history"
      subtitle={`${item.productName} / ${item.sku}`}
      wide
      onClose={onClose}
    >
      {query.isPending ? (
        <p role="status" className="text-sm text-ink-700">
          Loading stock history
        </p>
      ) : null}
      {query.isError ? (
        <div className="space-y-3">
          <p role="alert" className={inventoryAlert}>
            {inventoryError(query.error, "Stock history could not be loaded.")}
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
        query.data.movements.length ? (
          <div
            role="region"
            aria-label="Stock movements"
            tabIndex={0}
            className="overflow-x-auto rounded-sm border border-brand-sand focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600"
          >
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-ink-100 text-ink-700">
                <tr>
                  <th scope="col" className="px-3 py-2">
                    Date
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Reason / note
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Recorded by
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Previous
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Change
                  </th>
                  <th
                    scope="col"
                    className="bg-green-50 px-3 py-2 text-right text-green-900"
                  >
                    Final
                  </th>
                </tr>
              </thead>
              <tbody>
                {query.data.movements.map((movement) => (
                  <tr
                    key={movement.id}
                    className="border-t border-ink-100 align-top tabular-nums"
                  >
                    <td className="px-3 py-2">
                      <time dateTime={movement.createdAt}>
                        {historyDate.format(new Date(movement.createdAt))}
                      </time>
                    </td>
                    <td className="max-w-56 px-3 py-2">
                      <span className="font-semibold">
                        {reasonLabels[movement.reason]}
                      </span>
                      {movement.note ? (
                        <p className="mt-1 whitespace-pre-wrap break-words text-ink-600">
                          {movement.note}
                        </p>
                      ) : null}
                    </td>
                    <td className="max-w-40 break-words px-3 py-2">
                      {movement.actorName || movement.actorId || movement.actorType}
                    </td>
                    <td className="px-3 py-2 text-right">{movement.previousOnHand}</td>
                    <td className="px-3 py-2 text-right">
                      {formatDelta(movement.delta)}
                    </td>
                    <td className="bg-green-50 px-3 py-2 text-right font-semibold text-green-900">
                      {movement.finalOnHand}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-ink-700">
            No stock movements have been recorded for this variant.
          </p>
        )
      ) : null}
      {cursor || nextCursor ? (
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
      ) : null}
    </InventoryDialog>
  );
}
