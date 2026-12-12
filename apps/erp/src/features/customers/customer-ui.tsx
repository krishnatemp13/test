import type {
  CustomerPage,
  CustomerSummaryResponse,
  WholesaleStatus,
} from "@shopbns/types";
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { customerLink, requestMessage } from "./customersApi";

export const inputClass =
  "min-h-11 w-full rounded-sm border border-ink-400 bg-white px-3 py-2 text-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700";
export const buttonClass =
  "inline-flex min-h-11 items-center justify-center rounded-sm border border-green-700 bg-white px-3 py-2 text-center text-sm font-semibold text-green-800 hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 disabled:cursor-not-allowed disabled:border-ink-300 disabled:text-ink-500";
export const linkClass =
  "font-semibold text-green-800 underline decoration-green-400 underline-offset-4 hover:decoration-green-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700";
export const sectionTitle =
  "font-display text-2xl font-semibold leading-tight text-ink-800";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});
const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export function DateLabel({
  value,
  withTime = false,
}: {
  value: string;
  withTime?: boolean;
}) {
  return (
    <time dateTime={value}>
      {(withTime ? dateTimeFormatter : dateFormatter).format(new Date(value))}
      {withTime ? " IST" : ""}
    </time>
  );
}

export function PageHeading({
  children,
  focus = false,
}: {
  children: ReactNode;
  focus?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);
  return (
    <h1
      ref={heading}
      tabIndex={focus ? -1 : undefined}
      className="font-display text-4xl font-semibold leading-none text-ink-800 [overflow-wrap:anywhere]"
    >
      {children}
    </h1>
  );
}

export const wholesaleLabels: Record<WholesaleStatus, string> = {
  NONE: "Not enrolled",
  REQUESTED: "Requested",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REVOKED: "Revoked",
};

export function RecordStatus({
  status,
}: {
  status: WholesaleStatus | "ACTIVE" | "BLOCKED";
}) {
  const tone =
    status === "APPROVED" || status === "ACTIVE"
      ? "bg-green-100 text-green-900"
      : status === "BLOCKED" || status === "REJECTED" || status === "REVOKED"
        ? "bg-red-50 text-red-900"
        : status === "REQUESTED"
          ? "bg-brand-sand text-ink-800"
          : "bg-ink-100 text-ink-700";
  const label =
    status === "ACTIVE"
      ? "Active"
      : status === "BLOCKED"
        ? "Blocked"
        : wholesaleLabels[status];
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-sm px-2 py-1 text-xs font-semibold ${tone}`}
    >
      {label}
    </span>
  );
}

export function WhatsApp({ number }: { number: string | null }) {
  if (!number || !/^\+91[6-9]\d{9}$/.test(number)) return null;
  return (
    <a
      href={`https://wa.me/${number.slice(1)}`}
      target="_blank"
      rel="noreferrer"
      className={linkClass}
    >
      Message on WhatsApp <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-3">
      <p role="alert" className="text-sm font-medium text-red-800">
        {requestMessage(error)}
      </p>
      <button type="button" className={buttonClass} onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function Pager({
  result,
  label,
  onPage,
}: {
  result: Pick<CustomerPage<unknown>, "page" | "limit" | "total">;
  label: string;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  if (result.total === 0 && result.page === 1) return null;
  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-sand px-4 py-3 text-sm text-ink-700"
      aria-label={label}
    >
      <p role="status">
        Page {result.page} of {pages} ({result.total}{" "}
        {result.total === 1 ? "record" : "records"})
      </p>
      {pages > 1 || result.page > 1 ? (
        <div className="flex gap-2">
          <button
            type="button"
            className={buttonClass}
            onClick={() => onPage(result.page - 1)}
            disabled={result.page <= 1}
          >
            Previous
          </button>
          <button
            type="button"
            className={buttonClass}
            onClick={() => onPage(result.page + 1)}
            disabled={result.page >= pages}
          >
            Next
          </button>
        </div>
      ) : null}
    </nav>
  );
}

export function Ledger({
  label,
  headings,
  children,
}: {
  label: string;
  headings: string[];
  children: ReactNode;
}) {
  return (
    <div
      className="min-w-0 overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 [contain:inline-size]"
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm text-ink-800">
        <caption className="sr-only">{label}</caption>
        <thead className="border-b border-brand-sand bg-ink-50 text-ink-700">
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className="px-4 py-3 font-semibold">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-brand-sand">{children}</tbody>
      </table>
    </div>
  );
}

export function CustomerRoster({
  customers,
  label = "Customer directory",
}: {
  customers: CustomerSummaryResponse[];
  label?: string;
}) {
  return (
    <Ledger
      label={label}
      headings={["Name and email", "WhatsApp", "Account", "Wholesale", "Joined"]}
    >
      {customers.map((customer) => (
        <tr key={customer.id}>
          <th scope="row" className="max-w-xs px-4 py-3 [overflow-wrap:anywhere]">
            <Link to={customerLink(customer.id)} className={linkClass}>
              {customer.name}
            </Link>
            <span className="mt-1 block font-normal text-ink-600">{customer.email}</span>
          </th>
          <td className="whitespace-nowrap px-4 py-3 tabular-nums">
            {customer.whatsappNumber ?? "Not set"}
          </td>
          <td className="px-4 py-3">
            <RecordStatus status={customer.status} />
          </td>
          <td className="px-4 py-3">
            <RecordStatus status={customer.wholesaleStatus} />
          </td>
          <td className="whitespace-nowrap px-4 py-3">
            <DateLabel value={customer.createdAt} />
          </td>
        </tr>
      ))}
    </Ledger>
  );
}

export function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <dt className="text-xs font-semibold text-ink-600">{label}</dt>
      <dd className="mt-1 text-sm text-ink-800">{children}</dd>
    </div>
  );
}
