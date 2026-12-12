import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_URL } from "../../env";
import { listMedia, mediaListKey, uploadMedia, type Media } from "./catalogueApi";
import {
  Action,
  Banner,
  QueryFailure,
  TextField,
  formGrid,
  hint,
  useAction,
} from "./controls";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 5 * 1024 * 1024;

export function mediaUrl(url: string) {
  try {
    const resolved = new URL(url, API_URL);
    return resolved.protocol === "https:" || resolved.protocol === "http:"
      ? resolved.href
      : undefined;
  } catch {
    return undefined;
  }
}

export function MediaUpload({
  onUploaded,
  onEditingChange,
  onBusyChange,
}: {
  onUploaded: (item: Media) => void;
  onEditingChange: (editing: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const client = useQueryClient();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [validation, setValidation] = useState("");
  const action = useAction();
  useEffect(() => {
    onBusyChange(!!action.pending);
    return () => onBusyChange(false);
  }, [action.pending, onBusyChange]);

  function clear() {
    setFile(null);
    setAlt("");
    setValidation("");
    if (input.current) input.current.value = "";
    onEditingChange(false);
  }

  function select(next: File | null) {
    setValidation("");
    if (
      next &&
      (!imageTypes.includes(next.type) || next.size === 0 || next.size > maxBytes)
    ) {
      setValidation(
        !imageTypes.includes(next.type)
          ? "Choose a JPEG, PNG or WebP image."
          : "Choose a non-empty image no larger than 5 MB.",
      );
      if (input.current) input.current.value = "";
      next = null;
    }
    setFile(next);
    onEditingChange(Boolean(next || alt));
  }

  return (
    <div className="space-y-3">
      <div className={formGrid}>
        <div className="min-w-0">
          <label htmlFor={id} className="block text-sm font-medium text-ink-700">
            Image file
          </label>
          <input
            id={id}
            ref={input}
            type="file"
            accept={imageTypes.join(",")}
            onChange={(event) => select(event.currentTarget.files?.[0] ?? null)}
            disabled={!!action.pending}
            aria-describedby={`${id}-hint${validation ? ` ${id}-error` : ""}`}
            aria-invalid={!!validation}
            className="mt-2 block min-h-11 w-full rounded-sm border border-brand-sand bg-white p-1 text-[13px] text-ink-800 file:mr-2 file:rounded-sm file:border-0 file:bg-green-50 file:px-2 file:py-1 file:font-semibold file:text-green-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 md:min-h-9"
          />
          <span id={`${id}-hint`} className={`mt-1 block ${hint}`}>
            JPEG, PNG or WebP; up to 5 MB.
          </span>
        </div>
        <TextField
          label="Image alt text (required to upload)"
          maxLength={250}
          value={alt}
          onChange={(event) => {
            setAlt(event.target.value);
            onEditingChange(Boolean(file || event.target.value));
          }}
          disabled={!!action.pending}
        />
      </div>
      {validation && (
        <div id={`${id}-error`}>
          <Banner>{validation}</Banner>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Action
          disabled={!file || !alt.trim() || !!action.pending}
          onClick={() => {
            if (!file || !alt.trim()) return;
            void action.run("Uploading image…", async () => {
              const item = await uploadMedia(file, alt);
              void client.invalidateQueries({ queryKey: mediaListKey });
              onUploaded(item);
              clear();
            });
          }}
        >
          {action.pending ?? "Upload image"}
        </Action>
        {(file || alt) && (
          <Action tone="text" disabled={!!action.pending} onClick={clear}>
            Clear selection
          </Action>
        )}
      </div>
      {action.pending && (
        <p className={hint} role="status">
          Uploading image…
        </p>
      )}
      {action.feedback?.error && <Banner>{action.feedback.text}</Banner>}
    </div>
  );
}

export function MediaLibraryPicker({
  label,
  onPick,
  exclude = [],
}: {
  label: string;
  onPick: (item: Media) => void;
  exclude?: string[];
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [q, setQ] = useState("");
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const cursor = cursors.at(-1) ?? null;
  const page = useQuery({
    queryKey: [...mediaListKey, q, cursor],
    queryFn: ({ signal }) => listMedia(q, cursor, signal),
    enabled: open,
  });
  const items = page.data?.items.filter((item) => !exclude.includes(item.id));
  return (
    <div className="space-y-3">
      <Action
        id={`${id}-toggle`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={id}
      >
        {open ? "Close media library" : label}
      </Action>
      <div
        id={id}
        hidden={!open}
        className="space-y-3 rounded-sm border border-brand-sand bg-ink-50 p-3"
      >
        {open && (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField
                  label="Search images by alt text"
                  type="search"
                  maxLength={120}
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    setQ(term.trim());
                    setCursors([null]);
                  }}
                />
              </div>
              <Action
                onClick={() => {
                  setQ(term.trim());
                  setCursors([null]);
                }}
              >
                Find images
              </Action>
            </div>
            {page.isPending && (
              <p role="status" className={hint}>
                Loading media library…
              </p>
            )}
            {page.isError && (
              <QueryFailure error={page.error} retry={() => void page.refetch()} />
            )}
            {items &&
              (items.length ? (
                <ul
                  className="grid gap-2 sm:grid-cols-2"
                  aria-label="Media library results"
                >
                  {items.map((item) => (
                    <li key={item.id} className="min-w-0">
                      <Action
                        className="flex w-full items-center gap-2 bg-white p-2 text-left"
                        onClick={() => {
                          onPick(item);
                          setOpen(false);
                          document.getElementById(`${id}-toggle`)?.focus();
                        }}
                      >
                        <img
                          src={mediaUrl(item.url)}
                          alt=""
                          loading="lazy"
                          className="h-10 w-10 shrink-0 rounded-sm bg-ink-100 object-contain"
                        />
                        <span className="min-w-0 break-words">{item.alt || "Image"}</span>
                      </Action>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={hint}>No selectable images on this page.</p>
              ))}
            {(cursors.length > 1 || page.data?.nextCursor) && (
              <div className="flex flex-wrap gap-2" aria-label="Media library pagination">
                <Action
                  disabled={cursors.length <= 1}
                  onClick={() => setCursors((previous) => previous.slice(0, -1))}
                >
                  Previous images
                </Action>
                <Action
                  disabled={!page.data?.nextCursor}
                  onClick={() => {
                    const next = page.data?.nextCursor;
                    if (next) setCursors((previous) => [...previous, next]);
                  }}
                >
                  More images
                </Action>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to)
    return items;
  const result = [...items];
  result.splice(to, 0, result.splice(from, 1)[0]!);
  return result;
}

export function ImageOrder({
  ids,
  media,
  onChange,
}: {
  ids: string[];
  media: Record<string, Media>;
  onChange: (ids: string[]) => void;
}) {
  const source = useRef<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  function reorder(from: string, to: number) {
    const next = moveItem(ids, ids.indexOf(from), to);
    if (next !== ids) {
      onChange(next);
      setAnnouncement(
        `${media[from]?.alt || "Image"} moved to position ${to + 1} of ${ids.length}.`,
      );
    }
  }

  function drop(event: DragEvent<HTMLLIElement>, to: number) {
    if (!source.current) return;
    event.preventDefault();
    reorder(source.current, to);
    source.current = null;
    setDropTarget(null);
  }

  return (
    <>
      {ids.length === 0 ? (
        <p className={hint}>No images attached.</p>
      ) : (
        <ol className="grid gap-2" aria-label="Product image order">
          {ids.map((id, index) => {
            const item = media[id];
            const name = item?.alt || `Image ${index + 1}`;
            return (
              <li
                key={id}
                className={`flex min-w-0 flex-wrap items-center gap-2 rounded-sm border px-2 py-2 sm:gap-3 ${dropTarget === id ? "border-green-600 bg-green-50" : "border-brand-sand bg-ink-50"}`}
                onDragOver={(event) => {
                  if (source.current && source.current !== id) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDropTarget(id);
                  }
                }}
                onDrop={(event) => drop(event, index)}
              >
                <span
                  aria-hidden="true"
                  title="Drag to reorder"
                  draggable
                  className="cursor-grab select-none p-1 text-ink-600 active:cursor-grabbing"
                  onDragStart={(event) => {
                    if (event.currentTarget.closest("fieldset:disabled")) {
                      event.preventDefault();
                      return;
                    }
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", id);
                    source.current = id;
                  }}
                  onDragEnd={() => {
                    source.current = null;
                    setDropTarget(null);
                  }}
                >
                  <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
                    <circle cx="5" cy="3" r="1.2" />
                    <circle cx="11" cy="3" r="1.2" />
                    <circle cx="5" cy="8" r="1.2" />
                    <circle cx="11" cy="8" r="1.2" />
                    <circle cx="5" cy="13" r="1.2" />
                    <circle cx="11" cy="13" r="1.2" />
                  </svg>
                </span>
                {item?.url ? (
                  <img
                    src={mediaUrl(item.url)}
                    alt=""
                    loading="lazy"
                    className="h-12 w-12 shrink-0 rounded-sm bg-white object-contain"
                  />
                ) : (
                  <span className="h-12 w-12 shrink-0 rounded-sm bg-ink-100" />
                )}
                <div className="min-w-[8rem] flex-1 break-words">
                  <p className="text-sm font-semibold text-ink-800">{name}</p>
                  <p className={hint}>
                    {index === 0 ? "Cover image" : `Position ${index + 1}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Action
                    tone="text"
                    aria-label={`Move ${name} earlier`}
                    disabled={index === 0}
                    onClick={() => reorder(id, index - 1)}
                  >
                    Earlier
                  </Action>
                  <Action
                    tone="text"
                    aria-label={`Move ${name} later`}
                    disabled={index === ids.length - 1}
                    onClick={() => reorder(id, index + 1)}
                  >
                    Later
                  </Action>
                  <Action
                    tone="text"
                    aria-label={`Remove ${name}`}
                    onClick={() => {
                      onChange(ids.filter((itemId) => itemId !== id));
                      setAnnouncement(`${name} removed from the product.`);
                    }}
                  >
                    Remove
                  </Action>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <p className="sr-only" role="status">
        {announcement}
      </p>
    </>
  );
}
