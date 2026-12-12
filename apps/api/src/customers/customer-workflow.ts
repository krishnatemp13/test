import { ConflictException } from "@nestjs/common";
import type { CustomerStatus, WholesaleStatus } from "@shopbns/types";

export const customerStateSelect = {
  id: true,
  status: true,
  wholesaleStatus: true,
  version: true,
} as const;

type CustomerState = {
  status: CustomerStatus;
  wholesaleStatus: WholesaleStatus;
  version: number;
};

export function customerConflict(code: string, message: string, state: CustomerState) {
  return new ConflictException({
    code,
    message,
    details: {
      status: state.status,
      wholesaleStatus: state.wholesaleStatus,
      version: state.version,
    },
  });
}

const wholesaleTransitions = {
  WHOLESALE_GRANTED: { from: "NONE", to: "APPROVED" },
  WHOLESALE_APPROVED: { from: "REQUESTED", to: "APPROVED" },
  WHOLESALE_REJECTED: { from: "REQUESTED", to: "REJECTED" },
  WHOLESALE_REVOKED: { from: "APPROVED", to: "REVOKED" },
} as const satisfies Record<string, { from: WholesaleStatus; to: WholesaleStatus }>;

export type WholesaleAction = keyof typeof wholesaleTransitions;
export const wholesaleActions = Object.keys(wholesaleTransitions) as WholesaleAction[];
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function wholesaleTransition(
  state: CustomerState,
  action: WholesaleAction,
  now: Date,
  allowReapply = false,
) {
  const { from, to } = wholesaleTransitions[action];
  if (state.wholesaleStatus !== from) {
    throw customerConflict(
      "INVALID_WHOLESALE_TRANSITION",
      "This action is no longer available for the customer's wholesale status.",
      state,
    );
  }
  if (to === "APPROVED" && state.status === "BLOCKED") {
    throw customerConflict(
      "CUSTOMER_BLOCKED",
      "Unblock the customer before giving them wholesale access.",
      state,
    );
  }

  const wholesaleReapplyAt =
    action === "WHOLESALE_REJECTED"
      ? new Date(now.getTime() + THIRTY_DAYS_MS)
      : action === "WHOLESALE_REVOKED" && allowReapply
        ? now
        : null;
  return { wholesaleStatus: to, wholesaleReapplyAt };
}
