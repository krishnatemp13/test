import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SearchFailure, SearchReindex } from "@shopbns/types";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import { searchApi, searchKeys, secondaryButton } from "./search-api";
import { SynonymEditor } from "./SynonymEditor";

const timeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
const number = new Intl.NumberFormat("en-IN");
const price = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const phases: Record<SearchReindex["phase"], string> = {
  IDLE: "Not run yet",
  QUEUED: "Queued",
  INDEXING: "Updating published products",
  SCANNING_INDEX: "Checking for stale products",
  RECONCILING: "Removing stale products",
  COMPLETE: "Complete",
};
const failures: Record<SearchFailure["code"], string> = {
  INDEX_UNAVAILABLE: "Could not reach the search engine.",
  INDEX_REJECTED: "The search engine rejected the request.",
  INDEX_TASK_FAILED: "The search engine did not complete the indexing task.",
  INDEX_TASK_TIMEOUT: "The search engine took too long to finish the indexing task.",
  INDEX_RESPONSE_INVALID: "The search engine returned an unexpected response.",
  SEARCH_INTERNAL_ERROR: "The update could not be indexed.",
};

function Timestamp({ value }: { value: string }) {
  return <time dateTime={value}>{timeFormat.format(new Date(value))}</time>;
}

function QueryLab({ unavailable }: { unavailable: boolean }) {
  const [query, setQuery] = useState("");
  const running = useRef(false);
  const test = useMutation({
    mutationFn: searchApi.testQuery,
    onSettled: () => {
      running.current = false;
    },
  });

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable || running.current || !query.trim()) return;
    running.current = true;
    test.mutate(query.trim());
  }

  return (
    <section
      aria-labelledby="search-test-heading"
      className="min-w-0 overflow-hidden rounded-lg border border-green-800 bg-white"
    >
      <div className="bg-green-800 p-5 text-white sm:p-6">
        <h2 id="search-test-heading" className="font-display text-3xl font-semibold">
          Test a query
        </h2>
        <p id="search-test-help" className="mt-2 text-sm leading-relaxed text-green-100">
          Try a product name, SKU, category or option such as a size or colour.
        </p>
        <form className="mt-5" onSubmit={run}>
          <label htmlFor="search-test-input" className="block text-sm font-semibold">
            Search term
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              id="search-test-input"
              type="search"
              maxLength={128}
              value={query}
              aria-describedby="search-test-help"
              onChange={(event) => setQuery(event.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-sm border border-white bg-white px-3 text-ink-900 placeholder:text-ink-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold"
              placeholder="e.g. laddoo"
              required
            />
            <button
              className="min-h-11 rounded-md bg-brand-gold px-4 text-sm font-semibold text-ink-900 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold disabled:cursor-not-allowed disabled:opacity-70"
              type="submit"
              disabled={unavailable || test.isPending || !query.trim()}
            >
              {test.isPending ? "Running…" : "Run query"}
            </button>
          </div>
        </form>
      </div>
      <div className="p-5 sm:p-6" aria-busy={test.isPending}>
        {test.isError ? (
          <p role="alert" className="text-sm text-red-700">
            {test.error.message}
          </p>
        ) : (
          <p role="status" className="break-words text-sm text-ink-600">
            {test.isPending
              ? "Looking up products…"
              : test.data
                ? `${test.data.hits.length} shown for “${test.data.query}”. Search engine time: ${test.data.processingTimeMs} ms.`
                : unavailable
                  ? "Configure search to run a query."
                  : "Run a query to see how the index ranks matches."}
          </p>
        )}
        {test.data?.hits.length === 0 && (
          <p className="mt-2 text-sm text-ink-600">
            No matches. Try another spelling or check that the product is published.
          </p>
        )}
        {test.data && test.data.hits.length > 0 && (
          <ol
            className="mt-4 divide-y divide-brand-sand border-y border-brand-sand"
            aria-label="Ranked search matches"
          >
            {test.data.hits.map((hit, i) => (
              <li
                key={hit.id}
                className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 py-4 text-sm"
              >
                <span
                  className="font-semibold tabular-nums text-green-700"
                  aria-hidden="true"
                >
                  {i + 1}.
                </span>
                <div className="min-w-0 break-words">
                  <h3 className="font-semibold text-ink-900">{hit.name}</h3>
                  {hit.shortDescription && (
                    <p className="mt-1 text-ink-600">{hit.shortDescription}</p>
                  )}
                  {(hit.parentCategoryNames.length > 0 ||
                    hit.categoryNames.length > 0) && (
                    <p className="mt-1 text-ink-600">
                      {[...hit.parentCategoryNames, ...hit.categoryNames].join(" / ")}
                    </p>
                  )}
                  <p className="mt-2 break-all text-ink-700">
                    SKU: {hit.skus.join(", ")}
                  </p>
                  {hit.variantValues.length > 0 && (
                    <p className="mt-1 text-ink-700">
                      Options: {hit.variantValues.join(", ")}
                    </p>
                  )}
                  <p className="mt-1 font-medium text-ink-800">
                    From {price.format(hit.retailPriceFromPaise / 100)}.{" "}
                    {hit.inStock ? "In stock" : "Out of stock"}.
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

export function SearchPage() {
  const client = useQueryClient();
  const reindexing = useRef(false);
  const [confirm, setConfirm] = useState(false);
  const status = useQuery({
    queryKey: searchKeys.status,
    queryFn: ({ signal }) => searchApi.status(signal),
    refetchInterval: (query) => {
      const value = query.state.data;
      if (!value || value.health === "DISABLED") return false;
      return value.reindex.phase !== "IDLE" && value.reindex.phase !== "COMPLETE"
        ? 2_500
        : 10_000;
    },
  });
  const issues = useQuery({
    queryKey: searchKeys.failures,
    queryFn: ({ signal }) => searchApi.failures(signal),
    refetchInterval:
      status.data?.health && status.data.health !== "DISABLED" ? 7_000 : false,
  });
  const reindex = useMutation({
    mutationFn: searchApi.reindex,
    onSuccess: (requested) => {
      setConfirm(false);
      if (status.data)
        client.setQueryData(searchKeys.status, { ...status.data, reindex: requested });
    },
    onSettled: () => {
      reindexing.current = false;
      void client.invalidateQueries({ queryKey: searchKeys.status });
      void client.invalidateQueries({ queryKey: searchKeys.synonyms });
    },
  });
  const value = status.data;
  const phase = value?.reindex.phase;
  const active = phase !== undefined && phase !== "IDLE" && phase !== "COMPLETE";
  const canReindex = Boolean(
    value && value.health !== "DISABLED" && !active && !reindex.isPending,
  );

  function requestReindex() {
    if (!canReindex || reindexing.current) return;
    reindexing.current = true;
    reindex.mutate();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="font-display text-4xl font-semibold text-ink-800">
          Catalogue search
        </h1>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-600">
          Check how published products appear in search, tune synonyms and keep the index
          up to date.
        </p>
      </header>

      <section
        aria-labelledby="search-index-heading"
        className="rounded-lg border border-brand-sand bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="search-index-heading"
              className="font-display text-3xl font-semibold text-ink-800"
            >
              Index status
            </h2>
            {status.isPending && (
              <p className="mt-2 text-sm" role="status">
                Checking the index…
              </p>
            )}
            {status.isError && (
              <p className="mt-2 text-sm text-red-700" role="alert">
                Could not load index status. Refresh to try again.
              </p>
            )}
            {value && (
              <div className="mt-2 space-y-1 text-sm leading-relaxed text-ink-600">
                <p>
                  <strong
                    className={
                      value.health === "AVAILABLE" ? "text-green-800" : "text-ink-800"
                    }
                  >
                    {value.health === "DISABLED"
                      ? "Search not configured"
                      : value.health === "UNAVAILABLE"
                        ? "Search engine unavailable"
                        : "Search engine available"}
                    .
                  </strong>{" "}
                  {value.documentCount !== null &&
                    `${number.format(value.documentCount)} products indexed.`}
                  {value.index && (
                    <>
                      {" "}
                      Index: <span className="break-all">{value.index}</span>.
                    </>
                  )}
                </p>
                <p>
                  {number.format(value.pendingProducts)} product updates pending;{" "}
                  {number.format(value.failedProducts)} waiting to retry.
                </p>
                {value.lastIndexedAt && (
                  <p>
                    Last update: <Timestamp value={value.lastIndexedAt} />.
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className={secondaryButton}
              type="button"
              disabled={status.isFetching}
              onClick={() => {
                void status.refetch();
                void issues.refetch();
                void client.invalidateQueries({ queryKey: searchKeys.synonyms });
              }}
            >
              Refresh
            </button>
            <Button
              className="text-sm motion-reduce:transition-none"
              type="button"
              disabled={!canReindex}
              aria-expanded={confirm}
              aria-controls="search-reindex-confirm"
              onClick={() => {
                reindex.reset();
                setConfirm(!confirm);
              }}
            >
              Full reindex
            </Button>
          </div>
        </div>
        {value && (
          <div className="mt-4 border-t border-brand-sand pt-3 text-sm leading-relaxed text-ink-700">
            <p>
              <strong className="text-ink-800">Full reindex:</strong>{" "}
              {value.reindex.retryAt ? "Retry scheduled" : phases[value.reindex.phase]}.
            </p>
            {value.reindex.retryAt && (
              <p>
                Next retry: <Timestamp value={value.reindex.retryAt} />.
              </p>
            )}
            {phase !== "IDLE" && phase !== "QUEUED" && (
              <p>
                {number.format(value.reindex.indexed)} updated;{" "}
                {number.format(value.reindex.removed)} removed.
                {value.reindex.completedAt && (
                  <>
                    {" "}
                    Finished <Timestamp value={value.reindex.completedAt} />.
                  </>
                )}
              </p>
            )}
          </div>
        )}
        <div
          id="search-reindex-confirm"
          hidden={!confirm}
          className="mt-4 rounded-sm bg-green-50 p-4"
        >
          <p className="text-sm leading-relaxed text-ink-700">
            Update the index from all published products and remove stale entries. The
            existing index is not cleared first.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              className="text-sm motion-reduce:transition-none"
              disabled={!canReindex}
              onClick={requestReindex}
            >
              {reindex.isPending ? "Queueing…" : "Queue full reindex"}
            </Button>
            <button
              type="button"
              className={secondaryButton}
              disabled={reindex.isPending}
              onClick={() => setConfirm(false)}
            >
              Cancel
            </button>
          </div>
        </div>
        {reindex.isError && (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {reindex.error.message}
          </p>
        )}
        {reindex.isSuccess && (
          <p className="mt-3 text-sm text-green-800" role="status">
            Full reindex requested.
          </p>
        )}
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(18rem,2fr)]">
        <QueryLab unavailable={!value || value.health === "DISABLED"} />
        <SynonymEditor pollSettings={Boolean(value && value.health !== "DISABLED")} />
      </div>

      <section
        aria-labelledby="search-failures-heading"
        className="rounded-lg border border-brand-sand bg-white p-5 sm:p-6"
      >
        <h2
          id="search-failures-heading"
          className="font-display text-3xl font-semibold text-ink-800"
        >
          Indexing failures
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          Failed updates retry automatically. This list shows unresolved issues, including
          up to 50 product updates.
        </p>
        {issues.isPending && (
          <p className="mt-3 text-sm" role="status">
            Loading failures…
          </p>
        )}
        {issues.isError && (
          <p className="mt-3 text-sm text-red-700" role="alert">
            Could not load indexing failures. Refresh to try again.
          </p>
        )}
        {issues.data?.items.length === 0 && (
          <p className="mt-3 text-sm font-medium text-green-800">No indexing failures.</p>
        )}
        {issues.data && issues.data.items.length > 0 && (
          <ul className="mt-4 divide-y divide-brand-sand border-t border-brand-sand">
            {issues.data.items.map((item) => (
              <li
                key={item.scope === "PRODUCT" ? `product-${item.productId}` : item.scope}
                className="py-3 text-sm leading-relaxed"
              >
                <p className="break-all font-semibold text-ink-800">
                  {item.scope === "PRODUCT"
                    ? `Product ${item.productId}`
                    : item.scope === "REINDEX"
                      ? "Full reindex"
                      : "Synonym settings"}
                </p>
                <p className="text-ink-700">{failures[item.code]}</p>
                <p className="text-ink-600">
                  Attempt {item.attempts} failed <Timestamp value={item.failedAt} />. Next
                  retry: <Timestamp value={item.retryAt} />.
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
