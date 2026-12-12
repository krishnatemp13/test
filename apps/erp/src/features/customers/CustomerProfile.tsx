import type {
  CustomerProfileResponse,
  CustomerReasonBody,
  RevokeWholesaleBody,
} from "@shopbns/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/Button";
import { api } from "../../lib/api";
import { CustomerNotes, WholesaleHistory } from "./CustomerRecords";
import {
  DateLabel,
  DetailItem,
  LoadError,
  PageHeading,
  RecordStatus,
  WhatsApp,
  buttonClass,
  inputClass,
  linkClass,
  sectionTitle,
} from "./customer-ui";
import {
  applicationLink,
  customerPath,
  isConflict,
  post,
  privateQuery,
  profileKey,
  refreshCustomerState,
  updateProfile,
  useSingleSubmit,
} from "./customersApi";

const actions = {
  block: {
    label: "Block customer",
    confirm: "Confirm block",
    path: "block",
    description:
      "Blocking prevents the customer from placing orders. Their wholesale decision is kept on record.",
    success: "Customer blocked.",
  },
  unblock: {
    label: "Unblock customer",
    confirm: "Confirm unblock",
    path: "unblock",
    description: "Unblocking restores the customer to active status.",
    success: "Customer unblocked.",
  },
  grant: {
    label: "Grant wholesale access",
    confirm: "Confirm grant",
    path: "wholesale/grant",
    description: "Grant access directly without a wholesale application.",
    success: "Wholesale access granted.",
  },
  revoke: {
    label: "Revoke wholesale access",
    confirm: "Confirm revoke",
    path: "wholesale/revoke",
    description:
      "Remove wholesale access without changing earlier application decisions.",
    success: "Wholesale access revoked.",
  },
} as const;
type Action = keyof typeof actions;

function CustomerActions({ profile }: { profile: CustomerProfileResponse }) {
  const queryClient = useQueryClient();
  const submit = useSingleSubmit();
  const [intent, setIntent] = useState<{ action: Action; version: number } | null>(null);
  const [reason, setReason] = useState("");
  const [allowReapply, setAllowReapply] = useState(false);
  const [notice, setNotice] = useState("");

  const accessAction =
    profile.wholesaleStatus === "APPROVED"
      ? "revoke"
      : profile.wholesaleStatus === "NONE" && profile.status === "ACTIVE"
        ? "grant"
        : null;
  const accountAction = profile.status === "BLOCKED" ? "unblock" : "block";
  const stale = intent !== null && intent.version !== profile.version;

  function open(action: Action) {
    setIntent({ action, version: profile.version });
    setReason("");
    setAllowReapply(false);
    setNotice("");
    submit.setError(null);
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!intent || !reason.trim() || stale) return;
    const action = actions[intent.action];
    const input: CustomerReasonBody | RevokeWholesaleBody = {
      expectedVersion: intent.version,
      reason: reason.trim(),
      ...(intent.action === "revoke" ? { allowReapply } : {}),
    };
    void submit.run(async () => {
      try {
        const updated = await post<CustomerProfileResponse>(
          `${customerPath(profile.id)}/${action.path}`,
          input,
        );
        await updateProfile(queryClient, profile.id, updated);
        setIntent(null);
        setNotice(action.success);
      } catch (error) {
        if (isConflict(error)) refreshCustomerState(queryClient);
        throw error;
      }
    });
  }

  return (
    <section
      aria-labelledby="customer-access-heading"
      className="min-w-0 space-y-4 border-t-2 border-green-700 bg-white p-4 sm:p-5"
    >
      <h2 id="customer-access-heading" className={sectionTitle}>
        Account and wholesale access
      </h2>
      <dl className="grid grid-cols-2 gap-4">
        <DetailItem label="Account">
          <RecordStatus status={profile.status} />
        </DetailItem>
        <DetailItem label="Wholesale">
          <RecordStatus status={profile.wholesaleStatus} />
        </DetailItem>
      </dl>
      {profile.blockedAt ? (
        <p className="text-sm text-ink-700">
          Blocked on <DateLabel value={profile.blockedAt} withTime />.
        </p>
      ) : null}
      {profile.blockReason ? (
        <p className="whitespace-pre-wrap text-sm text-ink-800 [overflow-wrap:anywhere]">
          <strong>Reason:</strong> {profile.blockReason}
        </p>
      ) : null}
      {profile.status === "BLOCKED" && profile.wholesaleStatus === "APPROVED" ? (
        <p className="text-sm text-ink-700">
          The wholesale approval is kept on record while the customer is blocked.
        </p>
      ) : null}
      {profile.wholesaleReapplyAt ? (
        <p className="text-sm text-ink-700">
          Can reapply from <DateLabel value={profile.wholesaleReapplyAt} withTime />.
        </p>
      ) : profile.wholesaleStatus === "REVOKED" ? (
        <p className="text-sm text-ink-700">Reapplication is not allowed.</p>
      ) : null}
      {profile.pendingApplicationId ? (
        <Link
          to={applicationLink(profile.pendingApplicationId)}
          className={`${linkClass} inline-block text-sm`}
        >
          Review wholesale application
        </Link>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          className={buttonClass}
          type="button"
          onClick={() => open(accountAction)}
          disabled={submit.pending}
        >
          {actions[accountAction].label}
        </button>
        {accessAction ? (
          <button
            className={buttonClass}
            type="button"
            onClick={() => open(accessAction)}
            disabled={submit.pending}
          >
            {actions[accessAction].label}
          </button>
        ) : null}
      </div>
      {notice ? (
        <p role="status" className="text-sm font-medium text-green-800">
          {notice}
        </p>
      ) : null}
      {submit.error ? (
        <p role="alert" className="text-sm font-medium text-red-800">
          {submit.error}
        </p>
      ) : null}
      {intent ? (
        <form
          onSubmit={confirm}
          aria-label={actions[intent.action].label}
          aria-busy={submit.pending}
          className="space-y-3 border-t border-brand-sand bg-ink-50 p-3"
        >
          <h3 className="font-semibold">{actions[intent.action].label}</h3>
          <p className="text-sm text-ink-700">{actions[intent.action].description}</p>
          {stale && !submit.pending ? (
            <p role="status" className="text-sm font-semibold">
              The account changed. Choose the action again to confirm it against the
              current status.
            </p>
          ) : null}
          <label className="grid gap-1 text-sm font-medium">
            Reason (required)
            <textarea
              className={inputClass}
              value={reason}
              onChange={(event) => setReason(event.currentTarget.value)}
              rows={3}
              required
              maxLength={500}
              disabled={submit.pending || stale}
            />
          </label>
          {intent.action === "revoke" ? (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={allowReapply}
                onChange={(event) => setAllowReapply(event.currentTarget.checked)}
                disabled={submit.pending || stale}
                className="h-5 w-5 accent-green-700"
              />{" "}
              Allow the customer to reapply
            </label>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={submit.pending || stale || !reason.trim()}>
              {submit.pending ? "Saving…" : actions[intent.action].confirm}
            </Button>
            <button
              className={buttonClass}
              type="button"
              disabled={submit.pending}
              onClick={() => {
                setIntent(null);
                submit.setError(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}

export function CustomerProfile({ id }: { id: string }) {
  const profile = useQuery({
    ...privateQuery,
    queryKey: profileKey(id),
    queryFn: ({ signal }) => api<CustomerProfileResponse>(customerPath(id), { signal }),
  });
  const customer = profile.data;
  return (
    <div className="min-w-0 max-w-7xl space-y-5 text-ink-800">
      <header className="space-y-3">
        <Link to="/customers" className={`${linkClass} inline-block py-2 text-sm`}>
          Back to customers
        </Link>
        <PageHeading focus>{customer?.name ?? "Customer profile"}</PageHeading>
      </header>
      {profile.isPending ? (
        <p role="status" className="text-sm">
          Loading customer profile…
        </p>
      ) : null}
      {profile.isError ? (
        <LoadError error={profile.error} retry={() => void profile.refetch()} />
      ) : null}
      {customer ? (
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section
            aria-labelledby="customer-contact-heading"
            className="space-y-4 border-t border-brand-sand bg-white p-4 sm:p-5"
          >
            <h2 id="customer-contact-heading" className={sectionTitle}>
              Contact record
            </h2>
            <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <DetailItem label="Email">
                {customer.email}
                <span className="mt-1 block text-xs text-ink-600">
                  {customer.emailVerifiedAt ? "Verified" : "Not verified"}
                </span>
              </DetailItem>
              <DetailItem label="WhatsApp">
                {customer.whatsappNumber ?? "Not set"}
                <span className="mt-1 block">
                  <WhatsApp number={customer.whatsappNumber} />
                </span>
              </DetailItem>
              <DetailItem label="Joined">
                <DateLabel value={customer.createdAt} />
              </DetailItem>
              <DetailItem label="Last account change">
                <DateLabel value={customer.updatedAt} withTime />
              </DetailItem>
            </dl>
          </section>
          <CustomerActions profile={customer} />
          <CustomerNotes id={id} />
          <WholesaleHistory id={id} />
        </div>
      ) : null}
    </div>
  );
}
