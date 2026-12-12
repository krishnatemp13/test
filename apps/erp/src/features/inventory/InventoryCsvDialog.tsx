import { useMutation } from "@tanstack/react-query";
import {
  INVENTORY_CSV_MAX_BYTES,
  INVENTORY_CSV_MAX_ROWS,
  type InventoryCsvApplyBody,
  type InventoryCsvApplyDto,
  type InventoryCsvPreviewDto,
} from "@shopbns/types";
import { useState } from "react";
import { Button } from "../../components/Button";
import { api, ApiError } from "../../lib/api";
import {
  formatDelta,
  InventoryDialog,
  inventoryAlert,
  inventoryError,
  inventorySecondaryButton,
} from "./InventoryDialog";

class CsvFileError extends Error {}

async function readCsv(file: File): Promise<string> {
  if (file.size === 0)
    throw new CsvFileError("The file is empty. Add at least one stock row.");
  if (file.size > INVENTORY_CSV_MAX_BYTES)
    throw new CsvFileError(
      `Choose a file no larger than ${INVENTORY_CSV_MAX_BYTES / 1024} KB.`,
    );
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new CsvFileError("Save the file as UTF-8 CSV and try again.");
  }
}

export function InventoryCsvDialog({
  onClose,
  onApplied,
}: {
  onClose: () => void;
  onApplied: (result: InventoryCsvApplyDto) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{
    csv: string;
    result: InventoryCsvPreviewDto;
  } | null>(null);
  const previewRequest = useMutation({
    mutationFn: async (selected: File) => {
      const csv = await readCsv(selected);
      const result = await api<InventoryCsvPreviewDto>("/admin/inventory/csv/preview", {
        method: "POST",
        body: JSON.stringify({ csv }),
      });
      return { csv, result };
    },
    // The file and preview are needed only while this dialog is open.
    gcTime: 0,
    onSuccess: setPreview,
  });
  const applyRequest = useMutation({
    mutationFn: (request: InventoryCsvApplyBody) =>
      api<InventoryCsvApplyDto>("/admin/inventory/csv/apply", {
        method: "POST",
        body: JSON.stringify(request),
      }),
    gcTime: 0,
    onSuccess: onApplied,
    onError: (error) => {
      if (error instanceof ApiError && error.data.code === "INVENTORY_PREVIEW_STALE")
        setPreview(null);
    },
  });
  const result = preview?.result;
  const error = applyRequest.error ?? previewRequest.error;
  const busy = previewRequest.isPending || applyRequest.isPending;

  return (
    <InventoryDialog
      title="Import stock from CSV"
      subtitle="Preview stock counts before applying them to inventory."
      wide
      busy={busy}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!file || busy) return;
          setPreview(null);
          applyRequest.reset();
          previewRequest.mutate(file);
        }}
      >
        <p className="text-sm text-ink-700">
          Use a UTF-8 CSV with the header <b>sku,onHand</b>. Each row sets the new on-hand
          count for one SKU. Maximum {INVENTORY_CSV_MAX_ROWS} rows and{" "}
          {INVENTORY_CSV_MAX_BYTES / 1024} KB.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-60 text-sm font-semibold text-ink-700">
            Stock counts CSV
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              className="mt-1 block min-h-11 w-full rounded-sm border border-brand-sand p-1 text-sm file:mr-2 file:rounded-sm file:border-0 file:bg-green-50 file:px-2 file:py-1.5 file:font-semibold file:text-green-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPreview(null);
                previewRequest.reset();
                applyRequest.reset();
              }}
            />
          </label>
          <button
            type="submit"
            className={inventorySecondaryButton}
            disabled={!file || busy}
          >
            {previewRequest.isPending ? "Previewing CSV" : "Preview CSV"}
          </button>
        </div>
      </form>

      {error ? (
        <p role="alert" className={`mt-4 ${inventoryAlert}`}>
          {error instanceof CsvFileError
            ? error.message
            : inventoryError(
                error,
                "The CSV request could not be completed. Preview the file again before applying.",
              )}
        </p>
      ) : null}
      {result ? (
        <section
          className="mt-5 space-y-3 border-t border-brand-sand pt-4"
          aria-label="CSV preview"
        >
          <h3 className="text-base font-semibold text-ink-800">Preview stock counts</h3>
          {result.errors.length > 0 ? (
            <div role="alert" className={inventoryAlert}>
              <p className="font-semibold">
                Fix these rows, then preview the corrected file. Nothing has changed.
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {result.errors.map((row) => (
                  <li key={`${row.line}-${row.code}`}>
                    Line {row.line}: {row.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p role="status" className="text-sm text-ink-700">
              {result.changedCount > 0
                ? `${result.changedCount} ${result.changedCount === 1 ? "row will" : "rows will"} change; ${result.rows.length - result.changedCount} unchanged. Nothing has been applied yet.`
                : "These counts already match inventory. There are no changes to apply."}
            </p>
          )}
          {result.rows.length ? (
            <div
              role="region"
              aria-label="CSV change table"
              tabIndex={0}
              className="overflow-x-auto rounded-sm border border-brand-sand focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600"
            >
              <table className="w-full min-w-[25rem] text-left text-sm">
                <thead className="bg-ink-100 text-ink-700">
                  <tr>
                    <th scope="col" className="px-3 py-2">
                      Line
                    </th>
                    <th scope="col" className="px-3 py-2">
                      SKU
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      Previous
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      Held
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
                  {result.rows.map((row) => (
                    <tr key={row.line} className="border-t border-ink-100 tabular-nums">
                      <td className="px-3 py-2">{row.line}</td>
                      <th
                        scope="row"
                        className="max-w-48 break-words px-3 py-2 font-medium"
                      >
                        {row.sku}
                      </th>
                      <td className="px-3 py-2 text-right">{row.previousOnHand}</td>
                      <td className="px-3 py-2 text-right">{row.held}</td>
                      <td className="px-3 py-2 text-right">{formatDelta(row.delta)}</td>
                      <td className="bg-green-50 px-3 py-2 text-right font-semibold text-green-900">
                        {row.finalOnHand}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {preview && result.previewToken ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-600">
                Changes are recorded with the reason “Stock count.”
                {result.expiresAt ? (
                  <>
                    {" "}
                    Preview expires at{" "}
                    <time dateTime={result.expiresAt}>
                      {new Date(result.expiresAt).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </time>
                    .
                  </>
                ) : null}
              </p>
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (result.previewToken)
                    applyRequest.mutate({
                      csv: preview.csv,
                      previewToken: result.previewToken,
                    });
                }}
              >
                {applyRequest.isPending ? "Applying changes" : "Apply CSV changes"}
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}
    </InventoryDialog>
  );
}
