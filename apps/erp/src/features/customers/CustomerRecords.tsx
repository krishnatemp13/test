import type {
  CustomerNoteResponse,
  CustomerPage,
  WholesaleHistoryEvent,
} from "@shopbns/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/Button";
import { api } from "../../lib/api";
import {
  DateLabel,
  LoadError,
  Pager,
  inputClass,
  linkClass,
  sectionTitle,
  wholesaleLabels,
} from "./customer-ui";
import {
  applicationLink,
  customerPath,
  customerQueries,
  noteKey,
  post,
  privateQuery,
  useSingleSubmit,
} from "./customersApi";

export function CustomerNotes({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState("");
  const [saved, setSaved] = useState(false);
  const submit = useSingleSubmit();
  const queryClient = useQueryClient();
  const path = `${customerPath(id)}/notes`;
  const notes = useQuery({
    ...privateQuery,
    queryKey: [...noteKey(id), page],
    queryFn: ({ signal }) =>
      api<CustomerPage<CustomerNoteResponse>>(`${path}?page=${page}`, { signal }),
  });

  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim()) return;
    setSaved(false);
    void submit.run(async () => {
      await post<CustomerNoteResponse>(path, { body: draft.trim() });
      setDraft("");
      setPage(1);
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: noteKey(id) });
    });
  }

  return (
    <section
      aria-labelledby="customer-notes-heading"
      className="min-w-0 space-y-4 border-t border-brand-sand bg-white p-4 sm:p-5"
    >
      <h2 id="customer-notes-heading" className={sectionTitle}>
        Internal notes
      </h2>
      <p className="text-sm text-ink-700">Only ERP admins can read these notes.</p>
      <form onSubmit={addNote} className="space-y-3" aria-busy={submit.pending}>
        <label className="grid gap-1 text-sm font-medium">
          New internal note
          <textarea
            className={inputClass}
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
            rows={3}
            required
            maxLength={2000}
            disabled={submit.pending}
          />
        </label>
        <Button type="submit" disabled={submit.pending || !draft.trim()}>
          {submit.pending ? "Adding…" : "Add note"}
        </Button>
        {saved ? (
          <p role="status" className="text-sm font-medium text-green-800">
            Internal note added.
          </p>
        ) : null}
        {submit.error ? (
          <p role="alert" className="text-sm font-medium text-red-800">
            {submit.error}
          </p>
        ) : null}
      </form>
      {notes.isPending ? (
        <p role="status" className="text-sm">
          Loading notes…
        </p>
      ) : null}
      {notes.isError ? (
        <LoadError error={notes.error} retry={() => void notes.refetch()} />
      ) : null}
      {notes.data ? (
        <>
          {notes.data.items.length === 0 ? (
            <p role="status" className="text-sm text-ink-700">
              No internal notes on this page.
            </p>
          ) : (
            <ol className="divide-y divide-brand-sand border-t border-brand-sand">
              {notes.data.items.map((note) => (
                <li key={note.id} className="space-y-1 py-3 [overflow-wrap:anywhere]">
                  <p className="text-xs text-ink-600">
                    <DateLabel value={note.createdAt} withTime />{" "}
                    <span className="block">Admin {note.authorAdminId}</span>
                  </p>
                  <p className="whitespace-pre-wrap text-sm">{note.body}</p>
                </li>
              ))}
            </ol>
          )}
          <Pager result={notes.data} label="Internal notes pages" onPage={setPage} />
        </>
      ) : null}
    </section>
  );
}

const historyTitles: Record<WholesaleHistoryEvent["action"], string> = {
  WHOLESALE_GRANTED: "Access granted directly",
  WHOLESALE_APPROVED: "Application approved",
  WHOLESALE_REJECTED: "Application rejected",
  WHOLESALE_REVOKED: "Access revoked",
};

export function WholesaleHistory({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    ...privateQuery,
    queryKey: [...customerQueries, "history", id, page],
    queryFn: ({ signal }) =>
      api<CustomerPage<WholesaleHistoryEvent>>(
        `${customerPath(id)}/wholesale-history?page=${page}`,
        { signal },
      ),
  });
  return (
    <section
      aria-labelledby="customer-history-heading"
      className="min-w-0 space-y-4 border-t border-brand-sand bg-white p-4 sm:p-5"
    >
      <h2 id="customer-history-heading" className={sectionTitle}>
        Wholesale history
      </h2>
      <p className="text-sm text-ink-700">Recorded decisions, newest first.</p>
      {history.isPending ? (
        <p role="status" className="text-sm">
          Loading wholesale history…
        </p>
      ) : null}
      {history.isError ? (
        <LoadError error={history.error} retry={() => void history.refetch()} />
      ) : null}
      {history.data ? (
        <>
          {history.data.items.length === 0 ? (
            <p role="status" className="text-sm text-ink-700">
              No wholesale decisions on this page.
            </p>
          ) : (
            <ol className="divide-y divide-brand-sand border-t border-brand-sand">
              {history.data.items.map((event) => (
                <li
                  key={event.id}
                  className="grid gap-2 py-3 sm:grid-cols-[minmax(7rem,1fr)_minmax(0,2fr)] [overflow-wrap:anywhere]"
                >
                  <p className="text-xs text-ink-600">
                    <DateLabel value={event.createdAt} withTime />
                    {event.actorAdminId ? (
                      <span className="mt-1 block">Admin {event.actorAdminId}</span>
                    ) : null}
                  </p>
                  <div className="space-y-1 text-sm">
                    <h3 className="font-semibold">{historyTitles[event.action]}</h3>
                    <p className="text-ink-700">
                      Was {wholesaleLabels[event.previousStatus].toLowerCase()}; changed
                      to {wholesaleLabels[event.status].toLowerCase()}.
                    </p>
                    <p className="whitespace-pre-wrap">{event.reason}</p>
                    {event.reapplyAt ? (
                      <p className="text-ink-700">
                        Reapply from <DateLabel value={event.reapplyAt} />.
                      </p>
                    ) : null}
                    {event.applicationId ? (
                      <Link
                        to={applicationLink(event.applicationId)}
                        className={linkClass}
                      >
                        View application
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <Pager result={history.data} label="Wholesale history pages" onPage={setPage} />
        </>
      ) : null}
    </section>
  );
}
