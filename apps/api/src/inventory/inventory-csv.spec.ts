import {
  INVENTORY_CSV_MAX_ROWS,
  INVENTORY_MAX_QUANTITY,
  InventoryAdjustBody,
  InventoryListQuery,
  inventoryStockStatus,
} from "@shopbns/types";
import { parseInventoryCsv } from "./inventory-csv";
import {
  csvStockFingerprint,
  makePreviewToken,
  verifyPreviewToken,
} from "./inventory-preview-token";
import type { CsvStockRow } from "./inventory.repository";

describe("inventory CSV parser", () => {
  it("handles BOM, CRLF, commas and escaped quotes", () => {
    expect(
      parseInventoryCsv('﻿"SKU","onHand"\r\n"bell, brass","12"\r\n"size ""3""",0\r\n'),
    ).toEqual({
      rows: [
        { line: 2, sku: "bell, brass", onHand: 12 },
        { line: 3, sku: 'size "3"', onHand: 0 },
      ],
      errors: [],
    });
  });

  it("reports record-start lines after embedded CRLF and handles bad quotes", () => {
    const result = parseInventoryCsv(
      'sku,onHand\n"two\r\nlines",2\r\nSKU-X,"4"x\nSKU-Y,6\n"unterminated,1',
    );
    expect(result.rows).toEqual([{ line: 5, onHand: 6, sku: "SKU-Y" }]);
    expect(result.errors.map(({ line, code }) => [line, code])).toEqual([
      [2, "INVALID_SKU"],
      [4, "MALFORMED_CSV"],
      [6, "MALFORMED_CSV"],
    ]);
  });

  it("rejects duplicate SKUs, extra columns, negative, decimal and overflowing counts", () => {
    const result = parseInventoryCsv(
      `sku,onHand\nX,4\nX,5\nY,-1\nZ,0.5\nA,${INVENTORY_MAX_QUANTITY + 1}\nB,1,2\nC,${INVENTORY_MAX_QUANTITY}`,
    );
    expect(result.rows).toEqual([{ line: 8, onHand: INVENTORY_MAX_QUANTITY, sku: "C" }]);
    expect(result.errors.map(({ line, code }) => [line, code])).toEqual([
      [2, "DUPLICATE_SKU"],
      [3, "DUPLICATE_SKU"],
      [4, "INVALID_QUANTITY"],
      [5, "INVALID_QUANTITY"],
      [6, "INVALID_QUANTITY"],
      [7, "INVALID_COLUMNS"],
    ]);
  });

  it("requires exact columns and rejects files over the row cap", () => {
    expect(parseInventoryCsv("sku,onHand,notes\nA,1,x").errors[0]?.code).toBe(
      "INVALID_HEADER",
    );
    expect(parseInventoryCsv("sku,onHand\n\n").errors[0]?.code).toBe("NO_DATA_ROWS");
    const rows = Array.from(
      { length: INVENTORY_CSV_MAX_ROWS + 1 },
      (_, i) => `SKU-${i},1`,
    );
    expect(parseInventoryCsv(["sku,onHand", ...rows].join("\n"))).toMatchObject({
      rows: [],
      errors: [{ code: "TOO_MANY_ROWS", line: INVENTORY_CSV_MAX_ROWS + 2 }],
    });
  });
});

describe("inventory contracts", () => {
  it("requires an integer delta, a manual reason, and exact field names", () => {
    expect(
      InventoryAdjustBody.safeParse({ delta: -1, reason: "DAMAGED", expectedVersion: 1 })
        .success,
    ).toBe(true);
    for (const body of [
      { delta: 0, reason: "RECEIVED" },
      { delta: 1.5, reason: "RECEIVED" },
      { delta: "4", reason: "RECEIVED" },
      { delta: 1 },
      { delta: 1, reason: "ORDER" },
      { delta: 1, reason: "RECEIVED", actorId: "override" },
    ]) {
      expect(InventoryAdjustBody.safeParse(body).success).toBe(false);
    }
    expect(
      InventoryListQuery.safeParse({ pageSize: "100", status: "LOW_STOCK" }).success,
    ).toBe(true);
    for (const pageSize of ["0", "-1", "1e2", "101", "1.0", ["2", "3"]]) {
      expect(InventoryListQuery.safeParse({ pageSize }).success).toBe(false);
    }
  });

  it("maps zero, the threshold, and above-threshold stock without persisting the status", () => {
    expect(inventoryStockStatus(0, 5)).toBe("SOLD_OUT");
    expect(inventoryStockStatus(1, 5)).toBe("LOW_STOCK");
    expect(inventoryStockStatus(5, 5)).toBe("LOW_STOCK");
    expect(inventoryStockStatus(6, 5)).toBe("IN_STOCK");
    expect(inventoryStockStatus(1, 0)).toBe("IN_STOCK");
  });
});

describe("inventory preview proof", () => {
  const now = 1_800_000_000_000;
  const csv = "sku,onHand\nABC,7";
  const stock: CsvStockRow[] = [
    {
      variantId: "v1",
      variantStatus: "ACTIVE",
      productId: "p1",
      sku: "ABC",
      onHand: 5,
      held: 1,
      lowStockLevel: 5,
      version: 3,
      updatedAt: new Date(now),
    },
  ];

  it("is bound to the admin, exact file, expiry, and inventory state without exposing the CSV", () => {
    const { previewToken, expiresAt } = makePreviewToken(
      "secret",
      "admin-1",
      csv,
      stock,
      now,
    );
    const valid = verifyPreviewToken("secret", "admin-1", csv, previewToken, now);
    expect(valid?.fingerprint).toBe(csvStockFingerprint("secret", stock));
    expect(previewToken).not.toContain("ABC,");
    expect(verifyPreviewToken("secret", "admin-2", csv, previewToken, now)).toBeNull();
    expect(
      verifyPreviewToken("secret", "admin-1", `${csv}\n`, previewToken, now),
    ).toBeNull();
    expect(
      verifyPreviewToken("secret", "admin-1", csv, previewToken, Date.parse(expiresAt)),
    ).toBeNull();
    expect(csvStockFingerprint("secret", [{ ...stock[0]!, held: 2 }])).not.toBe(
      valid?.fingerprint,
    );
  });
});
