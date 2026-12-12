import type {
  ApproveWholesaleBody,
  RejectWholesaleBody,
  WholesaleApplicationDetailResponse,
} from "@shopbns/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/Button";
import { api } from "../../lib/api";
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
  applicationKey,
  applicationPath,
  customerLink,
  isConflict,
  post,
  privateQuery,
  refreshCustomerState,
  useSingleSubmit,
} from "./customersApi";

const buyerTypes: Record<WholesaleApplicationDetailResponse["buyerType"], string> = {
  RETAIL_SHOP: "Retail shop",
  TEMPLE_OR_TRUST: "Temple or trust",
  EVENT_OR_BULK_GIFTING: "Event or bulk gifting",
  RESELLER: "Reseller",
  OTHER: "Other",
};
const orderValues: Record<
  NonNullable<WholesaleApplicationDetailResponse["expectedMonthlyOrderValue"]>,
  string
> = {
  UNDER_10000: "Under ₹10,000",
  FROM_10000_TO_50000: "₹10,000 to ₹50,000",
  ABOVE_50000: "Above ₹50,000",
};

type ReviewAction = "approve" | "reject";

function ApplicationDecision({
  application,
}: {
  application: WholesaleApplicationDetailResponse;
}) {
  const client = useQueryClient();
  const submit = useSingleSubmit();
  const [intent, setIntent] = useState<{ action: ReviewAction; version: number } | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState("");
  const { customer, status } = application;
  const pending = status === "REQUESTED";
  const canReview = pending && customer.wholesaleStatus === "REQUESTED";
  const stale = intent !== null && intent.version !== customer.version;
  const rejecting = intent?.action === "reject";

  function select(action: ReviewAction) {
    setIntent({ action, version: customer.version });
    setReason("");
    setNote("");
    submit.setError(null);
  }

  function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !intent ||
      stale ||
      !canReview ||
      (rejecting ? !reason.trim() : customer.status === "BLOCKED")
    )
      return;
    const input: ApproveWholesaleBody | RejectWholesaleBody = {
      expectedVersion: intent.version,
      ...(reason && rejecting ? { reason: reason.trim() } : {}),
      ...(note.trim() ? { internalNote: note.trim() } : {}),
    };
    void submit.run(async () => {
      try {
        const updated = await post<WholesaleApplicationDetailResponse>(
          `${applicationPath(application.id)}/${intent.action}`,
          input,
        );
        const key = applicationKey(application.id);
        await client.cancelQueries({ queryKey: key, exact: true });
        if (client.getQueryState(key)) client.setQueryData(key, updated);
        refreshCustomerState(client);
        setIntent(null);
        setNotice(rejecting ? "Application rejected." : "Application approved.");
      } catch (error) {
        if (isConflict(error)) refreshCustomerState(client);
        throw error;
      }
    });
  }

  return (
    <section
      aria-labelledby="wholesale-decision-heading"
      className="min-w-0 space-y-4 border-t-2 border-green-700 bg-white p-4 sm:p-5"
    >
      <h2 id="wholesale-decision-heading" className={sectionTitle}>
        Application decision
      </h2>
      <RecordStatus status={status} />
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
      {!pending ? (
        <dl className="space-y-4">
          {application.reviewedAt ? (
            <DetailItem label="Reviewed">
              <DateLabel value={application.reviewedAt} withTime />
            </DetailItem>
          ) : null}
          {application.reviewedByAdminId ? (
            <DetailItem label="Reviewed by">
              Admin {application.reviewedByAdminId}
            </DetailItem>
          ) : null}
          {application.decisionReason ? (
            <DetailItem label="Decision reason">
              <span className="whitespace-pre-wrap">{application.decisionReason}</span>
            </DetailItem>
          ) : null}
        </dl>
      ) : !canReview ? (
        <p className="text-sm text-ink-700">
          The customer no longer has a pending wholesale status. Check the customer
          profile before reviewing this application.
        </p>
      ) : (
        <>
          {customer.status === "BLOCKED" ? (
            <p className="text-sm text-ink-700">
              This customer is blocked. Unblock the account before approving this
              application.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClass}
              onClick={() => select("approve")}
              disabled={customer.status === "BLOCKED" || submit.pending}
            >
              Approve application
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={() => select("reject")}
              disabled={submit.pending}
            >
              Reject application
            </button>
          </div>
          {intent ? (
            <form
              aria-label={
                rejecting
                  ? "Reject wholesale application"
                  : "Approve wholesale application"
              }
              aria-busy={submit.pending}
              onSubmit={decide}
              className="space-y-3 border-t border-brand-sand bg-ink-50 p-3"
            >
              <h3 className="font-semibold">
                {rejecting
                  ? "Reject wholesale application"
                  : "Approve wholesale application"}
              </h3>
              <p className="text-sm text-ink-700">
                {rejecting
                  ? "The customer can reapply after 30 days."
                  : "Approval grants wholesale permission to this customer."}
              </p>
              {stale && !submit.pending ? (
                <p role="status" className="text-sm font-semibold">
                  The account changed. Choose the decision again after reviewing the
                  current status.
                </p>
              ) : null}
              {rejecting ? (
                <label className="grid gap-1 text-sm font-medium">
                  Rejection reason (required)
                  <textarea
                    value={reason}
                    onChange={(event) => setReason(event.currentTarget.value)}
                    rows={3}
                    required
                    maxLength={500}
                    className={inputClass}
                    disabled={submit.pending || stale}
                  />
                </label>
              ) : null}
              <label className="grid gap-1 text-sm font-medium">
                Internal note (optional)
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.currentTarget.value)}
                  rows={3}
                  maxLength={2000}
                  className={inputClass}
                  disabled={submit.pending || stale}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={
                    submit.pending ||
                    stale ||
                    (rejecting ? !reason.trim() : customer.status === "BLOCKED")
                  }
                >
                  {submit.pending
                    ? "Saving…"
                    : rejecting
                      ? "Confirm rejection"
                      : "Confirm approval"}
                </Button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    setIntent(null);
                    submit.setError(null);
                  }}
                  disabled={submit.pending}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : null}
        </>
      )}
    </section>
  );
}

export function ApplicationReview({ id, queueLink }: { id: string; queueLink: string }) {
  const query = useQuery({
    ...privateQuery,
    queryKey: applicationKey(id),
    queryFn: ({ signal }) =>
      api<WholesaleApplicationDetailResponse>(applicationPath(id), { signal }),
  });
  const application = query.data;

  return (
    <div className="min-w-0 max-w-7xl space-y-5 text-ink-800">
      <header className="space-y-3">
        <Link to={queueLink} className={`${linkClass} inline-block py-2 text-sm`}>
          Back to applications
        </Link>
        <PageHeading focus>
          {application?.businessName ?? "Wholesale application"}
        </PageHeading>
        {application ? (
          <p className="text-sm text-ink-700">
            Applied <DateLabel value={application.createdAt} withTime />
          </p>
        ) : null}
      </header>
      {query.isPending ? (
        <p role="status" className="text-sm">
          Loading application…
        </p>
      ) : null}
      {query.isError ? (
        <LoadError error={query.error} retry={() => void query.refetch()} />
      ) : null}
      {application ? (
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-5">
            <section
              aria-labelledby="applicant-heading"
              className="space-y-4 border-t border-brand-sand bg-white p-4 sm:p-5"
            >
              <h2 id="applicant-heading" className={sectionTitle}>
                Applicant
              </h2>
              <dl className="grid gap-4 sm:grid-cols-2">
                <DetailItem label="Customer">
                  <Link className={linkClass} to={customerLink(application.customer.id)}>
                    {application.customer.name}
                  </Link>
                </DetailItem>
                <DetailItem label="Account">
                  <RecordStatus status={application.customer.status} />
                </DetailItem>
                <DetailItem label="Email">
                  {application.customer.email}
                  <span className="mt-1 block text-xs text-ink-600">
                    {application.customer.emailVerifiedAt ? "Verified" : "Not verified"}
                  </span>
                </DetailItem>
                <DetailItem label="WhatsApp">
                  {application.customer.whatsappNumber ?? "Not set"}
                  <span className="mt-1 block">
                    <WhatsApp number={application.customer.whatsappNumber} />
                  </span>
                </DetailItem>
              </dl>
            </section>
            <section
              aria-labelledby="business-heading"
              className="space-y-4 border-t border-brand-sand bg-white p-4 sm:p-5"
            >
              <h2 id="business-heading" className={sectionTitle}>
                Business details
              </h2>
              <dl className="grid gap-4 sm:grid-cols-2">
                <DetailItem label="Location">
                  {application.city}, {application.state}
                </DetailItem>
                <DetailItem label="Buyer type">
                  {buyerTypes[application.buyerType]}
                </DetailItem>
                <DetailItem label="Categories of interest">
                  {application.categoriesInterested.join(", ") || "Not provided"}
                </DetailItem>
                <DetailItem label="Expected monthly order value">
                  {application.expectedMonthlyOrderValue
                    ? orderValues[application.expectedMonthlyOrderValue]
                    : "Not provided"}
                </DetailItem>
                <DetailItem label="GST number">
                  {application.gstNumber ?? "Not provided"}
                </DetailItem>
                <div className="sm:col-span-2">
                  <DetailItem label="Applicant's note">
                    <span className="whitespace-pre-wrap">
                      {application.applicantNote ?? "No note"}
                    </span>
                  </DetailItem>
                </div>
              </dl>
            </section>
          </div>
          <ApplicationDecision application={application} />
        </div>
      ) : null}
    </div>
  );
}
