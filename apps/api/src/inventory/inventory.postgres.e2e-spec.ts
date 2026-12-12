import { randomUUID } from "node:crypto";
import { AuditService } from "../audit/audit.service";
import { EnvService } from "../core/config/env.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { InventoryService } from "./inventory.service";

// The shared Jest setup refuses non-disposable PostgreSQL targets before this suite is loaded.
describe("inventory PostgreSQL transactions", () => {
  const prisma = new PrismaService();
  const audit = new AuditService(prisma);
  let inventory: InventoryService;
  let fixture:
    | {
        productId: string;
        actorId: string;
        query: string;
        ids: [string, string];
        skus: [string, string];
      }
    | undefined;

  beforeAll(async () => {
    await prisma.$connect();
    inventory = new InventoryService(prisma, audit, new EnvService());
  });

  beforeEach(async () => {
    const key = randomUUID();
    const query = `Inventory test ${key}`;
    const skus: [string, string] = [
      `TEST-${key.toUpperCase()}-A`,
      `TEST-${key.toUpperCase()}-B`,
    ];
    fixture = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: { name: query, slug: `inventory-test-${key}` },
      });
      const admin = await tx.adminUser.create({
        data: {
          name: "Inventory test administrator",
          email: `${key}@example.test`,
          passwordHash: "not-used",
        },
      });
      const first = await tx.productVariant.create({
        data: {
          sku: skus[0],
          retailPricePaise: 100,
          options: { Size: "3" },
          productId: product.id,
          inventory: { create: { onHand: 5, held: 2 } },
        },
      });
      const second = await tx.productVariant.create({
        data: {
          sku: skus[1],
          retailPricePaise: 100,
          productId: product.id,
          inventory: { create: { onHand: 2, held: 2 } },
        },
      });
      return {
        productId: product.id,
        actorId: admin.id,
        ids: [first.id, second.id],
        query,
        skus,
      };
    });
  });

  afterEach(async () => {
    if (!fixture) return;
    const { ids, productId, actorId } = fixture;
    fixture = undefined;
    await prisma.$transaction([
      prisma.stockMovement.deleteMany({ where: { variantId: { in: ids } } }),
      prisma.inventory.deleteMany({ where: { variantId: { in: ids } } }),
      prisma.productVariant.deleteMany({ where: { id: { in: ids } } }),
      prisma.searchOutbox.deleteMany({ where: { productId } }),
      prisma.product.delete({ where: { id: productId } }),
      prisma.auditLog.deleteMany({ where: { actorId } }),
      prisma.adminUser.delete({ where: { id: actorId } }),
    ]);
    jest.restoreAllMocks();
  });

  afterAll(async () => prisma.$disconnect());

  it("paginates and filters by derived available stock in PostgreSQL", async () => {
    const { ids, query, skus } = fixture!;
    await expect(
      inventory.list({ status: "LOW_STOCK", q: query }),
    ).resolves.toMatchObject({
      items: [{ variantId: ids[0], available: 3, stockStatus: "LOW_STOCK" }],
    });
    await expect(
      inventory.list({ status: "SOLD_OUT", q: skus[1].toLowerCase() }),
    ).resolves.toMatchObject({
      items: [{ variantId: ids[1], available: 0, stockStatus: "SOLD_OUT" }],
    });
    await expect(inventory.list({ q: `${query}%` })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
    const first = await inventory.list({ q: query, pageSize: "1" });
    const second = await inventory.list({
      q: query,
      pageSize: "1",
      cursor: first.nextCursor!,
    });
    expect(new Set([first.items[0]?.variantId, second.items[0]?.variantId])).toEqual(
      new Set(ids),
    );
    expect(second.nextCursor).toBeNull();
  });

  it("lets one adjustment win a version race and rolls back stock on audit failure", async () => {
    const {
      ids: [variantId],
      actorId,
      productId,
    } = fixture!;
    const results = await Promise.allSettled([
      inventory.adjust(
        variantId,
        { delta: 4, reason: "RECEIVED", expectedVersion: 1 },
        actorId,
      ),
      inventory.adjust(
        variantId,
        { delta: 4, reason: "RECEIVED", expectedVersion: 1 },
        actorId,
      ),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { response: { code: "INVENTORY_CHANGED" } },
    });
    const history = await inventory.history(variantId, { pageSize: "1" });
    expect(history.movements).toMatchObject([
      {
        previousOnHand: 5,
        delta: 4,
        finalOnHand: 9,
        actorName: "Inventory test administrator",
      },
    ]);
    expect(
      await prisma.auditLog.count({ where: { actorId, action: "INVENTORY_ADJUSTED" } }),
    ).toBe(1);
    expect(await prisma.searchOutbox.count({ where: { productId } })).toBe(1);

    jest.spyOn(audit, "write").mockRejectedValueOnce(new Error("test audit failure"));
    await expect(
      inventory.adjust(
        variantId,
        { delta: 1, reason: "COUNTED", expectedVersion: 2 },
        actorId,
      ),
    ).rejects.toThrow("test audit failure");
    await expect(inventory.get(variantId)).resolves.toMatchObject({
      onHand: 9,
      version: 2,
    });
    expect(await prisma.stockMovement.count({ where: { variantId } })).toBe(1);
    await expect(
      prisma.inventory.update({ where: { variantId }, data: { onHand: 1 } }),
    ).rejects.toThrow("Inventory_stock_bounds_check");
  });

  it("rejects a stale CSV as a whole; freshly confirmed CSV commits every changed row exactly once", async () => {
    const {
      ids: [first, second],
      skus: [skuA, skuB],
      actorId,
      productId,
    } = fixture!;
    const csv = `sku,onHand\r\n"${skuA}",9\r\n${skuB},7`;
    const initial = await inventory.previewCsv({ csv }, actorId);
    expect(initial.changedCount).toBe(2);
    await expect(inventory.get(first)).resolves.toMatchObject({ onHand: 5 });
    await inventory.adjust(second, { delta: 1, reason: "COUNTED" }, actorId);
    await expect(
      inventory.applyCsv({ csv, previewToken: initial.previewToken! }, actorId),
    ).rejects.toMatchObject({ response: { code: "INVENTORY_PREVIEW_STALE" } });
    await expect(inventory.get(first)).resolves.toMatchObject({ onHand: 5 });
    expect(
      await prisma.auditLog.count({
        where: { actorId, action: "INVENTORY_CSV_APPLIED" },
      }),
    ).toBe(0);

    const fresh = await inventory.previewCsv({ csv }, actorId);
    await expect(
      inventory.applyCsv({ csv, previewToken: fresh.previewToken! }, actorId),
    ).resolves.toEqual({ changedCount: 2 });
    await expect(
      inventory.applyCsv({ csv, previewToken: fresh.previewToken! }, actorId),
    ).rejects.toMatchObject({ response: { code: "INVENTORY_PREVIEW_STALE" } });
    await expect(inventory.get(first)).resolves.toMatchObject({ onHand: 9 });
    await expect(inventory.get(second)).resolves.toMatchObject({ onHand: 7 });
    expect(await prisma.stockMovement.count({ where: { actorId } })).toBe(3);
    const firstHistoryPage = await inventory.history(second, { pageSize: "1" });
    const laterHistoryPage = await inventory.history(second, {
      pageSize: "1",
      cursor: firstHistoryPage.nextCursor!,
    });
    expect(firstHistoryPage.movements).toMatchObject([
      { previousOnHand: 3, finalOnHand: 7 },
    ]);
    expect(laterHistoryPage.movements).toMatchObject([
      { previousOnHand: 2, finalOnHand: 3 },
    ]);
    expect(
      await prisma.auditLog.count({
        where: { actorId, action: "INVENTORY_CSV_APPLIED" },
      }),
    ).toBe(1);
    expect(await prisma.searchOutbox.count({ where: { productId } })).toBe(1);
  });
});
