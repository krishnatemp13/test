import type {
  CreateCustomerBody,
  CustomerProfileResponse,
  CustomerSearchBody,
  CustomerStatus,
  WholesaleStatus,
} from "@shopbns/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import { CustomerProfile } from "./CustomerProfile";
import {
  CustomerRoster,
  LoadError,
  PageHeading,
  Pager,
  buttonClass,
  inputClass,
  linkClass,
  sectionTitle,
  wholesaleLabels,
} from "./customer-ui";
import {
  customerQueries,
  listCustomers,
  post,
  privateQuery,
  refreshCustomerState,
  useSingleSubmit,
} from "./customersApi";

function CreateCustomerForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const submit = useSingleSubmit();

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input: CreateCustomerBody = {
      name: String(form.get("name") ?? "").trim(),
      email: String(form.get("email") ?? "").trim(),
    };
    let whatsapp = String(form.get("whatsappNumber") ?? "")
      .trim()
      .replace(/[ ().-]/g, "");
    if (/^[6-9]\d{9}$/.test(whatsapp)) whatsapp = `+91${whatsapp}`;
    if (!input.name) {
      submit.setError("Enter the customer's name.");
      return;
    }
    if (whatsapp && !/^\+91[6-9]\d{9}$/.test(whatsapp)) {
      submit.setError("Enter a 10-digit Indian mobile number, with or without +91.");
      return;
    }
    if (whatsapp) input.whatsappNumber = whatsapp;
    void submit.run(async () => {
      const created = await post<CustomerProfileResponse>("/admin/customers", input);
      onCreated(created.id);
    });
  }

  return (
    <section
      id="new-customer"
      aria-labelledby="new-customer-heading"
      className="border-y border-brand-sand bg-green-50 p-4 sm:p-5"
    >
      <h2 id="new-customer-heading" className={sectionTitle}>
        New customer
      </h2>
      <p className="mt-1 text-sm text-ink-700">
        Create a record for ERP use. This does not create a storefront sign-in.
      </p>
      <form className="mt-4 space-y-4" onSubmit={create} aria-busy={submit.pending}>
        <div className="grid gap-4 md:grid-cols-3">
          <Field
            id="customer-create-name"
            name="name"
            label="Full name"
            autoComplete="off"
            required
            maxLength={120}
            disabled={submit.pending}
          />
          <Field
            id="customer-create-email"
            name="email"
            label="Email"
            type="email"
            autoComplete="off"
            required
            maxLength={254}
            disabled={submit.pending}
          />
          <Field
            id="customer-create-whatsapp"
            name="whatsappNumber"
            label="WhatsApp (optional)"
            type="tel"
            autoComplete="off"
            placeholder="+91"
            maxLength={24}
            disabled={submit.pending}
          />
        </div>
        {submit.error ? (
          <p className="text-sm font-medium text-red-800" role="alert">
            {submit.error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={submit.pending}>
            {submit.pending ? "Creating…" : "Create customer"}
          </Button>
          <button
            type="button"
            className={buttonClass}
            onClick={onClose}
            disabled={submit.pending}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

export function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const id = params.get("customer");
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<Omit<CustomerSearchBody, "q"> & { q?: string }>({
    page: 1,
  });
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const customers = useQuery({
    ...privateQuery,
    queryKey: [...customerQueries, "list", filters],
    queryFn: ({ signal }) => listCustomers(filters, signal),
    enabled: id === null,
  });

  if (id !== null) return <CustomerProfile key={id} id={id} />;

  return (
    <div className="min-w-0 max-w-7xl space-y-6 text-ink-800">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <PageHeading>Customers</PageHeading>
          <p className="mt-2 max-w-prose text-sm text-ink-700">
            Find a customer, review their account, or record an internal note.
          </p>
        </div>
        <Button
          type="button"
          aria-expanded={creating}
          aria-controls={creating ? "new-customer" : undefined}
          onClick={() => setCreating((value) => !value)}
        >
          {creating ? "Hide new customer form" : "New customer"}
        </Button>
      </header>
      {creating ? (
        <CreateCustomerForm
          onClose={() => setCreating(false)}
          onCreated={(customerId) => {
            setCreating(false);
            refreshCustomerState(queryClient);
            setParams({ customer: customerId });
          }}
        />
      ) : null}
      <section
        aria-label="Customer directory"
        className="min-w-0 overflow-hidden rounded-md border border-brand-sand bg-white"
      >
        <form
          role="search"
          aria-label="Find customers"
          className="grid items-end gap-3 border-b border-brand-sand p-4 lg:grid-cols-[minmax(0,1fr)_10rem_11rem_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            setFilters((current) => ({
              ...current,
              q: search.trim() || undefined,
              page: 1,
            }));
          }}
        >
          <label className="grid gap-1 text-sm font-medium text-ink-800">
            Name, email or WhatsApp
            <input
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              type="search"
              maxLength={254}
              autoComplete="off"
              className={inputClass}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink-800">
            Account status
            <select
              className={inputClass}
              value={filters.status ?? ""}
              onChange={(event) => {
                const status = event.currentTarget.value as CustomerStatus | "";
                setFilters((current) => ({
                  ...current,
                  status: status || undefined,
                  page: 1,
                }));
              }}
            >
              <option value="">All accounts</option>
              <option value="ACTIVE">Active</option>
              <option value="BLOCKED">Blocked</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink-800">
            Wholesale status
            <select
              className={inputClass}
              value={filters.wholesaleStatus ?? ""}
              onChange={(event) => {
                const wholesaleStatus = event.currentTarget.value as WholesaleStatus | "";
                setFilters((current) => ({
                  ...current,
                  wholesaleStatus: wholesaleStatus || undefined,
                  page: 1,
                }));
              }}
            >
              <option value="">All statuses</option>
              {Object.entries(wholesaleLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Search</Button>
            {filters.q || filters.status || filters.wholesaleStatus || search ? (
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  setSearch("");
                  setFilters({ page: 1 });
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
        </form>
        <div aria-busy={customers.isFetching}>
          {customers.isPending ? (
            <p role="status" className="p-4 text-sm">
              Loading customers…
            </p>
          ) : null}
          {customers.isError ? (
            <div className="px-4">
              <LoadError error={customers.error} retry={() => void customers.refetch()} />
            </div>
          ) : null}
          {customers.data ? (
            <>
              {customers.data.items.length === 0 ? (
                <p role="status" className="p-4 text-sm">
                  No customers on this page. Clear the filters or add a customer to get
                  started.
                </p>
              ) : (
                <CustomerRoster customers={customers.data.items} />
              )}
              <Pager
                result={customers.data}
                label="Customer directory pages"
                onPage={(page) => setFilters((current) => ({ ...current, page }))}
              />
            </>
          ) : null}
        </div>
      </section>
      <p className="text-sm text-ink-700">
        <Link to="/wholesale" className={linkClass}>
          Review wholesale applications
        </Link>
      </p>
    </div>
  );
}
