import {
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  INVENTORY_CSV_MAX_BYTES,
  INVENTORY_MAX_QUANTITY,
  type InventoryAdjustBody,
  type InventoryAdjustmentDto,
  type InventoryCsvApplyBody,
  type InventoryCsvApplyDto,
  type InventoryCsvPreviewBody,
  type InventoryCsvPreviewDto,
  type InventoryHistoryDto,
  type InventoryHistoryQuery,
  type InventoryItemDto,
  type InventoryListQuery,
} from "@shopbns/types";
import { AuditService } from "../audit/audit.service";
import { EnvService } from "../core/config/env.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { markSearchProducts } from "../search/search-outbox";
import { parseInventoryCsv, type InventoryCsvRow } from "./inventory-csv";
import {
  csvStockFingerprint,
  makePreviewToken,
  verifyPreviewToken,
} from "./inventory-preview-token";
import {
  adjustOnHand,
  applyCsvStock,
  findInventory,
  listInventory,
  listMovements,
  loadCsvStock,
  toInventoryItem,
  toMovement,
  type CsvStockChange,
  type CsvStockRow,
} from "./inventory.repository";

const ADMIN = "ADMIN";

function stockNotFound() {
  return new NotFoundException({
    code: "INVENTORY_NOT_FOUND",
    message: "This variant has no inventory record.",
  });
}

function stockChanged() {
  return new ConflictException({
    code: "INVENTORY_CHANGED",
    message:
      "Stock changed since it was last loaded. Reload stock before confirming again.",
  });
}

function previewStale() {
  return new ConflictException({
    code: "INVENTORY_PREVIEW_STALE",
    message:
      "This preview is no longer current. Preview the CSV again before applying it.",
  });
}

function checkCsvSize(csv: string) {
  if (Buffer.byteLength(csv, "utf8") > INVENTORY_CSV_MAX_BYTES) {
    throw new PayloadTooLargeException({
      code: "INVENTORY_CSV_TOO_LARGE",
      message: `The CSV must be ${INVENTORY_CSV_MAX_BYTES / 1024} KB or smaller.`,
    });
  }
}

function evaluateCsv(requested: InventoryCsvRow[], stock: CsvStockRow[]) {
  const bySku = new Map(stock.map((row) => [row.sku, row]));
  const rows: InventoryCsvPreviewDto["rows"] = [];
  const errors: InventoryCsvPreviewDto["errors"] = [];
  const changes: CsvStockChange[] = [];
  for (const row of requested) {
    const current = bySku.get(row.sku);
    if (!current) {
      errors.push({
        line: row.line,
        code: "UNKNOWN_SKU",
        message: "No inventory record matches this SKU.",
      });
    } else if (row.onHand < current.held) {
      errors.push({
        line: row.line,
        code: "BELOW_HELD",
        message: "On-hand stock cannot be less than held stock.",
      });
    } else if (
      row.onHand !== current.onHand &&
      current.version >= INVENTORY_MAX_QUANTITY
    ) {
      errors.push({
        line: row.line,
        code: "VERSION_LIMIT",
        message: "This inventory record has reached its adjustment limit.",
      });
    } else {
      const delta = row.onHand - current.onHand;
      rows.push({
        line: row.line,
        sku: current.sku,
        previousOnHand: current.onHand,
        held: current.held,
        delta,
        finalOnHand: row.onHand,
      });
      if (delta !== 0) changes.push({ stock: current, finalOnHand: row.onHand });
    }
  }
  return { rows, errors, changes };
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly env: EnvService,
  ) {}

  list(query: InventoryListQuery) {
    return listInventory(this.prisma, query);
  }

  async get(variantId: string): Promise<InventoryItemDto> {
    const row = await findInventory(this.prisma, variantId);
    if (!row) throw stockNotFound();
    return toInventoryItem(row);
  }

  async history(
    variantId: string,
    query: InventoryHistoryQuery,
  ): Promise<InventoryHistoryDto> {
    const record = await this.prisma.inventory.findUnique({
      where: { variantId },
      select: { variantId: true },
    });
    if (!record) throw stockNotFound();
    return listMovements(this.prisma, variantId, query);
  }

  adjust(
    variantId: string,
    input: InventoryAdjustBody,
    adminId: string,
  ): Promise<InventoryAdjustmentDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await findInventory(tx, variantId);
      if (!before) throw stockNotFound();
      if (input.expectedVersion !== undefined && input.expectedVersion !== before.version)
        throw stockChanged();
      const finalOnHand = before.onHand + input.delta;
      if (finalOnHand < before.held) {
        throw new ConflictException({
          code: "INSUFFICIENT_STOCK",
          message: "On-hand stock cannot be less than held stock.",
        });
      }
      if (
        finalOnHand > INVENTORY_MAX_QUANTITY ||
        before.version >= INVENTORY_MAX_QUANTITY
      ) {
        throw new ConflictException({
          code: "INVENTORY_LIMIT",
          message: "This adjustment would exceed the inventory limit.",
        });
      }
      const updated = await adjustOnHand(tx, before, input.delta);
      if (!updated) throw stockChanged();
      const movement = await tx.stockMovement.create({
        data: {
          variantId,
          previousOnHand: before.onHand,
          delta: input.delta,
          finalOnHand: updated.onHand,
          reason: input.reason,
          note: input.note || null,
          actorType: ADMIN,
          actorId: adminId,
          createdAt: updated.updatedAt,
        },
        select: {
          id: true,
          variantId: true,
          previousOnHand: true,
          delta: true,
          finalOnHand: true,
          reason: true,
          note: true,
          actorType: true,
          actorId: true,
          createdAt: true,
        },
      });
      await this.audit.write(
        {
          actorType: ADMIN,
          actorId: adminId,
          action: "INVENTORY_ADJUSTED",
          entityType: "Inventory",
          entityId: variantId,
          metadata: {
            movementId: movement.id,
            reason: movement.reason,
            previousOnHand: movement.previousOnHand,
            delta: movement.delta,
            finalOnHand: movement.finalOnHand,
          },
        },
        tx,
      );
      await markSearchProducts(tx, [before.productId]);
      return {
        item: toInventoryItem({ ...before, ...updated }),
        movement: toMovement(movement),
      };
    });
  }

  async previewCsv(
    { csv }: InventoryCsvPreviewBody,
    adminId: string,
  ): Promise<InventoryCsvPreviewDto> {
    checkCsvSize(csv);
    const parsed = parseInventoryCsv(csv);
    const stock = await loadCsvStock(
      this.prisma,
      parsed.rows.map(({ sku }) => sku),
    );
    const { rows, errors, changes } = evaluateCsv(parsed.rows, stock);
    const allErrors = [...parsed.errors, ...errors].sort(
      (left, right) => left.line - right.line,
    );
    const proof =
      allErrors.length || !changes.length
        ? { previewToken: null, expiresAt: null }
        : makePreviewToken(this.env.sessionSecret, adminId, csv, stock);
    return { ...proof, rows, errors: allErrors, changedCount: changes.length };
  }

  async applyCsv(
    { csv, previewToken }: InventoryCsvApplyBody,
    adminId: string,
  ): Promise<InventoryCsvApplyDto> {
    checkCsvSize(csv);
    const key = this.env.sessionSecret;
    const proof = verifyPreviewToken(key, adminId, csv, previewToken);
    if (!proof) throw previewStale();
    const parsed = parseInventoryCsv(csv);
    if (parsed.errors.length) throw previewStale();
    return this.prisma.$transaction(async (tx) => {
      // Lock even unchanged rows: every row is part of what the admin confirmed.
      const stock = await loadCsvStock(
        tx,
        parsed.rows.map(({ sku }) => sku),
        true,
      );
      if (
        Date.now() >= proof.expiry ||
        csvStockFingerprint(key, stock) !== proof.fingerprint
      )
        throw previewStale();
      const { errors, changes } = evaluateCsv(parsed.rows, stock);
      if (errors.length || !changes.length) throw previewStale();
      const changedCount = await applyCsvStock(tx, changes);
      if (changedCount !== changes.length) throw previewStale();
      const movements = await tx.stockMovement.createManyAndReturn({
        data: changes.map<Prisma.StockMovementCreateManyInput>(
          ({ stock: previous, finalOnHand }) => ({
            variantId: previous.variantId,
            previousOnHand: previous.onHand,
            delta: finalOnHand - previous.onHand,
            finalOnHand,
            reason: "COUNTED",
            actorType: ADMIN,
            actorId: adminId,
          }),
        ),
        select: { id: true },
      });
      await this.audit.write(
        {
          actorType: ADMIN,
          actorId: adminId,
          action: "INVENTORY_CSV_APPLIED",
          entityType: "Inventory",
          metadata: { changedCount, movementIds: movements.map(({ id }) => id) },
        },
        tx,
      );
      await markSearchProducts(
        tx,
        [...new Set(changes.map(({ stock }) => stock.productId))].sort(),
      );
      return { changedCount };
    });
  }
}
