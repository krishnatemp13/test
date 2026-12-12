import { useMutation } from "@tanstack/react-query";
import {
  INVENTORY_MAX_NOTE_LENGTH,
  INVENTORY_MAX_QUANTITY,
  InventoryAdjustBody,
  InventoryManualReasons,
  type InventoryAdjustmentDto,
  type InventoryItemDto,
} from "@shopbns/types";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import { api, ApiError } from "../../lib/api";
import {
  formatDelta,
  InventoryDialog,
  inventoryAlert,
  inventoryError,
  inventoryInput,
  inventorySecondaryButton,
  reasonLabels,
} from "./InventoryDialog";

export function InventoryAdjustmentDialog({
  item,
  onClose,
  onChanged,
  onStale,
}: {
  item: InventoryItemDto;
  onClose: () => void;
  onChanged: (result: InventoryAdjustmentDto) => void;
  onStale: () => void;
}) {
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState<InventoryAdjustBody | null>(null);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const request = useMutation({
    mutationFn: (input: InventoryAdjustBody) =>
      api<InventoryAdjustmentDto>(
        `/admin/inventory/${encodeURIComponent(item.variantId)}/adjustments`,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: onChanged,
  });
  const stale =
    request.error instanceof ApiError && request.error.data.code === "INVENTORY_CHANGED";

  useEffect(() => {
    if (review) reviewTitle.current?.focus();
  }, [review]);

  function showReview(event: FormEvent) {
    event.preventDefault();
    const signed = quantity.trim();
    if (!/^[+-]?\d+$/.test(signed)) {
      setError("Enter a whole-number change, such as +10 or -3.");
      return;
    }
    const delta = Number(signed);
    if (
      !Number.isSafeInteger(delta) ||
      delta === 0 ||
      Math.abs(delta) > INVENTORY_MAX_QUANTITY
    ) {
      setError("Enter a non-zero change within the stock quantity limit.");
      return;
    }
    const result = InventoryAdjustBody.safeParse({
      delta,
      reason,
      note,
      expectedVersion: item.version,
    });
    if (!result.success) {
      setError(
        reason
          ? "Check the optional note and try again."
          : "Choose a reason to continue.",
      );
      return;
    }
    const final = item.onHand + delta;
    if (final < item.held || final > INVENTORY_MAX_QUANTITY) {
      setError(
        `Final on-hand stock must be between ${item.held} held units and ${INVENTORY_MAX_QUANTITY}.`,
      );
      return;
    }
    setError("");
    setReview(result.data);
  }

  return (
    <InventoryDialog
      title="Adjust stock"
      subtitle={`${item.productName} / ${item.sku}`}
      busy={request.isPending}
      onClose={onClose}
    >
      {review ? (
        <div className="space-y-4">
          <h3 ref={reviewTitle} tabIndex={-1} className="text-base font-semibold">
            Review stock change
          </h3>
          <dl className="rounded-sm border border-brand-sand text-sm tabular-nums">
            <div className="flex justify-between gap-3 px-3 py-2">
              <dt>Previous on hand</dt>
              <dd>{item.onHand}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-brand-sand px-3 py-2">
              <dt>Change</dt>
              <dd>{formatDelta(review.delta)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-brand-sand bg-green-50 px-3 py-2 font-semibold text-green-900">
              <dt>Final on hand</dt>
              <dd>{item.onHand + review.delta}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-brand-sand px-3 py-2">
              <dt>Available after adjustment</dt>
              <dd>{item.available + review.delta}</dd>
            </div>
          </dl>
          <p className="text-sm text-ink-700">
            <b>Reason:</b> {reasonLabels[review.reason]}
          </p>
          {review.note ? (
            <p className="whitespace-pre-wrap break-words text-sm text-ink-700">
              <b>Note:</b> {review.note}
            </p>
          ) : null}
          {request.isError ? (
            <p role="alert" className={inventoryAlert}>
              {inventoryError(
                request.error,
                "The adjustment could not be saved. Check stock history before trying again.",
              )}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {stale ? (
              <Button type="button" onClick={onStale}>
                Reload stock list
              </Button>
            ) : (
              <>
                <button
                  type="button"
                  className={inventorySecondaryButton}
                  disabled={request.isPending}
                  onClick={() => {
                    request.reset();
                    setReview(null);
                  }}
                >
                  Back to edit
                </button>
                <Button
                  type="button"
                  disabled={request.isPending}
                  onClick={() => request.mutate(review)}
                >
                  {request.isPending ? "Saving adjustment" : "Confirm adjustment"}
                </Button>
              </>
            )}
          </div>
        </div>
      ) : (
        <form noValidate onSubmit={showReview} className="space-y-4">
          <p className="rounded-sm bg-green-50 px-3 py-2 text-sm text-green-900">
            <b>{item.onHand}</b> on hand, with <b>{item.held}</b> held and{" "}
            <b>{item.available}</b> available.
          </p>
          <label className="block text-sm font-semibold text-ink-700">
            Change to on-hand stock
            <input
              className={`${inventoryInput} mt-1`}
              required
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              placeholder="e.g. +10 or -3"
              maxLength={16}
            />
          </label>
          <label className="block text-sm font-semibold text-ink-700">
            Reason
            <select
              className={`${inventoryInput} mt-1`}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            >
              <option value="">Choose a reason</option>
              {InventoryManualReasons.map((value) => (
                <option key={value} value={value}>
                  {reasonLabels[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ink-700">
            Note (optional)
            <textarea
              className={`${inventoryInput} mt-1 py-2`}
              rows={3}
              maxLength={INVENTORY_MAX_NOTE_LENGTH}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          {error ? (
            <p role="alert" className={inventoryAlert}>
              {error}
            </p>
          ) : null}
          <div className="flex justify-end">
            <Button type="submit">Review adjustment</Button>
          </div>
        </form>
      )}
    </InventoryDialog>
  );
}
