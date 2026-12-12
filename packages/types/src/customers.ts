import { z } from "zod";

export const CustomerStatusSchema = z.enum(["ACTIVE", "BLOCKED"]);
export type CustomerStatus = z.infer<typeof CustomerStatusSchema>;

export const WholesaleStatusSchema = z.enum([
  "NONE",
  "REQUESTED",
  "APPROVED",
  "REJECTED",
  "REVOKED",
]);
export type WholesaleStatus = z.infer<typeof WholesaleStatusSchema>;

export const WholesaleApplicationStatusSchema = z.enum([
  "REQUESTED",
  "APPROVED",
  "REJECTED",
]);
export type WholesaleApplicationStatus = z.infer<typeof WholesaleApplicationStatusSchema>;

const buyerType = z.enum([
  "RETAIL_SHOP",
  "TEMPLE_OR_TRUST",
  "EVENT_OR_BULK_GIFTING",
  "RESELLER",
  "OTHER",
]);
const monthlyOrderValue = z.enum(["UNDER_10000", "FROM_10000_TO_50000", "ABOVE_50000"]);
const timestamp = z.string().datetime();
const version = z.number().int().min(1).max(2_147_483_647);
const nonBlankText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !value.includes("\u0000"), "Invalid text.");
const reason = nonBlankText(500);
const note = nonBlankText(2000);

export const CustomerRecordId = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
export const CustomerPageQuery = z
  .object({
    page: z
      .string()
      .regex(/^[1-9]\d{0,4}$/)
      .optional(),
    limit: z
      .string()
      .regex(/^(?:[1-9]\d?|100)$/)
      .optional(),
  })
  .strict();
export type CustomerPageQuery = z.infer<typeof CustomerPageQuery>;

const customerFilters = {
  status: CustomerStatusSchema.optional(),
  wholesaleStatus: WholesaleStatusSchema.optional(),
};
export const CustomerListQuery = CustomerPageQuery.extend(customerFilters);
export type CustomerListQuery = z.infer<typeof CustomerListQuery>;

// Search uses a body so names, emails and phone numbers aren't written to URL logs.
export const CustomerSearchBody = z
  .object({
    ...customerFilters,
    q: nonBlankText(254),
    page: z.number().int().min(1).max(99_999).optional(),
    limit: z.number().int().min(1).max(100).optional(),
  })
  .strict();
export type CustomerSearchBody = z.infer<typeof CustomerSearchBody>;

export const CreateCustomerBody = z
  .object({
    name: nonBlankText(120),
    email: z.string().trim().email().max(254).toLowerCase(),
    whatsappNumber: z
      .string()
      .trim()
      .regex(/^\+91[6-9]\d{9}$/, "Enter an Indian mobile number in +91 format.")
      .optional(),
  })
  .strict();
export type CreateCustomerBody = z.infer<typeof CreateCustomerBody>;

export const AddCustomerNoteBody = z.object({ body: note }).strict();
export type AddCustomerNoteBody = z.infer<typeof AddCustomerNoteBody>;

export const CustomerReasonBody = z.object({ expectedVersion: version, reason }).strict();
export type CustomerReasonBody = z.infer<typeof CustomerReasonBody>;

export const RevokeWholesaleBody = CustomerReasonBody.extend({
  allowReapply: z.boolean().optional(),
});
export type RevokeWholesaleBody = z.infer<typeof RevokeWholesaleBody>;

export const WholesaleApplicationListQuery = CustomerPageQuery.extend({
  status: WholesaleApplicationStatusSchema.or(z.literal("ALL")).optional(),
});
export type WholesaleApplicationListQuery = z.infer<typeof WholesaleApplicationListQuery>;

export const ApproveWholesaleBody = z
  .object({ expectedVersion: version, internalNote: note.optional() })
  .strict();
export type ApproveWholesaleBody = z.infer<typeof ApproveWholesaleBody>;

export const RejectWholesaleBody = CustomerReasonBody.extend({
  internalNote: note.optional(),
});
export type RejectWholesaleBody = z.infer<typeof RejectWholesaleBody>;

const page = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int().positive(),
    limit: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
  });
export type CustomerPage<T> = { items: T[]; page: number; limit: number; total: number };

export const CustomerSummaryResponse = z.object({
  id: CustomerRecordId,
  name: z.string(),
  email: z.string(),
  whatsappNumber: z.string().nullable(),
  status: CustomerStatusSchema,
  wholesaleStatus: WholesaleStatusSchema,
  createdAt: timestamp,
});
export type CustomerSummaryResponse = z.infer<typeof CustomerSummaryResponse>;
export const CustomerListResponse = page(CustomerSummaryResponse);

export const CustomerProfileResponse = CustomerSummaryResponse.extend({
  emailVerifiedAt: timestamp.nullable(),
  blockedAt: timestamp.nullable(),
  blockReason: z.string().nullable(),
  wholesaleReapplyAt: timestamp.nullable(),
  pendingApplicationId: CustomerRecordId.nullable(),
  version,
  updatedAt: timestamp,
});
export type CustomerProfileResponse = z.infer<typeof CustomerProfileResponse>;

export const CustomerNoteResponse = z.object({
  id: CustomerRecordId,
  body: z.string(),
  authorAdminId: z.string(),
  createdAt: timestamp,
});
export type CustomerNoteResponse = z.infer<typeof CustomerNoteResponse>;
export const CustomerNotesResponse = page(CustomerNoteResponse);

export const WholesaleHistoryMetadata = z.object({
  previousStatus: WholesaleStatusSchema,
  status: WholesaleStatusSchema,
  reason: z.string(),
  reapplyAt: timestamp.nullable(),
  applicationId: CustomerRecordId.nullable(),
});
export const WholesaleHistoryEvent = WholesaleHistoryMetadata.extend({
  id: CustomerRecordId,
  action: z.enum([
    "WHOLESALE_GRANTED",
    "WHOLESALE_APPROVED",
    "WHOLESALE_REJECTED",
    "WHOLESALE_REVOKED",
  ]),
  actorAdminId: z.string().nullable(),
  createdAt: timestamp,
});
export type WholesaleHistoryEvent = z.infer<typeof WholesaleHistoryEvent>;
export const WholesaleHistoryResponse = page(WholesaleHistoryEvent);

export const WholesaleApplicationSummaryResponse = z.object({
  id: CustomerRecordId,
  customer: CustomerSummaryResponse.pick({
    id: true,
    name: true,
    status: true,
    wholesaleStatus: true,
  }),
  businessName: z.string(),
  city: z.string(),
  state: z.string(),
  status: WholesaleApplicationStatusSchema,
  createdAt: timestamp,
});
export type WholesaleApplicationSummaryResponse = z.infer<
  typeof WholesaleApplicationSummaryResponse
>;
export const WholesaleApplicationListResponse = page(WholesaleApplicationSummaryResponse);

export const WholesaleApplicationDetailResponse =
  WholesaleApplicationSummaryResponse.extend({
    customer: CustomerSummaryResponse.extend({
      emailVerifiedAt: timestamp.nullable(),
      version,
    }),
    buyerType,
    categoriesInterested: z.array(z.string()),
    expectedMonthlyOrderValue: monthlyOrderValue.nullable(),
    gstNumber: z.string().nullable(),
    applicantNote: z.string().nullable(),
    reviewedAt: timestamp.nullable(),
    reviewedByAdminId: z.string().nullable(),
    decisionReason: z.string().nullable(),
  });
export type WholesaleApplicationDetailResponse = z.infer<
  typeof WholesaleApplicationDetailResponse
>;

export const WholesaleProgramResponse = z.object({
  wholesaleProgramEnabled: z.boolean(),
  wholesaleApplyLinkVisible: z.boolean(),
});
export type WholesaleProgramResponse = z.infer<typeof WholesaleProgramResponse>;

export const MissingWholesalePriceRow = z.object({
  id: CustomerRecordId,
  sku: z.string(),
  wholesaleMinQty: z.number().int().positive(),
  product: z.object({
    id: CustomerRecordId,
    name: z.string(),
    slug: z.string(),
    status: z.enum(["DRAFT", "PUBLISHED"]),
  }),
});
export type MissingWholesalePriceRow = z.infer<typeof MissingWholesalePriceRow>;
export const MissingWholesalePricesResponse = page(MissingWholesalePriceRow);
