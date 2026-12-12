import type { InputHTMLAttributes } from "react";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export function Field({ label, error, id, name, ...props }: FieldProps) {
  const inputId = id ?? name;
  const errorId = `${inputId}-error`;
  return (
    <label className="block text-sm font-medium text-ink-700" htmlFor={inputId}>
      <span>{label}</span>
      <input
        id={inputId}
        name={name}
        aria-invalid={error !== undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
        className="mt-2 min-h-11 w-full rounded-sm border border-brand-sand bg-white px-3 text-ink-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
        {...props}
      />
      {error !== undefined ? (
        <span id={errorId} role="alert" className="mt-1 block text-sm text-red-700">
          {error}
        </span>
      ) : null}
    </label>
  );
}
