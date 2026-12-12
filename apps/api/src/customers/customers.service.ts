import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  CustomerListResponse,
  CustomerNoteResponse,
  CustomerNotesResponse,
  MissingWholesalePricesResponse,
  WholesaleApplicationListResponse,
  WholesaleHistoryMetadata,
  WholesaleHistoryResponse,
  WholesaleProgramResponse,
  type AddCustomerNoteBody,
  type ApproveWholesaleBody,
  type CreateCustomerBody,
  type CustomerListQuery,
  type CustomerPageQuery,
  type CustomerReasonBody,
  type CustomerSearchBody,
  type RejectWholesaleBody,
  type RevokeWholesaleBody,
  type WholesaleApplicationListQuery,
} from "@shopbns/types";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../core/prisma/prisma.service";
import {
  customerConflict,
  customerStateSelect,
  wholesaleActions,
  wholesaleTransition,
  type WholesaleAction,
} from "./customer-workflow";
import {
  applicationDetail,
  applicationDetailSelect,
  applicationSummary,
  applicationSummarySelect,
  customerNoteSelect,
  customerProfile,
  customerProfileSelect,
  customerSummary,
  customerSummarySelect,
  missingPriceSelect,
  respond,
} from "./customers.projections";

const latestFirst = [{ createdAt: "desc" }, { id: "desc" }] as const;
const oldestFirst = [{ createdAt: "asc" }, { id: "asc" }] as const;
const consistentRead = {
  isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
};
// READ COMMITTED makes a losing conditional update observe the winning version.
const checkedWrite = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };
type CustomerState = Prisma.CustomerGetPayload<{ select: typeof customerStateSelect }>;
type ReviewDecision =
  | (ApproveWholesaleBody & { decision: "APPROVED" })
  | (RejectWholesaleBody & { decision: "REJECTED" });

function paging(input: { page?: string | number; limit?: string | number }) {
  const page = Number(input.page ?? 1);
  const limit = Number(input.limit ?? 25);
  return { page, limit, skip: (page - 1) * limit };
}

function literalSearch(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function customerNotFound() {
  return new NotFoundException({
    code: "CUSTOMER_NOT_FOUND",
    message: "Customer not found.",
  });
}

function applicationNotFound() {
  return new NotFoundException({
    code: "APPLICATION_NOT_FOUND",
    message: "Wholesale application not found.",
  });
}

function noteResponse(
  note: Prisma.CustomerNoteGetPayload<{ select: typeof customerNoteSelect }>,
) {
  return respond(CustomerNoteResponse, {
    ...note,
    createdAt: note.createdAt.toISOString(),
  });
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(input: CustomerListQuery | CustomerSearchBody) {
    const { page, limit, skip } = paging(input);
    const where: Prisma.CustomerWhereInput = {
      status: input.status,
      wholesaleStatus: input.wholesaleStatus,
    };
    if ("q" in input) {
      const query = literalSearch(input.q);
      const number = /^[+\d ().-]+$/.test(input.q) ? input.q.replace(/\D/g, "") : "";
      where.OR = [
        { name: { contains: query, mode: "insensitive" } },
        { email: { contains: query, mode: "insensitive" } },
        ...(number ? [{ whatsappNumber: { contains: number } }] : []),
      ];
    }
    const [rows, total] = await this.prisma.$transaction(
      [
        this.prisma.customer.findMany({
          where,
          orderBy: [...latestFirst],
          skip,
          take: limit,
          select: customerSummarySelect,
        }),
        this.prisma.customer.count({ where }),
      ],
      consistentRead,
    );
    return respond(CustomerListResponse, {
      items: rows.map(customerSummary),
      page,
      limit,
      total,
    });
  }

  async create(input: CreateCustomerBody, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      let customer;
      try {
        customer = await tx.customer.create({
          data: {
            name: input.name,
            email: input.email,
            whatsappNumber: input.whatsappNumber,
          },
          select: customerProfileSelect,
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002" &&
          Array.isArray(error.meta?.target) &&
          error.meta.target.includes("email")
        ) {
          throw new ConflictException({
            code: "CUSTOMER_EMAIL_EXISTS",
            message: "A customer with that email already exists.",
            field: "email",
          });
        }
        throw error;
      }
      await this.auditCustomer(tx, actorId, customer.id, "CUSTOMER_CREATED");
      return customerProfile(customer);
    });
  }

  async get(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      select: customerProfileSelect,
    });
    if (!customer) throw customerNotFound();
    return customerProfile(customer);
  }

  async notes(customerId: string, input: CustomerPageQuery) {
    const { page, limit, skip } = paging(input);
    const where = { customerId };
    const [customer, notes, total] = await this.prisma.$transaction(
      [
        this.prisma.customer.findUnique({
          where: { id: customerId },
          select: { id: true },
        }),
        this.prisma.customerNote.findMany({
          where,
          orderBy: [...latestFirst],
          skip,
          take: limit,
          select: customerNoteSelect,
        }),
        this.prisma.customerNote.count({ where }),
      ],
      consistentRead,
    );
    if (!customer) throw customerNotFound();
    return respond(CustomerNotesResponse, {
      items: notes.map(noteResponse),
      page,
      limit,
      total,
    });
  }

  async addNote(customerId: string, input: AddCustomerNoteBody, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({
        where: { id: customerId },
        select: { id: true },
      });
      if (!customer) throw customerNotFound();
      return noteResponse(await this.recordNote(tx, customerId, input.body, actorId));
    });
  }

  async history(customerId: string, input: CustomerPageQuery) {
    const { page, limit, skip } = paging(input);
    const where = {
      actorType: "ADMIN",
      entityId: customerId,
      entityType: "Customer",
      action: { in: wholesaleActions },
    };
    const [customer, logs, total] = await this.prisma.$transaction(
      [
        this.prisma.customer.findUnique({
          where: { id: customerId },
          select: { id: true },
        }),
        this.prisma.auditLog.findMany({
          where,
          orderBy: [...latestFirst],
          skip,
          take: limit,
          select: {
            id: true,
            action: true,
            actorId: true,
            metadata: true,
            createdAt: true,
          },
        }),
        this.prisma.auditLog.count({ where }),
      ],
      consistentRead,
    );
    if (!customer) throw customerNotFound();
    const items = logs.map((log) => ({
      ...respond(WholesaleHistoryMetadata, log.metadata),
      id: log.id,
      action: log.action,
      actorAdminId: log.actorId,
      createdAt: log.createdAt.toISOString(),
    }));
    return respond(WholesaleHistoryResponse, { items, page, limit, total });
  }

  async changeBlock(
    id: string,
    input: CustomerReasonBody,
    block: boolean,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.readState(tx, id);
      this.checkVersion(current, input.expectedVersion);
      const status = block ? "BLOCKED" : "ACTIVE";
      if (current.status === status) {
        throw customerConflict(
          "INVALID_CUSTOMER_TRANSITION",
          block
            ? "This customer is already blocked."
            : "This customer is already active.",
          current,
        );
      }
      await this.updateCurrent(tx, current, {
        status,
        blockedAt: block ? new Date() : null,
        blockReason: block ? input.reason : null,
      });
      await this.auditCustomer(
        tx,
        actorId,
        id,
        block ? "CUSTOMER_BLOCKED" : "CUSTOMER_UNBLOCKED",
        {
          previousStatus: current.status,
          status,
          reason: input.reason,
        },
      );
      return this.profileAfterWrite(tx, id);
    }, checkedWrite);
  }

  async changeAccess(
    id: string,
    input: RevokeWholesaleBody,
    action: "WHOLESALE_GRANTED" | "WHOLESALE_REVOKED",
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.readState(tx, id);
      this.checkVersion(current, input.expectedVersion);
      const next = wholesaleTransition(current, action, new Date(), input.allowReapply);
      await this.updateCurrent(tx, current, next);
      await this.auditWholesale(tx, actorId, current, action, next, input.reason, null);
      return this.profileAfterWrite(tx, id);
    }, checkedWrite);
  }

  async listApplications(input: WholesaleApplicationListQuery) {
    const { page, limit, skip } = paging(input);
    const status = input.status ?? "REQUESTED";
    const where: Prisma.WholesaleApplicationWhereInput =
      status === "ALL" ? {} : { status };
    const [rows, total] = await this.prisma.$transaction(
      [
        this.prisma.wholesaleApplication.findMany({
          where,
          orderBy: status === "REQUESTED" ? [...oldestFirst] : [...latestFirst],
          skip,
          take: limit,
          select: applicationSummarySelect,
        }),
        this.prisma.wholesaleApplication.count({ where }),
      ],
      consistentRead,
    );
    return respond(WholesaleApplicationListResponse, {
      items: rows.map(applicationSummary),
      page,
      limit,
      total,
    });
  }

  async getApplication(id: string) {
    const row = await this.prisma.wholesaleApplication.findUnique({
      where: { id },
      select: applicationDetailSelect,
    });
    if (!row) throw applicationNotFound();
    return applicationDetail(row);
  }

  async reviewApplication(id: string, input: ReviewDecision, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.wholesaleApplication.findUnique({
        where: { id },
        select: { status: true, customer: { select: customerStateSelect } },
      });
      if (!request) throw applicationNotFound();
      if (request.status !== "REQUESTED") {
        throw new ConflictException({
          code: "APPLICATION_ALREADY_REVIEWED",
          message: "This application has already been reviewed.",
          details: { applicationStatus: request.status },
        });
      }
      const current = request.customer;
      this.checkVersion(current, input.expectedVersion);
      const now = new Date();
      const action =
        input.decision === "APPROVED" ? "WHOLESALE_APPROVED" : "WHOLESALE_REJECTED";
      const reason =
        input.decision === "APPROVED" ? "Approved wholesale application." : input.reason;
      const next = wholesaleTransition(current, action, now);

      // All changes to a customer's permissions acquire the customer first.
      await this.updateCurrent(tx, current, next);
      const updated = await tx.wholesaleApplication.updateMany({
        where: { id, customerId: current.id, status: "REQUESTED" },
        data: {
          status: input.decision,
          reviewedAt: now,
          reviewedByAdminId: actorId,
          decisionReason: reason,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException({
          code: "APPLICATION_CHANGED",
          message: "The application changed. Refresh and review it again.",
        });
      }
      if (input.internalNote)
        await this.recordNote(tx, current.id, input.internalNote, actorId);
      await this.auditWholesale(tx, actorId, current, action, next, reason, id);
      return applicationDetail(
        await tx.wholesaleApplication.findUniqueOrThrow({
          where: { id },
          select: applicationDetailSelect,
        }),
      );
    }, checkedWrite);
  }

  async program() {
    const settings = await this.prisma.storeSettings.findUnique({
      where: { id: "store" },
      select: { wholesaleProgramEnabled: true, wholesaleApplyLinkVisible: true },
    });
    return respond(
      WholesaleProgramResponse,
      settings ?? { wholesaleProgramEnabled: false, wholesaleApplyLinkVisible: false },
    );
  }

  async missingPrices(input: CustomerPageQuery) {
    const { page, limit, skip } = paging(input);
    const where: Prisma.ProductVariantWhereInput = {
      status: "ACTIVE",
      wholesalePricePaise: null,
      product: { status: { in: ["DRAFT", "PUBLISHED"] } },
    };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.productVariant.findMany({
          where,
          orderBy: { sku: "asc" },
          skip,
          take: limit,
          select: missingPriceSelect,
        }),
        this.prisma.productVariant.count({ where }),
      ],
      consistentRead,
    );
    return respond(MissingWholesalePricesResponse, { items, page, limit, total });
  }

  private async readState(tx: Prisma.TransactionClient, id: string) {
    const customer = await tx.customer.findUnique({
      where: { id },
      select: customerStateSelect,
    });
    if (!customer) throw customerNotFound();
    return customer;
  }

  private checkVersion(current: CustomerState, expected: number) {
    if (current.version !== expected) {
      throw customerConflict(
        "CUSTOMER_CHANGED",
        "The customer changed. Review their current status before trying again.",
        current,
      );
    }
  }

  private async updateCurrent(
    tx: Prisma.TransactionClient,
    current: CustomerState,
    data: Prisma.CustomerUpdateManyMutationInput,
  ) {
    const changed = await tx.customer.updateMany({
      where: {
        id: current.id,
        version: current.version,
        status: current.status,
        wholesaleStatus: current.wholesaleStatus,
      },
      data: { ...data, version: { increment: 1 } },
    });
    if (changed.count !== 1) {
      throw customerConflict(
        "CUSTOMER_CHANGED",
        "The customer changed. Review their current status before trying again.",
        await this.readState(tx, current.id),
      );
    }
  }

  private async profileAfterWrite(tx: Prisma.TransactionClient, id: string) {
    return customerProfile(
      await tx.customer.findUniqueOrThrow({
        where: { id },
        select: customerProfileSelect,
      }),
    );
  }

  private async recordNote(
    tx: Prisma.TransactionClient,
    customerId: string,
    body: string,
    actorId: string,
  ) {
    const note = await tx.customerNote.create({
      data: { customerId, body, authorAdminId: actorId },
      select: customerNoteSelect,
    });
    await this.auditCustomer(tx, actorId, customerId, "CUSTOMER_NOTE_ADDED", {
      noteId: note.id,
    });
    return note;
  }

  private auditCustomer(
    tx: Prisma.TransactionClient,
    actorId: string,
    entityId: string,
    action: string,
    metadata?: Prisma.InputJsonObject,
  ) {
    return this.audit.write(
      { actorType: "ADMIN", actorId, entityType: "Customer", entityId, action, metadata },
      tx,
    );
  }

  private auditWholesale(
    tx: Prisma.TransactionClient,
    actorId: string,
    current: CustomerState,
    action: WholesaleAction,
    next: ReturnType<typeof wholesaleTransition>,
    reason: string,
    applicationId: string | null,
  ) {
    return this.auditCustomer(tx, actorId, current.id, action, {
      previousStatus: current.wholesaleStatus,
      status: next.wholesaleStatus,
      reason,
      reapplyAt: next.wholesaleReapplyAt?.toISOString() ?? null,
      applicationId,
    });
  }
}
