import { z } from "zod";

export const INVENTORY_MAX_QUANTITY = 2_147_483_647;
export const INVENTORY_MAX_SKU_LENGTH = 128;
export const INVENTORY_MAX_NOTE_LENGTH = 500;
export const INVENTORY_MAX_SEARCH_LENGTH = 120;
export const INVENTORY_CSV_MAX_BYTES = 16 * 1024;
export const INVENTORY_CSV_MAX_ROWS = 200;

export const InventoryManualReasons = [
  "RECEIVED",
  "DAMAGED",
  "COUNTED",
  "RETURNED",
  "OTHER",
] as const;
export type InventoryManualReason = (typeof InventoryManualReasons)[number];
export type InventoryMovementReason = InventoryManualReason | "ORDER" | "CANCEL";
export type InventoryStockStatus = "IN_STOCK" | "LOW_STOCK" | "SOLD_OUT";

export function inventoryStockStatus(
  available: number,
  lowStockLevel: number,
): InventoryStockStatus {
  if (available <= 0) return "SOLD_OUT";
  return available <= lowStockLevel ? "LOW_STOCK" : "IN_STOCK";
}

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const page = {
  cursor: id.optional(),
  pageSize: z
    .string()
    .regex(/^(?:[1-9][0-9]?|100)$/)
    .optional(),
};
const noNul = (text: string) => !text.includes("\0");

export const InventoryListQuery = z
  .object({
    ...page,
    q: z.string().trim().min(1).max(INVENTORY_MAX_SEARCH_LENGTH).refine(noNul).optional(),
    status: z.enum(["IN_STOCK", "LOW_STOCK", "SOLD_OUT"]).optional(),
  })
  .strict();
export type InventoryListQuery = z.infer<typeof InventoryListQuery>;

export const InventoryVariantParams = z.object({ variantId: id }).strict();
export type InventoryVariantParams = z.infer<typeof InventoryVariantParams>;

export const InventoryHistoryQuery = z.object(page).strict();
export type InventoryHistoryQuery = z.infer<typeof InventoryHistoryQuery>;

export const InventoryAdjustBody = z
  .object({
    delta: z
      .number()
      .int()
      .min(-INVENTORY_MAX_QUANTITY)
      .max(INVENTORY_MAX_QUANTITY)
      .refine((value) => value !== 0),
    reason: z.enum(InventoryManualReasons),
    note: z.string().trim().max(INVENTORY_MAX_NOTE_LENGTH).refine(noNul).optional(),
    expectedVersion: z.number().int().min(1).max(INVENTORY_MAX_QUANTITY).optional(),
  })
  .strict();
export type InventoryAdjustBody = z.infer<typeof InventoryAdjustBody>;

// The API also checks UTF-8 byte length; Zod's string length is in UTF-16 code units.
export const InventoryCsvPreviewBody = z
  .object({ csv: z.string().min(1).max(INVENTORY_CSV_MAX_BYTES) })
  .strict();
export type InventoryCsvPreviewBody = z.infer<typeof InventoryCsvPreviewBody>;

export const InventoryCsvApplyBody = InventoryCsvPreviewBody.extend({
  previewToken: z.string().regex(/^\d{13}\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/),
}).strict();
export type InventoryCsvApplyBody = z.infer<typeof InventoryCsvApplyBody>;

export interface InventoryItemDto {
  variantId: string;
  variantStatus: "ACTIVE" | "ARCHIVED";
  sku: string;
  options: Record<string, string>;
  productId: string;
  productName: string;
  onHand: number;
  held: number;
  available: number;
  lowStockLevel: number;
  stockStatus: InventoryStockStatus;
  version: number;
  updatedAt: string;
}

export interface InventoryListDto {
  items: InventoryItemDto[];
  nextCursor: string | null;
}

export interface InventoryMovementDto {
  id: string;
  variantId: string;
  previousOnHand: number;
  delta: number;
  finalOnHand: number;
  reason: InventoryMovementReason;
  note: string | null;
  actorType: string;
  actorId: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface InventoryHistoryDto {
  movements: InventoryMovementDto[];
  nextCursor: string | null;
}

export interface InventoryAdjustmentDto {
  item: InventoryItemDto;
  movement: InventoryMovementDto;
}

export interface InventoryCsvDiffDto {
  line: number;
  sku: string;
  previousOnHand: number;
  held: number;
  delta: number;
  finalOnHand: number;
}

export type InventoryCsvErrorCode =
  | "INVALID_HEADER"
  | "NO_DATA_ROWS"
  | "TOO_MANY_ROWS"
  | "MALFORMED_CSV"
  | "INVALID_COLUMNS"
  | "INVALID_SKU"
  | "INVALID_QUANTITY"
  | "DUPLICATE_SKU"
  | "UNKNOWN_SKU"
  | "BELOW_HELD"
  | "VERSION_LIMIT";

export interface InventoryCsvRowErrorDto {
  line: number;
  code: InventoryCsvErrorCode;
  message: string;
}

export interface InventoryCsvPreviewDto {
  rows: InventoryCsvDiffDto[];
  errors: InventoryCsvRowErrorDto[];
  changedCount: number;
  previewToken: string | null;
  expiresAt: string | null;
}

export interface InventoryCsvApplyDto {
  changedCount: number;
}
