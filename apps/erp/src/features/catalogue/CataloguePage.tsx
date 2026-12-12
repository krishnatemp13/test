import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  listCatalogue,
  listKey,
  useMasterLookup,
  type CatalogueKind,
  type Status,
} from "./catalogueApi";
import { MasterEditor } from "./MasterEditor";
import { mediaUrl } from "./MediaEditor";
import { ProductEditor } from "./ProductEditor";
import {
  Action,
  Badge,
  Banner,
  QueryFailure,
  SelectField,
  StatusOptions,
  TextField,
  cell,
  discardMessage,
  hint,
  tableClass,
  tableHead,
  tableRow,
  useUnsavedWarning,
} from "./controls";

const sections = {
  products: {
    title: "Products",
    singular: "product",
    create: "New product",
    columns: ["Product", "Primary category", "Variants", "Status"],
  },
  categories: {
    title: "Categories",
    singular: "category",
    create: "New category",
    columns: ["Category", "Parent category", "Order", "Status", "Related records"],
  },
  parents: {
    title: "Parent categories",
    singular: "parent category",
    create: "New parent category",
    columns: ["Parent category", "Navigation menu", "Order", "Status", "Related records"],
  },
  attributes: {
    title: "Attribute masters",
    singular: "attribute",
    create: "New attribute",
    columns: ["Attribute", "Type", "Choices"],
  },
} as const;
const kinds = Object.keys(sections) as CatalogueKind[];
const pageSize = 20;

interface Filters {
  q: string;
  status: Status | "";
  parentId: string;
  categoryId: string;
  page: number;
}
const base: Filters = { q: "", status: "", parentId: "", categoryId: "", page: 1 };

export function CataloguePage() {
  const [kind, setKind] = useState<CatalogueKind>("products");
  const [editor, setEditor] = useState<{ id: string | null } | null>(null);
  const [filters, setFilters] = useState<Partial<Record<CatalogueKind, Filters>>>({});
  const [guard, setGuard] = useState<"idle" | "dirty" | "pending">("idle");
  const onGuard = useCallback(
    (blocked: boolean, pending?: boolean) =>
      setGuard(pending ? "pending" : blocked ? "dirty" : "idle"),
    [],
  );
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const sectionId = useId();
  const current = filters[kind] ?? base;
  useUnsavedWarning(guard !== "idle", guard === "pending");

  useEffect(() => {
    heading.current?.focus();
  }, [kind, editor]);

  function showList(next: CatalogueKind, find?: Partial<Filters>) {
    if (next === kind && !editor && !find) return;
    if (guard === "pending" || (guard === "dirty" && !window.confirm(discardMessage)))
      return;
    setKind(next);
    setEditor(null);
    setNotice("");
    if (find) setFilters((previous) => ({ ...previous, [next]: { ...base, ...find } }));
  }

  function startEditor(id: string | null) {
    setNotice("");
    setEditor({ id });
  }

  function onSaved(id: string, text: string) {
    setNotice(text);
    setEditor({ id });
  }

  const section = sections[kind];
  const title = editor
    ? editor.id === null
      ? section.create
      : `Edit ${section.singular}`
    : section.title;
  const editorProps = editor && {
    id: editor.id,
    initialParentId: current.parentId,
    onSaved,
    onGuard,
  };

  return (
    <section aria-label="Catalogue" className="min-w-0 space-y-5 text-sm">
      <header>
        <h1 className="font-display text-[28px] font-semibold leading-tight text-ink-800">
          Catalogue
        </h1>
        <div aria-hidden="true" className="mt-2 h-0.5 w-12 bg-brand-gold" />
      </header>
      <nav
        aria-label="Catalogue sections"
        className="flex flex-wrap gap-x-1 gap-y-1 border-b border-brand-sand"
      >
        {kinds.map((key) => (
          <button
            key={key}
            type="button"
            aria-current={kind === key ? "page" : undefined}
            disabled={guard === "pending"}
            onClick={() => showList(key)}
            className={`min-h-11 rounded-t-sm border-b-2 px-3 text-left font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600 ${kind === key ? "border-green-600 bg-green-50 text-green-800" : "border-transparent text-ink-700 hover:bg-ink-100"}`}
          >
            {sections[key].title}
          </button>
        ))}
      </nav>
      <section aria-labelledby={sectionId} className="min-w-0 space-y-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2
            ref={heading}
            id={sectionId}
            tabIndex={-1}
            className="text-lg font-semibold text-ink-800 focus:outline-none"
          >
            {title}
          </h2>
          {editor ? (
            <Action disabled={guard === "pending"} onClick={() => showList(kind)}>
              Back to {section.title.toLowerCase()}
            </Action>
          ) : (
            <Action tone="primary" onClick={() => startEditor(null)}>
              {section.create}
            </Action>
          )}
        </div>
        {notice && <Banner tone="success">{notice}</Banner>}
        {editorProps && editor ? (
          kind === "products" ? (
            <ProductEditor key={editor.id ?? "new"} {...editorProps} />
          ) : (
            <MasterEditor
              key={`${kind}:${editor.id ?? "new"}`}
              kind={kind}
              {...editorProps}
            />
          )
        ) : (
          <CatalogueList
            key={kind}
            kind={kind}
            filters={current}
            onFilter={(patch) =>
              setFilters((previous) => ({
                ...previous,
                [kind]: { ...(previous[kind] ?? base), ...patch },
              }))
            }
            onEdit={startEditor}
            onRelated={(id) =>
              kind === "parents"
                ? showList("categories", { parentId: id })
                : showList("products", { categoryId: id })
            }
          />
        )}
      </section>
    </section>
  );
}

function CatalogueList({
  kind,
  filters,
  onFilter,
  onEdit,
  onRelated,
}: {
  kind: CatalogueKind;
  filters: Filters;
  onFilter: (filters: Partial<Filters>) => void;
  onEdit: (id: string) => void;
  onRelated: (id: string) => void;
}) {
  const section = sections[kind];
  const [search, setSearch] = useState(filters.q);
  const category = useMasterLookup("categories", kind === "products");
  const parent = useMasterLookup("parents", kind === "categories");
  const { q, status, parentId, categoryId, page } = filters;
  const params = {
    q,
    status,
    page,
    pageSize,
    parentId: kind === "categories" ? parentId : undefined,
    categoryId: kind === "products" ? categoryId : undefined,
  };
  const result = useQuery({
    queryKey: [...listKey(kind), params],
    queryFn: ({ signal }) => listCatalogue(kind, params, signal),
  });
  const data = result.data;
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const hasFilters = Boolean(search || q || status || categoryId || parentId);

  return (
    <div className="min-w-0 overflow-hidden rounded-sm border border-brand-sand bg-white">
      <form
        className="border-b border-brand-sand p-4"
        role="search"
        aria-label={`Search ${section.title.toLowerCase()}`}
        onSubmit={(event) => {
          event.preventDefault();
          onFilter({ q: search.trim(), page: 1 });
        }}
      >
        <div className="grid items-end gap-3 sm:grid-cols-2 xl:flex xl:flex-wrap">
          <div className="flex min-w-0 items-end gap-2 xl:min-w-[18rem] xl:flex-1">
            <div className="min-w-0 flex-1">
              <TextField
                label="Search"
                type="search"
                value={search}
                placeholder={kind === "products" ? "Name, slug or SKU" : undefined}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <Action type="submit">Search</Action>
          </div>
          {kind !== "attributes" && (
            <SelectField
              label="Status"
              value={status}
              onChange={(event) =>
                onFilter({ status: event.target.value as Status | "", page: 1 })
              }
            >
              <StatusOptions includeAll />
            </SelectField>
          )}
          {kind === "products" && (
            <SelectField
              label="Category"
              value={categoryId}
              disabled={!category.data && !categoryId}
              onChange={(event) => onFilter({ categoryId: event.target.value, page: 1 })}
            >
              <option value="">All categories</option>
              {categoryId && !category.data?.some(({ id }) => id === categoryId) && (
                <option value={categoryId}>Selected category</option>
              )}
              {category.data?.map(({ id, name, parent }) => (
                <option key={id} value={id}>
                  {parent?.name ? `${parent.name} / ` : ""}
                  {name}
                </option>
              ))}
            </SelectField>
          )}
          {kind === "categories" && (
            <SelectField
              label="Parent category"
              value={parentId}
              disabled={!parent.data && !parentId}
              onChange={(event) => onFilter({ parentId: event.target.value, page: 1 })}
            >
              <option value="">All parent categories</option>
              {parentId && !parent.data?.some(({ id }) => id === parentId) && (
                <option value={parentId}>Selected parent category</option>
              )}
              {parent.data?.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
          )}
          {hasFilters && (
            <Action
              tone="text"
              onClick={() => {
                setSearch("");
                onFilter(base);
              }}
            >
              Clear filters
            </Action>
          )}
        </div>
        {kind === "products" && category.isError && (
          <div className="mt-3">
            <QueryFailure error={category.error} retry={() => void category.refetch()} />
          </div>
        )}
        {kind === "categories" && parent.isError && (
          <div className="mt-3">
            <QueryFailure error={parent.error} retry={() => void parent.refetch()} />
          </div>
        )}
      </form>
      {result.isPending ? (
        <p className={`p-4 ${hint}`} role="status">
          Loading {section.title.toLowerCase()}…
        </p>
      ) : result.isError ? (
        <div className="p-4">
          <QueryFailure error={result.error} retry={() => void result.refetch()} />
        </div>
      ) : (
        data && (
          <>
            {!data.items.length ? (
              <p className="p-4 text-ink-700">
                {hasFilters
                  ? "No records match these filters."
                  : page > 1
                    ? "No records on this page."
                    : `No ${section.title.toLowerCase()} yet. Select “${section.create}” to add one.`}
              </p>
            ) : (
              <div
                className="overflow-x-auto focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-green-600"
                tabIndex={0}
                role="region"
                aria-label={`${section.title} table`}
              >
                <table className={tableClass}>
                  <thead className={tableHead}>
                    <tr>
                      {section.columns.map((column) => (
                        <th
                          key={column}
                          scope="col"
                          className={`${cell} ${column === "Order" || column === "Variants" || column === "Choices" ? "text-right" : ""}`}
                        >
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item) => (
                      <tr key={item.id} className={tableRow}>
                        <th scope="row" className={cell}>
                          <div className="flex items-center gap-2">
                            {"variantCount" in item && (
                              <div
                                aria-hidden="true"
                                className="h-10 w-10 shrink-0 overflow-hidden rounded-sm border border-brand-sand bg-brand-cream"
                              >
                                {item.thumbnailUrl && (
                                  <img
                                    alt=""
                                    src={mediaUrl(item.thumbnailUrl)}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                  />
                                )}
                              </div>
                            )}
                            <div className="min-w-[7rem]">
                              <Action
                                tone="text"
                                className="break-words px-1 text-left"
                                onClick={() => onEdit(item.id)}
                              >
                                {"key" in item ? item.label : item.name}
                              </Action>
                              <span className="block break-all px-1 text-xs font-normal text-ink-600">
                                {"key" in item ? item.key : item.slug}
                              </span>
                            </div>
                          </div>
                        </th>
                        {"key" in item ? (
                          <>
                            <td className={cell}>
                              {item.type === "TEXT" ? "Text" : "Select"}
                            </td>
                            <td className={`${cell} text-right tabular-nums`}>
                              {item.type === "SELECT" ? (item.values?.length ?? 0) : "—"}
                            </td>
                          </>
                        ) : "variantCount" in item ? (
                          <>
                            <td className={cell}>{item.primaryCategoryLabel || "—"}</td>
                            <td className={`${cell} text-right tabular-nums`}>
                              {item.variantCount}
                            </td>
                            <td className={cell}>
                              <Badge status={item.status} />
                            </td>
                          </>
                        ) : (
                          <>
                            <td className={cell}>
                              {"parent" in item
                                ? (item.parent?.name ?? "—")
                                : item.showInMenu
                                  ? "Shown"
                                  : "Hidden"}
                            </td>
                            <td className={`${cell} text-right tabular-nums`}>
                              {item.sortOrder}
                            </td>
                            <td className={cell}>
                              <Badge status={item.status} />
                            </td>
                            <td className={cell}>
                              <Action
                                tone="text"
                                className="whitespace-nowrap"
                                onClick={() => onRelated(item.id)}
                              >
                                {kind === "parents" ? "View categories" : "View products"}
                              </Action>
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <nav
              aria-label={`${section.title} pagination`}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-sand px-4 py-2"
            >
              <p className={`${hint} tabular-nums`} role="status">
                {data.total} {data.total === 1 ? "record" : "records"}. Page {data.page}{" "}
                of {lastPage}.
              </p>
              <div className="flex gap-2">
                <Action disabled={page <= 1} onClick={() => onFilter({ page: page - 1 })}>
                  Previous
                </Action>
                <Action
                  disabled={page >= lastPage}
                  onClick={() => onFilter({ page: page + 1 })}
                >
                  Next
                </Action>
              </div>
            </nav>
          </>
        )
      )}
    </div>
  );
}
