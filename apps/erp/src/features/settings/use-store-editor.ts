import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "../../lib/api";

export function useStoreEditor<Saved extends { version: number }, Draft>(
  path: string,
  toDraft: (saved: Saved) => Draft,
  buildBody: (draft: Draft) => string,
) {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [savedMessage, setSavedMessage] = useState(false);
  const locked = useRef(false);
  const dirty =
    saved !== null &&
    draft !== null &&
    JSON.stringify(draft) !== JSON.stringify(toDraft(saved));

  useEffect(() => {
    const abort = new AbortController();
    void api<Saved>(path, { signal: abort.signal })
      .then((data) => {
        if (abort.signal.aborted) return;
        setSaved(data);
        setDraft(toDraft(data));
      })
      .catch((err: unknown) => {
        if (!abort.signal.aborted)
          setError(
            err instanceof ApiError
              ? err.message
              : "Couldn't load saved changes. Try again.",
          );
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [attempt, path, toDraft]);

  useEffect(() => {
    if (!dirty) return;
    const confirmUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const confirmNavigation = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        (link.target && link.target !== "_self") ||
        link.hasAttribute("download")
      )
        return;
      const target = new URL(link.href);
      if (
        target.origin !== window.location.origin ||
        (target.pathname === window.location.pathname &&
          target.search === window.location.search)
      )
        return;
      if (!window.confirm("Leave without saving your changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", confirmUnload);
    document.addEventListener("click", confirmNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", confirmUnload);
      document.removeEventListener("click", confirmNavigation, true);
    };
  }, [dirty]);

  function edit(change: (current: Draft) => Draft) {
    if (locked.current) return;
    setDraft((current) => (current === null ? current : change(current)));
    setSavedMessage(false);
    if (!stale) setError("");
  }

  function reload() {
    if (
      locked.current ||
      (dirty && !window.confirm("Discard unsaved changes and load the latest version?"))
    )
      return;
    setLoading(true);
    setSaved(null);
    setDraft(null);
    setError("");
    setStale(false);
    setSavedMessage(false);
    setAttempt((current) => current + 1);
  }

  function revert() {
    if (!saved || locked.current || !window.confirm("Discard your unsaved changes?"))
      return;
    setDraft(toDraft(saved));
    if (!stale) setError("");
  }

  async function save() {
    if (draft === null || !dirty || stale || locked.current) return;
    locked.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await api<Saved>(path, { method: "PUT", body: buildBody(draft) });
      setSaved(result);
      setDraft(toDraft(result));
      setSavedMessage(true);
    } catch (err) {
      setStale(err instanceof ApiError && err.status === 409);
      setError(
        err instanceof Error && !(err instanceof TypeError)
          ? err.message
          : "Couldn't save changes. Try again.",
      );
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return {
    saved,
    draft,
    loading,
    saving,
    stale,
    error,
    dirty,
    savedMessage,
    edit,
    reload,
    revert,
    save,
  };
}
