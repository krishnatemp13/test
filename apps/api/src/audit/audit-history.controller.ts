import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { PrismaService } from "../core/prisma/prisma.service";

const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const querySchema = z
  .object({
    cursor: identifier.optional(),
    actorId: identifier.optional(),
    entityId: identifier.optional(),
    entityType: z
      .string()
      .regex(/^[A-Za-z_-]{1,80}$/)
      .optional(),
    from: z.string().date().optional(),
    to: z.string().date().optional(),
  })
  .strict()
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ["to"],
    message: "End date must not precede start date.",
  });
const AuditHistoryResponse = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string(),
          actorType: z.string(),
          actorId: z.string().nullable(),
          actorName: z.string().nullable(),
          action: z.string(),
          entityType: z.string().nullable(),
          entityId: z.string().nullable(),
          createdAt: z.string().datetime(),
        })
        .strict(),
    ),
    nextCursor: identifier.nullable(),
  })
  .strict();

@Controller("admin/audit")
@UseGuards(FullAdminSessionGuard)
export class AuditHistoryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query() query: unknown) {
    const { cursor, actorId, entityType, entityId, from, to } = querySchema.parse(query);
    const through = to ? new Date(to) : undefined;
    if (through) through.setUTCDate(through.getUTCDate() + 1);
    const pageSize = 30;
    const rows = await this.prisma.auditLog.findMany({
      where: {
        actorId,
        entityType,
        entityId,
        ...(from || to
          ? { createdAt: { gte: from ? new Date(from) : undefined, lt: through } }
          : {}),
      },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: pageSize + 1,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        actorType: true,
        actorId: true,
        action: true,
        entityType: true,
        entityId: true,
        createdAt: true,
      },
    });
    const visible = rows.slice(0, pageSize);
    const adminIds = [
      ...new Set(
        visible.flatMap((entry) =>
          entry.actorType === "ADMIN" && entry.actorId ? [entry.actorId] : [],
        ),
      ),
    ];
    const admins = adminIds.length
      ? await this.prisma.adminUser.findMany({
          where: { id: { in: adminIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(admins.map(({ id, name }) => [id, name]));
    return AuditHistoryResponse.parse({
      items: visible.map((entry) => ({
        ...entry,
        actorName:
          entry.actorId && entry.actorType === "ADMIN"
            ? (names.get(entry.actorId) ?? null)
            : null,
        createdAt: entry.createdAt.toISOString(),
      })),
      nextCursor: rows.length > pageSize ? (visible[pageSize - 1]?.id ?? null) : null,
    });
  }
}
