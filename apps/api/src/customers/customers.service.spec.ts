import { Prisma } from "@prisma/client";
import { CreateCustomerBody, CustomerReasonBody } from "@shopbns/types";
import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../core/prisma/prisma.service";
import { CustomersService } from "./customers.service";

const now = new Date("2026-12-11T11:00:00.000Z");
const base = {
  id: "customer_1",
  email: "aarti@example.test",
  name: "Aarti Kumar",
  whatsappNumber: "+919123456789",
  status: "ACTIVE" as const,
  wholesaleStatus: "NONE" as const,
  emailVerifiedAt: null,
  blockedAt: null,
  blockReason: null,
  wholesaleReapplyAt: null,
  wholesaleApplications: [],
  version: 1,
  createdAt: now,
  updatedAt: now,
};
const application = {
  id: "application_1",
  businessName: "Aarti Pooja Shop",
  city: "Udaipur",
  state: "Rajasthan",
  status: "REQUESTED",
  createdAt: now,
  buyerType: "RETAIL_SHOP",
  categoriesInterested: ["Shringar"],
  expectedMonthlyOrderValue: null,
  gstNumber: null,
  applicantNote: "Restocking my shop.",
  reviewedAt: null,
  reviewedByAdminId: null,
  decisionReason: null,
  customer: { ...base, wholesaleStatus: "REQUESTED" },
};

function services() {
  const tx = {
    customer: {
      findUnique: jest.fn().mockResolvedValue(base),
      findUniqueOrThrow: jest.fn().mockResolvedValue(base),
      create: jest.fn().mockResolvedValue(base),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findMany: jest.fn().mockResolvedValue([base]),
      count: jest.fn().mockResolvedValue(1),
    },
    customerNote: {
      create: jest.fn().mockResolvedValue({
        id: "note_1",
        authorAdminId: "admin_1",
        body: "Internal context",
        createdAt: now,
      }),
    },
    wholesaleApplication: {
      findUnique: jest.fn().mockResolvedValue(application),
      findUniqueOrThrow: jest.fn().mockResolvedValue(application),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    productVariant: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    storeSettings: { findUnique: jest.fn().mockResolvedValue(null) },
    auditLog: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
  };
  const prisma = {
    ...tx,
    $transaction: jest.fn(
      (work: ((client: typeof tx) => unknown) | Promise<unknown>[]) =>
        typeof work === "function" ? work(tx) : Promise.all(work),
    ),
  };
  const audit = { write: jest.fn().mockResolvedValue(undefined) };
  const service = new CustomersService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );
  return { tx, prisma, audit, service };
}

describe("customer master service", () => {
  beforeEach(() => jest.useFakeTimers({ now }));
  afterEach(() => jest.useRealTimers());

  it("normalizes identity fields and prevents client-supplied access or empty reasons", () => {
    expect(
      CreateCustomerBody.parse({
        name: " Aarti ",
        email: " AARTI@example.test ",
        whatsappNumber: "+919123456789",
      }),
    ).toEqual({
      name: "Aarti",
      email: "aarti@example.test",
      whatsappNumber: "+919123456789",
    });
    expect(
      CreateCustomerBody.safeParse({
        name: "Aarti",
        email: base.email,
        wholesaleStatus: "APPROVED",
      }).success,
    ).toBe(false);
    expect(
      CreateCustomerBody.safeParse({
        name: "Aarti",
        email: base.email,
        whatsappNumber: "9123456789",
      }).success,
    ).toBe(false);
    expect(
      CustomerReasonBody.safeParse({ expectedVersion: 1, reason: "  " }).success,
    ).toBe(false);
  });

  it("returns a duplicate-email conflict without auditing a failed create", async () => {
    const { service, tx, audit } = services();
    tx.customer.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("duplicate", {
        code: "P2002",
        clientVersion: "6.19",
        meta: { target: ["email"] },
      }),
    );
    await expect(
      service.create({ name: base.name, email: base.email }, "admin_1"),
    ).rejects.toMatchObject({
      response: { code: "CUSTOMER_EMAIL_EXISTS", field: "email" },
    });
    expect(audit.write).not.toHaveBeenCalled();
  });

  it("uses literal search and normalizes phone queries without projecting notes", async () => {
    const { service, tx } = services();
    tx.customer.findMany.mockResolvedValue([
      { ...base, internalNote: "cannot escape", passwordHash: "not an admin" },
    ]);
    const result = await service.list({
      q: "+91 (91234) 56789",
      status: "ACTIVE",
      wholesaleStatus: "NONE",
      page: 2,
    });
    expect(tx.customer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "ACTIVE",
          wholesaleStatus: "NONE",
          OR: expect.arrayContaining([{ whatsappNumber: { contains: "919123456789" } }]),
        }),
        skip: 25,
        take: 25,
      }),
    );
    expect(result.items[0]).not.toHaveProperty("internalNote");
    expect(result.items[0]).not.toHaveProperty("passwordHash");
    await service.list({ q: "name_%" });
    expect(tx.customer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { name: { contains: "name\\_\\%", mode: "insensitive" } },
            { email: { contains: "name\\_\\%", mode: "insensitive" } },
          ],
        }),
      }),
    );
  });

  it("blocks and unblocks without rewriting wholesale access, with audit reasons", async () => {
    const { service, tx, audit } = services();
    tx.customer.findUnique.mockResolvedValueOnce({
      ...base,
      wholesaleStatus: "APPROVED",
    });
    await service.changeBlock(
      base.id,
      { expectedVersion: 1, reason: "Verify contact details" },
      true,
      "admin_1",
    );
    expect(tx.customer.updateMany).toHaveBeenCalledWith({
      where: { id: base.id, status: "ACTIVE", wholesaleStatus: "APPROVED", version: 1 },
      data: {
        status: "BLOCKED",
        blockedAt: now,
        blockReason: "Verify contact details",
        version: { increment: 1 },
      },
    });
    tx.customer.findUnique.mockResolvedValueOnce({
      ...base,
      status: "BLOCKED",
      wholesaleStatus: "APPROVED",
      version: 2,
    });
    await service.changeBlock(
      base.id,
      { expectedVersion: 2, reason: "Verified" },
      false,
      "admin_1",
    );
    expect(tx.customer.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: {
          status: "ACTIVE",
          blockedAt: null,
          blockReason: null,
          version: { increment: 1 },
        },
      }),
    );
    expect(audit.write).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "CUSTOMER_UNBLOCKED",
        metadata: { previousStatus: "BLOCKED", status: "ACTIVE", reason: "Verified" },
      }),
      tx,
    );
  });

  it("refuses direct grants to blocked or already-requesting customers", async () => {
    const { service, tx, audit } = services();
    const input = { expectedVersion: 1, reason: "Known regular customer" };
    tx.customer.findUnique.mockResolvedValueOnce({ ...base, status: "BLOCKED" });
    await expect(
      service.changeAccess(base.id, input, "WHOLESALE_GRANTED", "admin_1"),
    ).rejects.toMatchObject({ response: { code: "CUSTOMER_BLOCKED" } });
    tx.customer.findUnique.mockResolvedValueOnce({
      ...base,
      wholesaleStatus: "REQUESTED",
    });
    await expect(
      service.changeAccess(base.id, input, "WHOLESALE_GRANTED", "admin_1"),
    ).rejects.toMatchObject({ response: { code: "INVALID_WHOLESALE_TRANSITION" } });
    expect(tx.customer.updateMany).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "persists revoke reapplication policy (allowed: %s)",
    async (allowReapply) => {
      const { service, tx, audit } = services();
      tx.customer.findUnique.mockResolvedValueOnce({
        ...base,
        wholesaleStatus: "APPROVED",
      });
      await service.changeAccess(
        base.id,
        { expectedVersion: 1, reason: "Changed business arrangement", allowReapply },
        "WHOLESALE_REVOKED",
        "admin_1",
      );
      expect(tx.customer.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            wholesaleStatus: "REVOKED",
            wholesaleReapplyAt: allowReapply ? now : null,
            version: { increment: 1 },
          },
        }),
      );
      expect(audit.write).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: "admin_1",
          action: "WHOLESALE_REVOKED",
          metadata: expect.objectContaining({
            reapplyAt: allowReapply ? now.toISOString() : null,
          }),
        }),
        tx,
      );
      expect(tx.wholesaleApplication.updateMany).not.toHaveBeenCalled();
    },
  );

  it("rejects only a pending application, adds an internal note, and records a 30-day wait", async () => {
    const { service, tx, audit } = services();
    const reapplyAt = new Date("2027-01-10T11:00:00.000Z");
    tx.wholesaleApplication.findUniqueOrThrow.mockResolvedValueOnce({
      ...application,
      status: "REJECTED",
      reviewedAt: now,
      reviewedByAdminId: "admin_1",
      decisionReason: "Confirm business",
    });
    const reviewed = await service.reviewApplication(
      application.id,
      {
        decision: "REJECTED",
        expectedVersion: 1,
        reason: "Confirm business",
        internalNote: "Internal context",
      },
      "admin_1",
    );
    expect(reviewed.status).toBe("REJECTED");
    expect(reviewed).not.toHaveProperty("internalNote");
    expect(tx.customer.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          wholesaleStatus: "REJECTED",
          wholesaleReapplyAt: reapplyAt,
          version: { increment: 1 },
        },
      }),
    );
    expect(tx.wholesaleApplication.updateMany).toHaveBeenCalledWith({
      where: { id: application.id, customerId: base.id, status: "REQUESTED" },
      data: {
        status: "REJECTED",
        reviewedAt: now,
        reviewedByAdminId: "admin_1",
        decisionReason: "Confirm business",
      },
    });
    expect(audit.write).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        action: "CUSTOMER_NOTE_ADDED",
        metadata: { noteId: "note_1" },
      }),
      tx,
    );
    expect(audit.write).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        action: "WHOLESALE_REJECTED",
        metadata: expect.objectContaining({
          applicationId: application.id,
          reapplyAt: reapplyAt.toISOString(),
        }),
      }),
      tx,
    );
  });

  it("approves access and updates the application within the same transaction", async () => {
    const { service, tx, audit, prisma } = services();
    const approved = {
      ...application,
      status: "APPROVED",
      reviewedAt: now,
      reviewedByAdminId: "admin_1",
      customer: { ...application.customer, wholesaleStatus: "APPROVED", version: 2 },
    };
    tx.wholesaleApplication.findUniqueOrThrow.mockResolvedValueOnce(approved);
    await expect(
      service.reviewApplication(
        application.id,
        { decision: "APPROVED", expectedVersion: 1 },
        "admin_1",
      ),
    ).resolves.toMatchObject({
      status: "APPROVED",
      customer: { wholesaleStatus: "APPROVED", version: 2 },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.customer.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: base.id,
          status: "ACTIVE",
          wholesaleStatus: "REQUESTED",
          version: 1,
        },
        data: {
          wholesaleStatus: "APPROVED",
          wholesaleReapplyAt: null,
          version: { increment: 1 },
        },
      }),
    );
    expect(tx.wholesaleApplication.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "APPROVED",
          reviewedByAdminId: "admin_1",
        }),
      }),
    );
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({ action: "WHOLESALE_APPROVED" }),
      tx,
    );
  });

  it("refuses to decide an already reviewed application", async () => {
    const { service, tx, audit } = services();
    tx.wholesaleApplication.findUnique.mockResolvedValueOnce({
      ...application,
      status: "APPROVED",
    });
    await expect(
      service.reviewApplication(
        application.id,
        { decision: "APPROVED", expectedVersion: 1 },
        "admin_1",
      ),
    ).rejects.toMatchObject({
      response: {
        code: "APPLICATION_ALREADY_REVIEWED",
        details: { applicationStatus: "APPROVED" },
      },
    });
    expect(tx.customer.updateMany).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });

  it("does not audit or return success if the application's conditional update loses", async () => {
    const { service, tx, audit } = services();
    tx.wholesaleApplication.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.reviewApplication(
        application.id,
        { decision: "APPROVED", expectedVersion: 1 },
        "admin_1",
      ),
    ).rejects.toMatchObject({ response: { code: "APPLICATION_CHANGED" } });
    expect(tx.wholesaleApplication.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });

  it("allows only one update from two concurrent requests for the same customer version", async () => {
    const { service, tx, audit } = services();
    const approved = { ...base, version: 2, wholesaleStatus: "APPROVED" };
    tx.customer.findUnique
      .mockResolvedValueOnce(base)
      .mockResolvedValueOnce(base)
      .mockResolvedValueOnce(approved);
    tx.customer.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    tx.customer.findUniqueOrThrow.mockResolvedValueOnce(approved);
    const results = await Promise.allSettled([
      service.changeAccess(
        base.id,
        { expectedVersion: 1, reason: "Known shop" },
        "WHOLESALE_GRANTED",
        "admin_1",
      ),
      service.changeBlock(
        base.id,
        { expectedVersion: 1, reason: "Needs review" },
        true,
        "admin_2",
      ),
    ]);
    expect(results).toMatchObject([
      { status: "fulfilled", value: { wholesaleStatus: "APPROVED", version: 2 } },
      {
        status: "rejected",
        reason: {
          response: {
            code: "CUSTOMER_CHANGED",
            details: { status: "ACTIVE", wholesaleStatus: "APPROVED", version: 2 },
          },
        },
      },
    ]);
    expect(audit.write).toHaveBeenCalledTimes(1);
  });

  it("propagates audit failure from the same transaction and never reports success", async () => {
    const { service, tx, audit } = services();
    audit.write.mockRejectedValueOnce(new Error("audit unavailable"));
    await expect(
      service.changeAccess(
        base.id,
        { expectedVersion: 1, reason: "Known shop" },
        "WHOLESALE_GRANTED",
        "admin_1",
      ),
    ).rejects.toThrow("audit unavailable");
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({ action: "WHOLESALE_GRANTED" }),
      tx,
    );
    expect(tx.customer.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("returns only saleable catalogue identities missing a wholesale price", async () => {
    const { service, tx } = services();
    tx.productVariant.findMany.mockResolvedValueOnce([
      {
        id: "variant_1",
        sku: "SHR-001",
        wholesaleMinQty: 6,
        wholesalePricePaise: 15000,
        retailPricePaise: 20000,
        product: {
          id: "product_1",
          name: "Poshak",
          slug: "poshak",
          status: "DRAFT",
          internalField: "never",
        },
      },
    ]);
    tx.productVariant.count.mockResolvedValueOnce(1);
    await expect(service.missingPrices({})).resolves.toEqual({
      items: [
        {
          id: "variant_1",
          sku: "SHR-001",
          wholesaleMinQty: 6,
          product: { id: "product_1", name: "Poshak", slug: "poshak", status: "DRAFT" },
        },
      ],
      page: 1,
      limit: 25,
      total: 1,
    });
    expect(tx.productVariant.count).toHaveBeenCalledWith({
      where: {
        status: "ACTIVE",
        wholesalePricePaise: null,
        product: { status: { in: ["DRAFT", "PUBLISHED"] } },
      },
    });
  });
});
