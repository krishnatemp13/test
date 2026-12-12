import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Button } from "../../components/Button";

export const secondaryButton =
  "inline-flex min-h-9 items-center justify-center rounded-sm border border-brand-sand bg-white px-3 py-1.5 text-xs font-semibold text-green-800 hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:opacity-50";
const control =
  "mt-1 min-h-10 w-full min-w-0 rounded-sm border border-ink-300 bg-white px-3 py-2 text-sm text-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600";
const labelStyle = "block min-w-0 text-sm font-semibold text-ink-700";

export function EditorInput({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <label className={labelStyle}>
      <span id={`${id}-label`}>{label}</span>
      <input
        className={control}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? id : undefined}
        {...props}
      />
      {hint && (
        <span id={id} className="mt-1 block text-xs font-normal text-ink-600">
          {hint}
        </span>
      )}
    </label>
  );
}

export function EditorTextarea({
  label,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className={labelStyle}>
      {label}
      <textarea className={`${control} block resize-y`} {...props} />
    </label>
  );
}

export function EditorSelect({
  label,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className={labelStyle}>
      {label}
      <select className={control} {...props} />
    </label>
  );
}

export function EditorToggle({
  label,
  detail,
  checked,
  change,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2 text-sm font-semibold text-ink-800">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 accent-green-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600"
        checked={checked}
        onChange={(event) => change(event.currentTarget.checked)}
      />
      <span>
        {label}
        {detail && (
          <span className="block text-xs font-normal text-ink-600">{detail}</span>
        )}
      </span>
    </label>
  );
}

export function EditorHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div>
      <h1 className="font-display text-4xl font-bold leading-none text-green-800">
        {title}
      </h1>
      <p className="mt-2 max-w-prose text-sm text-ink-600">{description}</p>
    </div>
  );
}

export function EditorActions({
  dirty,
  saving,
  stale,
  savedMessage,
  reload,
  revert,
}: {
  dirty: boolean;
  saving: boolean;
  stale: boolean;
  savedMessage: boolean;
  reload: () => void;
  revert: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="status" className="mr-1 text-xs font-semibold text-ink-600">
        {saving
          ? "Saving…"
          : stale
            ? "Newer version available"
            : dirty
              ? "Unsaved changes"
              : savedMessage
                ? "Changes saved"
                : ""}
      </p>
      {stale ? (
        <button type="button" className={secondaryButton} onClick={reload}>
          Reload latest
        </button>
      ) : (
        dirty && (
          <button
            type="button"
            className={secondaryButton}
            disabled={saving}
            onClick={revert}
          >
            Discard edits
          </button>
        )
      )}
      <Button
        type="submit"
        disabled={!dirty || saving || stale}
        className="min-h-9 px-4 text-sm"
      >
        Save changes
      </Button>
    </div>
  );
}

export function EditorError({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-sm border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
    >
      {children}
    </p>
  );
}

export function EditorLoadState({
  loading,
  error,
  reload,
}: {
  loading: boolean;
  error: string;
  reload: () => void;
}) {
  return loading ? (
    <p role="status" className="text-sm text-ink-600">
      Loading saved changes…
    </p>
  ) : (
    <div className="space-y-2">
      <EditorError>{error}</EditorError>
      <button type="button" className={secondaryButton} onClick={reload}>
        Try again
      </button>
    </div>
  );
}
