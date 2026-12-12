import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import { ApiError } from "../../lib/api";
import { statuses, type Status, type VariantStatus } from "./catalogueApi";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600";
const control = `mt-2 min-h-11 w-full rounded-sm border border-brand-sand bg-white px-3 text-sm text-ink-800 md:min-h-9 ${focus}`;
const label = "block min-w-0 text-sm font-medium text-ink-700";
export const hint = "text-[13px] leading-relaxed text-ink-600";
export const formGrid = "grid min-w-0 gap-4 sm:grid-cols-2";
export const tableClass = "w-full text-left text-[13px] text-ink-800";
export const tableHead = "bg-ink-100 text-xs font-semibold text-ink-600";
export const tableRow = "border-b border-ink-100 last:border-b-0 hover:bg-green-50";
export const cell = "px-3 py-2 align-middle sm:px-4";

export function TextField({
  label: text,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return <Field id={id} label={text} className={control} {...props} />;
}

export function SelectField({
  label: text,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <label className={label} htmlFor={id}>
      {text}
      <select className={control} id={id} {...props}>
        {children}
      </select>
    </label>
  );
}

export function TextArea({
  label: text,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const id = useId();
  return (
    <label className={label} htmlFor={id}>
      {text}
      <textarea
        className={`${control} block resize-y py-2`}
        rows={3}
        id={id}
        {...props}
      />
    </label>
  );
}

export function CheckField({
  children,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  return (
    <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-sm text-ink-700 md:min-h-9">
      <input
        className={`h-4 w-4 shrink-0 accent-green-600 ${focus}`}
        type="checkbox"
        {...props}
      />
      <span className="break-words">{children}</span>
    </label>
  );
}

export function Action({
  tone = "secondary",
  type = "button",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "primary" | "secondary" | "danger" | "text";
}) {
  if (tone === "primary")
    return (
      <Button
        type={type}
        className={`text-sm motion-reduce:transition-none ${className}`}
        {...props}
      />
    );
  const style = {
    secondary:
      "border border-green-600 text-green-700 hover:bg-green-50 active:bg-green-100",
    danger: "border border-[#A33A2E] text-[#6E2219] hover:bg-[#F9ECEA]",
    text: "text-green-700 underline decoration-green-400 underline-offset-2 hover:bg-green-50",
  }[tone];
  return (
    <button
      type={type}
      className={`min-h-11 rounded-md px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9 ${style} ${focus} ${className}`}
      {...props}
    />
  );
}

const statusLabels = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
  ACTIVE: "Active",
};

export function Badge({ status }: { status: Status | VariantStatus }) {
  const color =
    status === "DRAFT"
      ? "bg-[#FBF3E3] text-[#6B4610]"
      : status === "ARCHIVED"
        ? "bg-ink-100 text-ink-700"
        : "bg-green-50 text-green-800";
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-sm px-2 py-1 text-xs font-semibold ${color}`}
    >
      {statusLabels[status]}
    </span>
  );
}

export function StatusOptions({ includeAll = false }: { includeAll?: boolean }) {
  return (
    <>
      {includeAll && <option value="">Not archived</option>}
      {statuses.map((status) => (
        <option key={status} value={status}>
          {statusLabels[status]}
        </option>
      ))}
    </>
  );
}

export function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="min-w-0 rounded-sm border border-brand-sand bg-white p-4 sm:p-5"
    >
      <h3 id={id} className="text-base font-semibold text-ink-800">
        {title}
      </h3>
      {description && <p className={`mt-1 max-w-prose ${hint}`}>{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function Banner({
  children,
  tone = "error",
}: {
  children: ReactNode;
  tone?: "error" | "success" | "warning";
}) {
  const style = {
    error: "bg-[#F9ECEA] text-[#6E2219]",
    success: "bg-green-50 text-green-800",
    warning: "bg-[#FBF3E3] text-[#6B4610]",
  }[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`break-words rounded-sm px-4 py-3 text-sm ${style}`}
    >
      {children}
    </div>
  );
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (
      error.status === 409 &&
      /version|stale|conflict/i.test(`${error.data.code} ${error.message}`)
    ) {
      return `${error.message} Copy any changes you want to keep, then reopen the record to load the latest version.`;
    }
    return error.message;
  }
  if (error instanceof TypeError)
    return "Could not reach the server. Check your connection and try again.";
  return error instanceof Error ? error.message : "The request could not be completed.";
}

export function QueryFailure({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <Banner>
      <p>{errorMessage(error)}</p>
      <Action tone="text" className="mt-1" onClick={retry}>
        Try again
      </Action>
    </Banner>
  );
}

export function useAction() {
  const lock = useRef(false);
  const [pending, setPending] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  async function run(label: string, action: () => Promise<string | void>) {
    if (lock.current) return;
    lock.current = true;
    setFeedback(null);
    setPending(label);
    try {
      const notice = await action();
      if (notice) setFeedback({ error: false, text: notice });
    } catch (error) {
      setFeedback({ error: true, text: errorMessage(error) });
    } finally {
      lock.current = false;
      setPending(null);
    }
  }
  return { pending, feedback, run };
}

export function ActionFeedback({
  pending,
  feedback,
}: Pick<ReturnType<typeof useAction>, "pending" | "feedback">) {
  const ref = useRef<HTMLDivElement>(null);
  const error = feedback?.error === true;
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error]);
  if (pending)
    return (
      <p className={hint} role="status">
        {pending}
      </p>
    );
  return feedback ? (
    <div ref={ref} tabIndex={error ? -1 : undefined} className={focus}>
      <Banner tone={error ? "error" : "success"}>{feedback.text}</Banner>
    </div>
  ) : null;
}

export type EditorGuard = (blocked: boolean, pending?: boolean) => void;

export function useEditorGuard(blocked: boolean, report: EditorGuard, pending = false) {
  useEffect(() => {
    report(blocked || pending, pending);
    return () => report(false);
  }, [blocked, pending, report]);
}

export const discardMessage = "Discard your unsaved catalogue changes?";

export function useUnsavedWarning(blocked: boolean, pending: boolean) {
  useEffect(() => {
    if (!blocked) return;
    function unload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    // The existing shell uses BrowserRouter, not a data router. Guard its navigation links.
    function guardLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (
        !target ||
        target.hasAttribute("download") ||
        (target.target && target.target !== "_self")
      )
        return;
      const next = new URL(target.href, window.location.href);
      // External links are already covered by beforeunload.
      if (
        next.origin !== window.location.origin ||
        (next.pathname === window.location.pathname &&
          next.search === window.location.search)
      )
        return;
      if (pending || !window.confirm(discardMessage)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", guardLink, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", guardLink, true);
    };
  }, [blocked, pending]);
}

export function catalogueKey(value: string, label: string) {
  const key = value.trim();
  if (
    !/^[a-z][a-z0-9_-]{0,47}$/.test(key) ||
    Object.getOwnPropertyNames(Object.prototype).some(
      (name) => name.toLowerCase() === key,
    )
  ) {
    throw new Error(
      `${label} must start with a lowercase letter and use at most 48 lowercase letters, numbers, hyphens or underscores.`,
    );
  }
  return key;
}

export const sortOrderLimit = 1_000_000;

export function splitLines(value: string) {
  return [
    ...new Set(
      value
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

export function nonnegativeInteger(
  value: string,
  label: string,
  min = 0,
  max = 2_147_483_647,
) {
  const number = Number(value);
  if (
    !/^\d+$/.test(value.trim()) ||
    !Number.isSafeInteger(number) ||
    number < min ||
    number > max
  )
    throw new Error(
      `${label} must be a whole number between ${min.toLocaleString("en-IN")} and ${max.toLocaleString("en-IN")}.`,
    );
  return number;
}
