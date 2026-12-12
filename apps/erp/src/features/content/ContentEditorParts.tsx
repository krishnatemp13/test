import { useEffect, useId, useState, type ReactNode } from "react";
import type {
  ContentReferenceKind,
  ContentReferenceOption,
  StoreContentTarget,
  StorePageDto,
} from "@shopbns/types";
import { api, ApiError } from "../../lib/api";
import { EditorInput, EditorSelect, secondaryButton } from "../settings/editor-ui";

export interface ContentEditorContext {
  references: ReadonlyMap<string, ContentReferenceOption>;
  remember: (reference: ContentReferenceOption) => void;
  pages: StorePageDto[];
}

export const referenceKey = (kind: ContentReferenceKind, id: string) => `${kind}:${id}`;
const referenceLabels: Record<ContentReferenceKind, string> = {
  MEDIA: "Images",
  PARENT_CATEGORY: "Parent categories",
  CATEGORY: "Categories",
  PRODUCT: "Products",
};

export function ReferencePicker({
  label,
  kind,
  value = null,
  context,
  select,
  allowClear = false,
}: {
  label: string;
  kind: ContentReferenceKind;
  value?: string | null;
  context: ContentEditorContext;
  select: (id: string | null) => void;
  allowClear?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [request, setRequest] = useState({ q: "" });
  const [items, setItems] = useState<ContentReferenceOption[] | null>(null);
  const [error, setError] = useState("");
  const choice = value ? context.references.get(referenceKey(kind, value)) : undefined;

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    const params = new URLSearchParams({ kind, q: request.q });
    void api<{ items: ContentReferenceOption[] }>(`/admin/content/references?${params}`, {
      signal: abort.signal,
    })
      .then((result) => {
        if (!abort.signal.aborted) setItems(result.items);
      })
      .catch((err: unknown) => {
        if (!abort.signal.aborted)
          setError(
            err instanceof ApiError ? err.message : "Couldn't load matches. Try again.",
          );
      });
    return () => abort.abort();
  }, [kind, open, request]);

  function find() {
    setError("");
    setItems(null);
    setRequest({ q: query.trim() });
  }

  return (
    <div className="min-w-0" role="group" aria-labelledby={`${id}-label`}>
      <p id={`${id}-label`} className="text-sm font-semibold text-ink-700">
        {label}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {value && (
          <span className="break-all text-sm text-ink-700">
            {choice
              ? `${choice.label}${choice.status ? ` (${choice.status.toLowerCase()})` : ""}`
              : `Unavailable (${value})`}
          </span>
        )}
        <button
          type="button"
          className={secondaryButton}
          aria-expanded={open}
          aria-controls={`${id}-search`}
          onClick={() => {
            if (!open) find();
            setOpen(!open);
          }}
        >
          {open ? "Close picker" : value ? "Change selection" : "Choose"}
        </button>
        {value && allowClear && (
          <button type="button" className={secondaryButton} onClick={() => select(null)}>
            Clear
          </button>
        )}
      </div>
      <div
        id={`${id}-search`}
        hidden={!open}
        className="mt-2 space-y-2 rounded-sm border border-brand-sand bg-brand-cream p-2"
      >
        {open && (
          <>
            <div className="flex items-end gap-2">
              <div className="min-w-0 grow">
                <EditorInput
                  label={`Search ${referenceLabels[kind].toLowerCase()}`}
                  value={query}
                  maxLength={100}
                  onChange={(event) => setQuery(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      find();
                    }
                  }}
                />
              </div>
              <button type="button" className={secondaryButton} onClick={find}>
                Find
              </button>
            </div>
            {error ? (
              <p role="alert" className="text-xs text-red-800">
                {error}
              </p>
            ) : items === null ? (
              <p role="status" className="text-xs text-ink-600">
                Searching…
              </p>
            ) : items.length === 0 ? (
              <p role="status" className="text-xs text-ink-600">
                No matches. Try another search.
              </p>
            ) : (
              <ul
                className="max-h-44 divide-y divide-brand-sand overflow-y-auto bg-white"
                aria-label="Search results"
              >
                {items.map((option) => (
                  <li key={option.id}>
                    <button
                      type="button"
                      className="w-full break-words px-2 py-2 text-left text-sm text-green-800 hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600"
                      onClick={() => {
                        context.remember(option);
                        select(option.id);
                        setOpen(false);
                      }}
                    >
                      <span className="font-semibold">{option.label}</span>
                      <span className="ml-2 text-xs text-ink-600">
                        {[option.detail, option.status?.toLowerCase()]
                          .filter(Boolean)
                          .join(" / ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function DestinationEditor({
  target,
  change,
  context,
  required = false,
}: {
  target: StoreContentTarget | null;
  change: (target: StoreContentTarget | null) => void;
  context: ContentEditorContext;
  required?: boolean;
}) {
  const kind = target?.kind ?? "";
  return (
    <div className="space-y-2 rounded-sm border-l-2 border-brand-sand pl-3">
      <EditorSelect
        label="Destination"
        value={kind}
        onChange={(event) => {
          const next = event.currentTarget.value as StoreContentTarget["kind"] | "";
          change(next === "" ? null : { kind: next, value: "" });
        }}
      >
        {!required && <option value="">No destination</option>}
        <option value="URL">URL</option>
        <option value="PARENT_CATEGORY">Parent category</option>
        <option value="CATEGORY">Category</option>
        <option value="PRODUCT">Product</option>
        <option value="PAGE">Information or policy page</option>
      </EditorSelect>
      {target?.kind === "URL" && (
        <EditorInput
          label="Link URL"
          value={target.value}
          onChange={(event) => change({ kind: "URL", value: event.currentTarget.value })}
          maxLength={2048}
          hint="HTTPS address or a store shortcut: /, /search or /video-call."
        />
      )}
      {target?.kind === "PAGE" && (
        <EditorSelect
          label="Page destination"
          value={target.value}
          onChange={(event) => change({ kind: "PAGE", value: event.currentTarget.value })}
        >
          <option value="">Choose a page</option>
          {target.value && !context.pages.some((page) => page.id === target.value) && (
            <option value={target.value} disabled>
              Unavailable page
            </option>
          )}
          {context.pages.map((page) => (
            <option key={page.id} value={page.id}>
              {page.title || "Untitled page"} ({page.status.toLowerCase()})
            </option>
          ))}
        </EditorSelect>
      )}
      {target && target.kind !== "URL" && target.kind !== "PAGE" && (
        <ReferencePicker
          key={target.kind}
          label="Catalogue destination"
          kind={target.kind}
          value={target.value}
          context={context}
          select={(id) => change({ kind: target.kind, value: id ?? "" })}
        />
      )}
    </div>
  );
}

export function removeAt<T>(items: T[], index: number): T[] {
  return items.filter((_item, current) => current !== index);
}

export function replaceAt<T>(items: T[], index: number, item: T): T[] {
  return items.map((current, i) => (i === index ? item : current));
}

export function moveAt<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const other = index + delta;
  if (other < 0 || other >= items.length) return items;
  const moved = [...items];
  [moved[index], moved[other]] = [moved[other]!, moved[index]!];
  return moved;
}

export function OrderActions({
  label,
  index,
  count,
  move,
  remove,
}: {
  label: string;
  index: number;
  count: number;
  move: (delta: -1 | 1) => void;
  remove: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <button
        type="button"
        className={secondaryButton}
        disabled={index === 0}
        aria-label={`Move ${label} up`}
        onClick={() => move(-1)}
      >
        Up
      </button>
      <button
        type="button"
        className={secondaryButton}
        disabled={index === count - 1}
        aria-label={`Move ${label} down`}
        onClick={() => move(1)}
      >
        Down
      </button>
      <button
        type="button"
        className={secondaryButton}
        aria-label={`Remove ${label}`}
        onClick={remove}
      >
        Remove
      </button>
    </div>
  );
}

export function RecordList<T extends { id: string; status: string }>({
  items,
  change,
  limit,
  addLabel,
  empty,
  title,
  create,
  render,
}: {
  items: T[];
  change: (items: T[]) => void;
  limit: number;
  addLabel: string;
  empty: string;
  title: (item: T) => string;
  create: () => T;
  render: (item: T, saveItem: (item: T) => void) => ReactNode;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const uid = useId();
  return (
    <>
      {!items.length && <p className="text-sm text-ink-600">{empty}</p>}
      <ol className="divide-y divide-brand-sand">
        {items.map((item, index) => {
          const active = expanded === item.id;
          const label = title(item);
          const panel = `${uid}-${item.id}`;
          return (
            <li key={item.id} className="py-2">
              <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  className="min-h-9 min-w-0 max-w-full break-words text-left text-sm font-semibold text-green-800 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600"
                  onClick={() => setExpanded(active ? null : item.id)}
                  aria-expanded={active}
                  aria-controls={panel}
                >
                  {label}
                  <span className="ml-2 text-xs font-normal text-ink-600">
                    {item.status.toLowerCase()}
                  </span>
                </button>
                <OrderActions
                  label={label}
                  index={index}
                  count={items.length}
                  move={(delta) => change(moveAt(items, index, delta))}
                  remove={() => {
                    if (
                      window.confirm(`Remove ${label}? This takes effect after saving.`)
                    )
                      change(removeAt(items, index));
                  }}
                />
              </div>
              <div
                id={panel}
                hidden={!active}
                className="my-2 space-y-3 bg-green-50 p-3 sm:p-4"
              >
                {active &&
                  render(item, (changed) => change(replaceAt(items, index, changed)))}
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className={secondaryButton}
        disabled={items.length >= limit}
        onClick={() => {
          const next = create();
          change([...items, next]);
          setExpanded(next.id);
        }}
      >
        {addLabel}
      </button>
      {items.length >= limit && (
        <p className="mt-1 text-xs text-ink-600">
          This list holds up to {limit} entries.
        </p>
      )}
    </>
  );
}

export function PublicationField({
  value,
  change,
}: {
  value: "DRAFT" | "PUBLISHED";
  change: (value: "DRAFT" | "PUBLISHED") => void;
}) {
  return (
    <EditorSelect
      label="Publication"
      value={value}
      onChange={(event) =>
        change(event.currentTarget.value === "PUBLISHED" ? "PUBLISHED" : "DRAFT")
      }
    >
      <option value="DRAFT">Draft</option>
      <option value="PUBLISHED">Published</option>
    </EditorSelect>
  );
}
