import { InternalServerErrorException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  CustomerProfileResponse,
  CustomerSummaryResponse,
  WholesaleApplicationDetailResponse,
  WholesaleApplicationSummaryResponse,
} from "@shopbns/types";
import type { ZodType } from "zod";

export const customerSummarySelect = {
  id: true,
  name: true,
  email: true,
  whatsappNumber: true,
  status: true,
  wholesaleStatus: true,
  createdAt: true,
} as const satisfies Prisma.CustomerSelect;

export const customerProfileSelect = {
  ...customerSummarySelect,
  emailVerifiedAt: true,
  blockedAt: true,
  blockReason: true,
  wholesaleReapplyAt: true,
  version: true,
  updatedAt: true,
  wholesaleApplications: {
    where: { status: "REQUESTED" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
    take: 1,
  },
} satisfies Prisma.CustomerSelect;

export const customerNoteSelect = {
  id: true,
  authorAdminId: true,
  body: true,
  createdAt: true,
} as const satisfies Prisma.CustomerNoteSelect;

export const applicationSummarySelect = {
  id: true,
  customer: { select: { id: true, name: true, status: true, wholesaleStatus: true } },
  businessName: true,
  city: true,
  state: true,
  status: true,
  createdAt: true,
} as const satisfies Prisma.WholesaleApplicationSelect;

export const applicationDetailSelect = {
  ...applicationSummarySelect,
  customer: {
    select: { ...customerSummarySelect, emailVerifiedAt: true, version: true },
  },
  buyerType: true,
  categoriesInterested: true,
  expectedMonthlyOrderValue: true,
  gstNumber: true,
  applicantNote: true,
  reviewedAt: true,
  reviewedByAdminId: true,
  decisionReason: true,
} as const satisfies Prisma.WholesaleApplicationSelect;

export const missingPriceSelect = {
  id: true,
  sku: true,
  wholesaleMinQty: true,
  product: { select: { id: true, name: true, slug: true, status: true } },
} as const satisfies Prisma.ProductVariantSelect;

export function respond<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new InternalServerErrorException(
      "A customer or wholesale record could not be returned.",
    );
  }
  return result.data;
}

export function customerSummary(
  row: Prisma.CustomerGetPayload<{ select: typeof customerSummarySelect }>,
) {
  return respond(CustomerSummaryResponse, {
    ...row,
    createdAt: row.createdAt.toISOString(),
  });
}

export function customerProfile(
  row: Prisma.CustomerGetPayload<{ select: typeof customerProfileSelect }>,
) {
  return respond(CustomerProfileResponse, {
    ...customerSummary(row),
    emailVerifiedAt: row.emailVerifiedAt?.toISOString() ?? null,
    blockedAt: row.blockedAt?.toISOString() ?? null,
    blockReason: row.blockReason,
    wholesaleReapplyAt: row.wholesaleReapplyAt?.toISOString() ?? null,
    pendingApplicationId: row.wholesaleApplications[0]?.id ?? null,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  });
}

export function applicationSummary(
  row: Prisma.WholesaleApplicationGetPayload<{ select: typeof applicationSummarySelect }>,
) {
  return respond(WholesaleApplicationSummaryResponse, {
    ...row,
    createdAt: row.createdAt.toISOString(),
  });
}

export function applicationDetail(
  row: Prisma.WholesaleApplicationGetPayload<{ select: typeof applicationDetailSelect }>,
) {
  return respond(WholesaleApplicationDetailResponse, {
    ...row,
    customer: {
      ...customerSummary(row.customer),
      emailVerifiedAt: row.customer.emailVerifiedAt?.toISOString() ?? null,
      version: row.customer.version,
    },
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
  });
}
