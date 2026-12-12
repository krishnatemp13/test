import type { ButtonHTMLAttributes } from "react";
import { clsx } from "clsx";

export function Button({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={clsx(
        "min-h-11 rounded-md bg-green-600 px-5 font-semibold text-white transition-colors",
        "hover:bg-green-500 focus-visible:outline focus-visible:outline-2",
        "focus-visible:outline-offset-2 focus-visible:outline-green-600",
        "disabled:cursor-not-allowed disabled:bg-green-200",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
