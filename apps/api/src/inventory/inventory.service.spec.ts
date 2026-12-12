import { INVENTORY_CSV_MAX_BYTES } from "@shopbns/types";
import type { AuditService } from "../audit/audit.service";
import type { EnvService } from "../core/config/env.service";
import type { PrismaService } from "../core/prisma/prisma.service";
import { markSearchProducts } from "../search/search-outbox";
import { InventoryService } from "./inventory.service";

jest.mock("../search/search-outbox", () => ({ markSearchProducts: jest.fn() }));

const actorId = "admin-1";
const base = {
  variantId: "v1",
  variantStatus: "ACTIVE",
  productId: "p1",
  productName: "Brass bell",
  sku: "TEST-SKU",
  options: { Size: "3" },
  onHand: 5,
  held: 2,
  lowStockLevel: 5,
  version: 3,
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};
const other = { ...base, variantId: "v2", sku: "OTHER-SKU", onHand: 8 };
const csv = "sku,onHand\nTEST-SKU,7\nOTHER-SKU,8";

function testService() {
  const tx = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    stockMovement: { create: jest.fn(), createManyAndReturn: jest.fn() },
  };
  const db = {
    $queryRaw: jest.fn(),
    $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const audit = { write: jest.fn() };
  const service = new InventoryService(
    db as unknown as PrismaService,
    audit as unknown as AuditService,
    { sessionSecret: "test-secret" } as EnvService,
  );
  return { service, db, tx, audit };
}

beforeEach(() => jest.clearAllMocks());

describe("stock adjustment", () => {
  it("records the before, delta and final values and writes audit and search in the transaction", async () => {
    const { service, tx, audit } = testService();
    tx.$queryRaw
      .mockResolvedValueOnce([base])
      .mockResolvedValueOnce([{ onHand: 9, version: 4, updatedAt: base.updatedAt }]);
    tx.stockMovement.create.mockImplementation(async ({ data }) => ({
      ...data,
      id: "m1",
    }));

    const result = await service.adjust(
      "v1",
      { delta: 4, reason: "RECEIVED", expectedVersion: 3, note: "Stockroom" },
      actorId,
    );
    expect(result.item).toMatchObject({
      onHand: 9,
      available: 7,
      version: 4,
      stockStatus: "IN_STOCK",
    });
    expect(result.movement).toMatchObject({
      previousOnHand: 5,
      delta: 4,
      finalOnHand: 9,
      actorId,
    });
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "INVENTORY_ADJUSTED",
        metadata: {
          movementId: "m1",
          reason: "RECEIVED",
          previousOnHand: 5,
          delta: 4,
          finalOnHand: 9,
        },
      }),
      tx,
    );
    expect(markSearchProducts).toHaveBeenCalledWith(tx, ["p1"]);
  });

  it("does not write a movement when stock is below held or the conditional write loses a race", async () => {
    const { service, tx, audit } = testService();
    tx.$queryRaw.mockResolvedValueOnce([base]);
    await expect(
      service.adjust("v1", { delta: -4, reason: "DAMAGED" }, actorId),
    ).rejects.toMatchObject({ response: { code: "INSUFFICIENT_STOCK" } });
    tx.$queryRaw.mockResolvedValueOnce([base]).mockResolvedValueOnce([]);
    await expect(
      service.adjust("v1", { delta: -1, reason: "DAMAGED", expectedVersion: 3 }, actorId),
    ).rejects.toMatchObject({ response: { code: "INVENTORY_CHANGED" } });
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });
});

describe("stock CSV import", () => {
  it("reports not-found and below-held rows without echoing unrecognised SKUs or writing", async () => {
    const { service, db } = testService();
    db.$queryRaw.mockResolvedValue([base]);
    const result = await service.previewCsv(
      { csv: "sku,onHand\nTEST-SKU,0\nunknown-private-input,9" },
      actorId,
    );
    expect(result).toMatchObject({
      rows: [],
      errors: [
        { line: 2, code: "BELOW_HELD" },
        { line: 3, code: "UNKNOWN_SKU" },
      ],
      previewToken: null,
    });
    expect(JSON.stringify(result)).not.toContain("unknown-private-input");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("enforces a UTF-8 byte cap before reading inventory", async () => {
    const { service, db } = testService();
    await expect(
      service.previewCsv({ csv: "é".repeat(INVENTORY_CSV_MAX_BYTES) }, actorId),
    ).rejects.toMatchObject({ response: { code: "INVENTORY_CSV_TOO_LARGE" } });
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });

  it("applies only changed rows with a movement, one audit, and an outbox mark", async () => {
    const { service, db, tx, audit } = testService();
    db.$queryRaw.mockResolvedValue([base, other]);
    tx.$queryRaw.mockResolvedValue([base, other]);
    tx.$executeRaw.mockResolvedValue(1);
    tx.stockMovement.createManyAndReturn.mockResolvedValue([{ id: "move-1" }]);
    const preview = await service.previewCsv({ csv }, actorId);
    expect(preview).toMatchObject({
      changedCount: 1,
      rows: [
        { line: 2, delta: 2 },
        { line: 3, delta: 0 },
      ],
      errors: [],
    });
    expect(db.$transaction).not.toHaveBeenCalled();
    await expect(
      service.applyCsv({ csv, previewToken: preview.previewToken! }, actorId),
    ).resolves.toEqual({ changedCount: 1 });
    expect(tx.stockMovement.createManyAndReturn).toHaveBeenCalledWith({
      data: [
        {
          actorId,
          actorType: "ADMIN",
          delta: 2,
          finalOnHand: 7,
          previousOnHand: 5,
          reason: "COUNTED",
          variantId: "v1",
        },
      ],
      select: { id: true },
    });
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "INVENTORY_CSV_APPLIED",
        metadata: { changedCount: 1, movementIds: ["move-1"] },
      }),
      tx,
    );
    expect(markSearchProducts).toHaveBeenCalledWith(tx, ["p1"]);
  });

  it("rejects a change to an unchanged row before any writes, and rejects a replay after apply", async () => {
    const { service, db, tx, audit } = testService();
    db.$queryRaw.mockResolvedValue([base, other]);
    const { previewToken } = await service.previewCsv({ csv }, actorId);
    tx.$queryRaw
      .mockResolvedValueOnce([base, { ...other, onHand: 7, version: 4 }])
      .mockResolvedValueOnce([{ ...base, onHand: 7, version: 4 }, other]);
    await expect(
      service.applyCsv({ csv, previewToken: previewToken! }, actorId),
    ).rejects.toMatchObject({ response: { code: "INVENTORY_PREVIEW_STALE" } });
    await expect(
      service.applyCsv({ csv, previewToken: previewToken! }, actorId),
    ).rejects.toMatchObject({ response: { code: "INVENTORY_PREVIEW_STALE" } });
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });
});
