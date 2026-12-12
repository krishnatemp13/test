import type { InventoryMovementReason } from "@shopbns/types";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { ApiError } from "../../lib/api";

export const inventorySecondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-sm border border-green-600 px-3 text-sm font-semibold text-green-800 hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:border-ink-300 disabled:text-ink-500 disabled:hover:bg-transparent";
export const inventoryTextButton =
  "inline-flex min-h-11 items-center rounded-sm px-2 text-sm font-semibold text-green-800 hover:bg-green-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600";
export const inventoryInput =
  "min-h-11 w-full rounded-sm border border-brand-sand bg-white px-3 text-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600";
export const inventoryAlert = "rounded-sm bg-red-50 px-4 py-3 text-sm text-red-800";
export const reasonLabels: Record<InventoryMovementReason, string> = {
  RECEIVED: "Stock received",
  DAMAGED: "Damaged stock",
  COUNTED: "Stock count",
  RETURNED: "Stock returned",
  ORDER: "Order",
  CANCEL: "Cancellation",
  OTHER: "Other",
};

export function formatDelta(delta: number) {
  return delta > 0 ? `+${delta}` : String(delta);
}

export function inventoryError(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export function InventoryDialog({
  title,
  subtitle,
  wide,
  busy = false,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  wide?: boolean;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={subtitle ? descriptionId : undefined}
      className={`m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] overflow-auto rounded-md border border-brand-sand bg-white text-ink-800 shadow-lg backdrop:bg-green-900/45 ${wide ? "max-w-4xl" : "max-w-xl"}`}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="flex items-start justify-between gap-3 border-b border-brand-sand px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={titleId} className="font-display text-3xl font-semibold leading-tight">
            {title}
          </h2>
          {subtitle ? (
            <p id={descriptionId} className="mt-1 break-words text-sm text-ink-600">
              {subtitle}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className={`${inventoryTextButton} shrink-0 disabled:opacity-50`}
          onClick={onClose}
          disabled={busy}
        >
          Close
        </button>
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </dialog>
  );
}

export function InventoryPager({
  previous,
  next,
  page,
}: {
  previous?: () => void;
  next?: () => void;
  page: number;
}) {
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-end gap-2 p-3 text-sm text-ink-600"
    >
      <button
        type="button"
        className={inventorySecondaryButton}
        onClick={previous}
        disabled={!previous}
      >
        Previous
      </button>
      <span aria-live="polite" className="px-2 tabular-nums">
        Page {page}
      </span>
      <button
        type="button"
        className={inventorySecondaryButton}
        onClick={next}
        disabled={!next}
      >
        Next
      </button>
    </nav>
  );
}
