import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import { ApiError } from "../../lib/api";
import { searchApi, searchKeys, secondaryButton } from "./search-api";

interface DraftGroup {
  id: string;
  text: string;
}
interface Draft {
  version: number;
  groups: DraftGroup[];
}

export function SynonymEditor({ pollSettings }: { pollSettings: boolean }) {
  const client = useQueryClient();
  const nextId = useRef(0);
  const saving = useRef(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const synonyms = useQuery({
    queryKey: searchKeys.synonyms,
    queryFn: ({ signal }) => searchApi.synonyms(signal),
    refetchInterval: (query) => {
      const value = query.state.data;
      return pollSettings && value && value.appliedVersion !== value.version
        ? 5_000
        : false;
    },
  });
  const save = useMutation({
    mutationFn: searchApi.saveSynonyms,
    onSuccess: async (value) => {
      await client.cancelQueries({ queryKey: searchKeys.synonyms });
      client.setQueryData(searchKeys.synonyms, value);
      setDraft(null);
      void client.invalidateQueries({ queryKey: searchKeys.failures });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void synonyms.refetch();
    },
    onSettled: () => {
      saving.current = false;
    },
  });

  const saved = synonyms.data;
  const groups =
    draft?.groups ??
    saved?.groups.map((terms, i) => ({ id: `saved-${i}`, text: terms.join("\n") })) ??
    [];
  const conflict = draft !== null && saved?.version !== draft.version;

  function change(next: DraftGroup[]) {
    if (!saved) return;
    setFormError(null);
    save.reset();
    setDraft({ version: draft?.version ?? saved.version, groups: next });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || conflict || saving.current) return;
    const terms = draft.groups.map(({ text }) =>
      text
        .split(/\r?\n/)
        .map((value) => value.trim())
        .filter(Boolean),
    );
    const invalid = terms.findIndex(
      (group) =>
        group.length < 2 || group.length > 12 || group.some((term) => term.length > 80),
    );
    if (invalid >= 0) {
      setFormError(
        `Group ${invalid + 1} needs 2 to 12 terms. Use at most 80 characters per term.`,
      );
      return;
    }
    saving.current = true;
    save.mutate({ groups: terms, version: draft.version });
  }

  return (
    <section
      aria-labelledby="search-synonyms-heading"
      className="min-w-0 rounded-lg border border-brand-sand bg-white p-5 sm:p-6"
    >
      <h2
        id="search-synonyms-heading"
        className="font-display text-3xl font-semibold text-ink-800"
      >
        Synonym groups
      </h2>
      <p id="search-synonyms-help" className="mt-2 text-sm leading-relaxed text-ink-600">
        Put each equivalent term on its own line. A search for <em>laddu</em> can then
        match a product named <em>ladoo</em>.
      </p>
      {synonyms.isPending && (
        <p className="mt-4 text-sm" role="status">
          Loading saved groups…
        </p>
      )}
      {synonyms.isError && (
        <div className="mt-4 space-y-2">
          <p role="alert" className="text-sm text-red-700">
            Could not load saved synonyms.
          </p>
          <button
            className={secondaryButton}
            type="button"
            onClick={() => void synonyms.refetch()}
          >
            Try again
          </button>
        </div>
      )}
      {saved && (
        <form
          className="mt-4 space-y-4"
          onSubmit={submit}
          aria-describedby="search-synonyms-help"
        >
          <p
            className="border-b border-brand-sand pb-3 text-sm text-ink-600"
            role="status"
          >
            {draft
              ? "Unsaved changes"
              : saved.appliedVersion === saved.version
                ? "Saved groups are live"
                : "Saved groups are waiting to be applied"}
          </p>
          {!groups.length && (
            <p className="text-sm text-ink-600">
              No groups yet. Add the spellings customers use for the same product.
            </p>
          )}
          {groups.map(({ id, text }, i) => (
            <div key={id}>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2">
                <label
                  htmlFor={`search-synonyms-${id}`}
                  className="text-sm font-semibold text-ink-800"
                >
                  Group {i + 1}
                </label>
                <button
                  className="min-h-11 rounded-sm px-2 text-sm font-medium text-green-800 underline decoration-brand-sand underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-60"
                  type="button"
                  aria-label={`Remove group ${i + 1}`}
                  disabled={save.isPending || conflict}
                  onClick={() => change(groups.filter((group) => group.id !== id))}
                >
                  Remove
                </button>
              </div>
              <textarea
                id={`search-synonyms-${id}`}
                rows={3}
                value={text}
                maxLength={972}
                disabled={save.isPending || conflict}
                onChange={(event) =>
                  change(
                    groups.map((group) =>
                      group.id === id ? { ...group, text: event.target.value } : group,
                    ),
                  )
                }
                className="block w-full resize-y rounded-sm border border-brand-sand bg-ink-50 px-3 py-2 text-sm leading-relaxed text-ink-800 focus:border-green-600 focus:outline focus:outline-2 focus:outline-green-600 disabled:opacity-70"
              />
            </div>
          ))}
          {formError && (
            <p role="alert" className="text-sm text-red-700">
              {formError}
            </p>
          )}
          {save.isError && (
            <p role="alert" className="text-sm text-red-700">
              {save.error.message}
            </p>
          )}
          {conflict && (
            <p role="alert" className="text-sm text-red-700">
              Another admin saved changes. Load the saved groups before editing again.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              className={secondaryButton}
              type="button"
              disabled={save.isPending || conflict || groups.length >= 100}
              onClick={() =>
                change([...groups, { id: `new-${nextId.current++}`, text: "" }])
              }
            >
              Add group
            </button>
            <Button
              className="text-sm motion-reduce:transition-none"
              disabled={!draft || conflict || save.isPending}
              type="submit"
            >
              {save.isPending ? "Saving…" : "Save synonyms"}
            </Button>
            {draft && (
              <button
                className={secondaryButton}
                type="button"
                disabled={save.isPending}
                onClick={() => {
                  setDraft(null);
                  setFormError(null);
                  save.reset();
                  if (conflict) void synonyms.refetch();
                }}
              >
                {conflict ? "Load saved groups" : "Discard changes"}
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
