import type {
  CustomerPage,
  MissingWholesalePriceRow,
  WholesaleApplicationListQuery,
  WholesaleApplicationSummaryResponse,
  WholesaleProgramResponse,
} from "@shopbns/types";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../lib/api";
import { ApplicationReview } from "./ApplicationReview";
import {
  CustomerRoster,
  DateLabel,
  DetailItem,
  Ledger,
  LoadError,
  PageHeading,
  Pager,
  RecordStatus,
  inputClass,
  linkClass,
  sectionTitle,
} from "./customer-ui";
import {
  applicationQueries,
  customerQueries,
  listCustomers,
  privateQuery,
} from "./customersApi";

type ApplicationFilter = NonNullable<WholesaleApplicationListQuery["status"]>;
const filters: Record<ApplicationFilter, string> = {
  REQUESTED: "Awaiting review",
  ALL: "All applications",
  APPROVED: "Approved applications",
  REJECTED: "Rejected applications",
};

function applicationFilter(input: string | null): ApplicationFilter {
  return input === "ALL" || input === "APPROVED" || input === "REJECTED"
    ? input
    : "REQUESTED";
}

function ApplicationQueue({
  filter,
  onFilter,
}: {
  filter: ApplicationFilter;
  onFilter: (filter: ApplicationFilter) => void;
}) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...privateQuery,
    queryKey: [...applicationQueries, "queue", filter, page],
    queryFn: ({ signal }) =>
      api<CustomerPage<WholesaleApplicationSummaryResponse>>(
        `/admin/wholesale/applications?status=${filter}&page=${page}`,
        { signal },
      ),
  });
  return (
    <section
      aria-labelledby="application-queue-heading"
      className="min-w-0 rounded-md border border-brand-sand bg-white"
    >
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-brand-sand p-4">
        <div>
          <h2 id="application-queue-heading" className={sectionTitle}>
            Application queue
          </h2>
          <p className="mt-1 text-sm text-ink-700">
            {filter === "REQUESTED"
              ? "Oldest pending applications first."
              : "Newest applications first."}
          </p>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Application status
          <select
            className={inputClass}
            value={filter}
            onChange={(event) => {
              setPage(1);
              onFilter(applicationFilter(event.currentTarget.value));
            }}
          >
            {Object.entries(filters).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </header>
      {query.isPending ? (
        <p className="p-4 text-sm" role="status">
          Loading applications…
        </p>
      ) : null}
      {query.isError ? (
        <div className="px-4">
          <LoadError error={query.error} retry={() => void query.refetch()} />
        </div>
      ) : null}
      {query.data ? (
        <>
          {query.data.items.length === 0 ? (
            <p className="p-4 text-sm" role="status">
              {filter === "REQUESTED" && query.data.total === 0
                ? "No applications are awaiting review. Choose All applications to see past decisions."
                : "No applications on this page."}
            </p>
          ) : (
            <Ledger
              label="Wholesale applications"
              headings={[
                "Business and customer",
                "Location",
                "Applied",
                "Application",
                "Account",
                "Action",
              ]}
            >
              {query.data.items.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="max-w-xs px-4 py-3 [overflow-wrap:anywhere]">
                    {row.businessName}
                    <span className="mt-1 block font-normal text-ink-600">
                      {row.customer.name}
                    </span>
                  </th>
                  <td className="px-4 py-3 [overflow-wrap:anywhere]">
                    {row.city}, {row.state}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <DateLabel value={row.createdAt} />
                  </td>
                  <td className="px-4 py-3">
                    <RecordStatus status={row.status} />
                  </td>
                  <td className="px-4 py-3">
                    <RecordStatus status={row.customer.status} />
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      className={linkClass}
                      to={`/wholesale?${new URLSearchParams({ status: filter, application: row.id })}`}
                    >
                      {row.status === "REQUESTED" ? "Review" : "View"}
                      <span className="sr-only"> application for {row.businessName}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </Ledger>
          )}
          <Pager
            result={query.data}
            onPage={setPage}
            label="Wholesale application pages"
          />
        </>
      ) : null}
    </section>
  );
}

function ApprovedAccounts() {
  const [page, setPage] = useState(1);
  const input = { wholesaleStatus: "APPROVED", page } as const;
  const query = useQuery({
    ...privateQuery,
    queryKey: [...customerQueries, "list", input],
    queryFn: ({ signal }) => listCustomers(input, signal),
  });
  return (
    <section
      aria-labelledby="approved-accounts-heading"
      className="min-w-0 rounded-md border border-brand-sand bg-white"
    >
      <header className="border-b border-brand-sand p-4">
        <h2 id="approved-accounts-heading" className={sectionTitle}>
          Approved accounts
        </h2>
        <p className="mt-1 text-sm text-ink-700">
          Open a customer to review or revoke their recorded access. Blocked customers can
          still have an approval on record.
        </p>
      </header>
      {query.isPending ? (
        <p className="p-4 text-sm" role="status">
          Loading approved accounts…
        </p>
      ) : null}
      {query.isError ? (
        <div className="px-4">
          <LoadError error={query.error} retry={() => void query.refetch()} />
        </div>
      ) : null}
      {query.data ? (
        <>
          {query.data.items.length ? (
            <CustomerRoster
              customers={query.data.items}
              label="Approved wholesale accounts"
            />
          ) : (
            <p className="p-4 text-sm" role="status">
              No approved accounts on this page. Review an application or grant access
              from a customer profile.
            </p>
          )}
          <Pager result={query.data} onPage={setPage} label="Approved account pages" />
        </>
      ) : null}
    </section>
  );
}

function MissingPrices() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...privateQuery,
    queryKey: ["wholesale-admin", "missing-prices", page],
    queryFn: ({ signal }) =>
      api<CustomerPage<MissingWholesalePriceRow>>(
        `/admin/wholesale/missing-prices?page=${page}`,
        { signal },
      ),
  });
  return (
    <section
      aria-labelledby="missing-prices-heading"
      className="min-w-0 rounded-md border border-brand-sand bg-white"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-sand p-4">
        <div>
          <h2 id="missing-prices-heading" className={sectionTitle}>
            Variants without a wholesale price
          </h2>
          <p className="mt-1 max-w-prose text-sm text-ink-700">
            Active variants on draft and published products. A blank wholesale price is
            valid for a retail-only variant.
          </p>
        </div>
        <Link to="/catalogue" className={`${linkClass} text-sm`}>
          Open catalogue
        </Link>
      </header>
      {query.isPending ? (
        <p className="p-4 text-sm" role="status">
          Loading missing prices…
        </p>
      ) : null}
      {query.isError ? (
        <div className="px-4">
          <LoadError error={query.error} retry={() => void query.refetch()} />
        </div>
      ) : null}
      {query.data ? (
        <>
          {query.data.items.length === 0 ? (
            <p className="p-4 text-sm" role="status">
              No missing wholesale prices on this page.
            </p>
          ) : (
            <Ledger
              label="Variants missing a wholesale price"
              headings={[
                "SKU",
                "Product",
                "Product status",
                "Wholesale minimum quantity",
              ]}
            >
              {query.data.items.map((row) => (
                <tr key={row.id}>
                  <th
                    scope="row"
                    className="px-4 py-3 tabular-nums [overflow-wrap:anywhere]"
                  >
                    {row.sku}
                  </th>
                  <td className="max-w-xs px-4 py-3 [overflow-wrap:anywhere]">
                    {row.product.name}
                    <span className="mt-1 block text-xs text-ink-600">
                      {row.product.slug}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {row.product.status === "PUBLISHED" ? "Published" : "Draft"}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{row.wholesaleMinQty}</td>
                </tr>
              ))}
            </Ledger>
          )}
          <Pager
            result={query.data}
            onPage={setPage}
            label="Missing wholesale price report pages"
          />
        </>
      ) : null}
    </section>
  );
}

function ProgramSettings() {
  const program = useQuery({
    ...privateQuery,
    queryKey: ["wholesale-admin", "program"],
    queryFn: ({ signal }) =>
      api<WholesaleProgramResponse>("/admin/wholesale/program", { signal }),
  });
  return (
    <section
      aria-label="Wholesale settings"
      className="space-y-2 border-y border-brand-sand bg-green-50 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        {program.isPending ? (
          <p className="text-sm" role="status">
            Loading wholesale settings…
          </p>
        ) : null}
        {program.isError ? (
          <LoadError error={program.error} retry={() => void program.refetch()} />
        ) : null}
        {program.data ? (
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            <DetailItem label="Wholesale program">
              <strong>{program.data.wholesaleProgramEnabled ? "On" : "Off"}</strong>
            </DetailItem>
            <DetailItem label="Storefront application link">
              <strong>
                {program.data.wholesaleApplyLinkVisible ? "Set to show" : "Set to hide"}
              </strong>
            </DetailItem>
          </dl>
        ) : null}
        <Link to="/settings" className={`${linkClass} text-sm`}>
          Manage wholesale settings
        </Link>
      </div>
      <p className="max-w-prose text-sm text-ink-700">
        These settings do not change recorded approvals. Storefront applications and
        private prices are not available in this phase.
      </p>
    </section>
  );
}

const views = [
  { key: "applications", title: "Applications", to: "/wholesale" },
  { key: "approved", title: "Approved accounts", to: "/wholesale?view=approved" },
  {
    key: "missing-prices",
    title: "Missing prices",
    to: "/wholesale?view=missing-prices",
  },
] as const;

export function WholesalePage() {
  const [params, setParams] = useSearchParams();
  const id = params.get("application");
  const filter = applicationFilter(params.get("status"));
  const view = params.get("view") ?? "applications";
  const currentView =
    view === "approved" || view === "missing-prices" ? view : "applications";
  if (id !== null)
    return (
      <ApplicationReview key={id} id={id} queueLink={`/wholesale?status=${filter}`} />
    );

  return (
    <div className="min-w-0 max-w-7xl space-y-5 text-ink-800">
      <header>
        <PageHeading>Wholesale</PageHeading>
        <p className="mt-2 max-w-prose text-sm text-ink-700">
          Review applications, check recorded access, and find variants that still need
          wholesale prices.
        </p>
      </header>
      <ProgramSettings />
      <nav
        aria-label="Wholesale sections"
        className="flex flex-wrap gap-x-5 border-b border-brand-sand"
      >
        {views.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            aria-current={currentView === item.key ? "page" : undefined}
            className={`border-b-2 py-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 ${currentView === item.key ? "border-green-700 text-green-800" : "border-transparent text-ink-700 hover:text-green-800"}`}
          >
            {item.title}
          </Link>
        ))}
      </nav>
      {currentView === "approved" ? (
        <ApprovedAccounts />
      ) : currentView === "missing-prices" ? (
        <MissingPrices />
      ) : (
        <ApplicationQueue
          key={filter}
          filter={filter}
          onFilter={(next) => setParams({ status: next })}
        />
      )}
    </div>
  );
}
