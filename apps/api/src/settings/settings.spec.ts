import { StoreSettingsUpdateBody, type StoreSettingsUpdate } from "@shopbns/types";
import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../core/prisma/prisma.service";
import { SettingsService } from "./settings.service";

const input: StoreSettingsUpdate = {
  version: 1,
  shopName: "ShopWithBNS",
  address: null,
  phone: null,
  whatsappNumber: null,
  hours: null,
  email: null,
  mapUrl: null,
  deliveryEnabled: true,
  deliveryFlatFeePaise: 2_050,
  freeDeliveryThresholdPaise: 50_000,
  storePickupEnabled: true,
  blockedPincodes: ["313001"],
  cashOnDeliveryEnabled: false,
  cashOnDeliveryLimitPaise: null,
  cashOnDeliveryFeePaise: 0,
  wholesaleProgramEnabled: false,
  wholesaleApplyLinkVisible: false,
};

function fixture(count = 1) {
  const updatedAt = new Date("2026-01-01T00:00:00.000Z");
  const storeSettings = {
    findUnique: jest
      .fn()
      .mockResolvedValue({ ...input, deliveryFlatFeePaise: 0, updatedAt }),
    updateMany: jest.fn().mockResolvedValue({ count }),
    findUniqueOrThrow: jest.fn().mockResolvedValue({ ...input, version: 2, updatedAt }),
  };
  const tx = { storeSettings };
  const transact = jest.fn((operation: (database: typeof tx) => unknown) =>
    operation(tx),
  );
  const write = jest.fn().mockResolvedValue(undefined);
  const settings = new SettingsService(
    { $transaction: transact } as unknown as PrismaService,
    { write } as unknown as AuditService,
  );
  return { settings, tx, write };
}

describe("store settings", () => {
  it("validates exact paise, international contact numbers, safe maps and blocked pincodes", () => {
    expect(StoreSettingsUpdateBody.safeParse(input).success).toBe(true);
    for (const changes of [
      { deliveryFlatFeePaise: 100.5 },
      { cashOnDeliveryFeePaise: -1 },
      { cashOnDeliveryLimitPaise: 0 },
      { cashOnDeliveryFeePaise: "100" },
      { phone: "9876543210" },
      { mapUrl: "javascript:void(0)" },
      { blockedPincodes: ["313001", "313001"] },
      { extras: true },
    ])
      expect(StoreSettingsUpdateBody.safeParse({ ...input, ...changes }).success).toBe(
        false,
      );
  });

  it("conditions writes on the singleton version and audits only changed field names in the same transaction", async () => {
    const { settings, tx, write } = fixture();
    const result = await settings.update(input, "admin-1");
    expect(result).toMatchObject({
      id: "store",
      version: 2,
      deliveryFlatFeePaise: 2_050,
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(tx.storeSettings.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "store", version: 1 },
        data: expect.objectContaining({
          deliveryFlatFeePaise: 2_050,
          version: { increment: 1 },
        }),
      }),
    );
    expect(write).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "admin-1",
        entityId: "store",
        metadata: { version: 2, changedFields: ["deliveryFlatFeePaise"] },
      }),
      tx,
    );
  });

  it("does not audit or return success when a concurrent write wins the version check", async () => {
    const { settings, tx, write } = fixture(0);
    await expect(settings.update(input, "admin-1")).rejects.toMatchObject({
      status: 409,
    });
    expect(write).not.toHaveBeenCalled();
    expect(tx.storeSettings.findUniqueOrThrow).not.toHaveBeenCalled();
  });
});
