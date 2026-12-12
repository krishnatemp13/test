import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { api } from "../../lib/api";

interface AuditHistory {
  items: {
    id: string;
    action: string;
    actorType: string;
    actorId: string | null;
    actorName: string | null;
    entityType: string | null;
    entityId: string | null;
    createdAt: string;
  }[];
  nextCursor: string | null;
}
const displayTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
const fieldClass = "min-h-11 min-w-0 rounded border border-brand-sand bg-white px-3";

export function AuditPage() {
  const [params, setParams] = useSearchParams();
  const query = useQuery({
    queryKey: ["audit", params.toString()],
    queryFn: ({ signal }) =>
      api<AuditHistory>(`/admin/audit?${params.toString()}`, { signal }),
  });
  return (
    <section aria-labelledby="audit-title" className="space-y-6">
      <header>
        <h1
          id="audit-title"
          className="font-display text-[28px] font-semibold text-ink-800"
        >
          Audit history
        </h1>
        <p className="mt-1 text-sm text-ink-700">
          Review who changed a record and when. All times are shown in India Standard
          Time.
        </p>
      </header>
      <form
        key={JSON.stringify([
          params.get("actorId"),
          params.get("entityId"),
          params.get("from"),
          params.get("to"),
        ])}
        className="grid items-end gap-3 rounded-md border border-brand-sand bg-white p-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          const next = new URLSearchParams();
          for (const [key, value] of new FormData(event.currentTarget))
            if (typeof value === "string" && value.trim()) next.set(key, value.trim());
          setParams(next);
        }}
      >
        <label className="grid gap-1 text-sm">
          Administrator ID
          <input
            name="actorId"
            defaultValue={params.get("actorId") ?? ""}
            maxLength={128}
            pattern="[A-Za-z0-9_\\-]+"
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Record ID
          <input
            name="entityId"
            defaultValue={params.get("entityId") ?? ""}
            maxLength={128}
            pattern="[A-Za-z0-9_\\-]+"
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-sm">
          From date (UTC)
          <input
            name="from"
            type="date"
            defaultValue={params.get("from") ?? ""}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-sm">
          To date (UTC)
          <input
            name="to"
            type="date"
            defaultValue={params.get("to") ?? ""}
            className={fieldClass}
          />
        </label>
        <button
          type="submit"
          className="min-h-11 rounded-md bg-green-600 px-4 font-semibold text-white"
        >
          Filter
        </button>
        <button
          type="button"
          onClick={() => setParams({})}
          className="min-h-11 rounded-md border border-green-600 px-4 font-semibold text-green-700"
        >
          Clear
        </button>
      </form>
      {query.isPending ? <p role="status">Loading audit history…</p> : null}
      {query.isError ? (
        <p role="alert" className="rounded border border-brand-sand bg-white p-4">
          Could not load audit history. {query.error.message}
        </p>
      ) : null}
      {query.data &&
        (query.data.items.length ? (
          <div
            className="overflow-x-auto rounded-md border border-brand-sand bg-white"
            role="region"
            aria-label="Audit entries"
            tabIndex={0}
          >
            <table className="w-full text-left text-sm">
              <thead className="bg-ink-100 text-ink-700">
                <tr>
                  {["Time", "Actor", "Action", "Record"].map((label) => (
                    <th scope="col" key={label} className="px-4 py-3">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((entry) => (
                  <tr key={entry.id} className="border-t border-brand-sand">
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      <time dateTime={entry.createdAt}>
                        {displayTime.format(new Date(entry.createdAt))}
                      </time>
                    </td>
                    <td className="px-4 py-3">
                      {entry.actorName ?? entry.actorType}
                      {entry.actorId && (
                        <span className="block break-all text-xs text-ink-700">
                          {entry.actorId}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">{entry.action.replace(/[._]/g, " ")}</td>
                    <td className="px-4 py-3">
                      {entry.entityType ?? "—"}
                      {entry.entityId && (
                        <span className="block break-all text-xs text-ink-700">
                          {entry.entityId}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No audit entries match these filters.</p>
        ))}
      <nav aria-label="Audit page navigation" className="flex flex-wrap gap-2">
        {params.has("cursor") && (
          <button
            className="min-h-11 rounded-md border border-green-600 px-4"
            onClick={() => {
              const next = new URLSearchParams(params);
              next.delete("cursor");
              setParams(next);
            }}
          >
            Most recent
          </button>
        )}
        {query.data?.nextCursor && (
          <button
            className="min-h-11 rounded-md border border-green-600 px-4"
            onClick={() => {
              const next = new URLSearchParams(params);
              next.set("cursor", query.data?.nextCursor ?? "");
              setParams(next);
            }}
          >
            Older entries
          </button>
        )}
      </nav>
    </section>
  );
}
