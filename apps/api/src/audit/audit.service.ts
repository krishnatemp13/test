import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../core/prisma/prisma.service";

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}
  async write(
    input: {
      actorType: string;
      actorId?: string;
      action: string;
      entityType?: string;
      entityId?: string;
      metadata?: Prisma.InputJsonObject;
    },
    tx: Pick<Prisma.TransactionClient, "auditLog"> = this.prisma,
  ) {
    await tx.auditLog.create({ data: input });
  }
}
