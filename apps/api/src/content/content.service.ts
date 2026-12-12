import { isDeepStrictEqual } from "node:util";
import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type {
  ContentReferenceKind,
  StoreContentDto,
  StoreContentPreview,
  StoreContentUpdate,
} from "@shopbns/types";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../core/prisma/prisma.service";
import {
  businessProfileSelect,
  settingsNotSeeded,
  STORE_ID,
} from "../settings/settings.service";
import { previewableContent, projectPreview } from "./content-preview";
import { contentCreates, contentFromRow, contentSelect } from "./content-records";
import {
  collectReferences,
  loadReferences,
  requireReferences,
  searchReferences,
} from "./content-references";

const where = { id: STORE_ID };
const contentNotSeeded = () =>
  new ServiceUnavailableException({
    code: "STORE_CONTENT_NOT_INITIALIZED",
    message: "Store content is not initialized. Run the store seed before editing.",
  });
const versionConflict = () =>
  new ConflictException({
    code: "STALE_STORE_CONTENT",
    message:
      "Store content changed since you opened it. Reload content before saving again.",
  });

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  get(): Promise<StoreContentDto> {
    return this.prisma.$transaction(
      async (tx) => {
        const row = await tx.storeContent.findUnique({ where, select: contentSelect });
        if (!row) throw contentNotSeeded();
        const content = contentFromRow(row);
        const { options } = await loadReferences(tx, collectReferences(content));
        return {
          ...content,
          id: STORE_ID,
          updatedAt: row.updatedAt.toISOString(),
          references: options,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async update(input: StoreContentUpdate, adminId: string): Promise<StoreContentDto> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const before = await tx.storeContent.findUnique({
            where,
            select: contentSelect,
          });
          if (!before) throw contentNotSeeded();
          const claimed = await tx.storeContent.updateMany({
            where: { ...where, version: input.version },
            data: {
              version: { increment: 1 },
              announcementActive: input.announcement.active,
              announcementText: input.announcement.text,
              announcementTargetKind: input.announcement.target?.kind ?? null,
              announcementTargetValue: input.announcement.target?.value ?? null,
            },
          });
          if (claimed.count !== 1) throw versionConflict();

          const uses = collectReferences(input);
          const { options } = await loadReferences(tx, uses);
          requireReferences(uses, input, options);

          const previous = contentFromRow(before);
          const sections = [
            "announcement",
            "banners",
            "featuredCategories",
            "featuredProducts",
            "menus",
            "pages",
          ] as const;
          const changedSections = sections.filter(
            (section) => !isDeepStrictEqual(previous[section], input[section]),
          );
          const scoped = { where: { contentId: STORE_ID } };
          const creates = contentCreates(input);
          // Keep stable editor IDs and ordering while replacing a section as a whole.
          // Menu children and blocks cascade; removal and recreation commit atomically.
          const replaced: Prisma.StoreContentUpdateInput = {};
          for (const section of changedSections) {
            switch (section) {
              case "banners":
                await tx.storeBanner.deleteMany(scoped);
                replaced.banners = creates.banners;
                break;
              case "featuredCategories":
                await tx.storeFeaturedCategory.deleteMany(scoped);
                replaced.featuredCategories = creates.featuredCategories;
                break;
              case "featuredProducts":
                await tx.storeFeaturedProduct.deleteMany(scoped);
                replaced.featuredProducts = creates.featuredProducts;
                break;
              case "menus":
                await tx.storeMenuItem.deleteMany(scoped);
                replaced.menuItems = creates.menuItems;
                break;
              case "pages":
                await tx.storePage.deleteMany(scoped);
                replaced.pages = creates.pages;
                break;
            }
          }
          if (Object.keys(replaced).length)
            await tx.storeContent.update({ where, data: replaced, select: { id: true } });
          await this.audit.write(
            {
              actorType: "ADMIN",
              actorId: adminId,
              action: "STORE_CONTENT_UPDATED",
              entityType: "StoreContent",
              entityId: STORE_ID,
              metadata: { version: input.version + 1, changedSections },
            },
            tx,
          );
          const row = await tx.storeContent.findUniqueOrThrow({
            where,
            select: contentSelect,
          });
          return {
            ...contentFromRow(row),
            id: STORE_ID,
            updatedAt: row.updatedAt.toISOString(),
            references: options,
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034")
        throw versionConflict();
      throw err;
    }
  }

  preview(now = new Date()): Promise<StoreContentPreview> {
    return this.prisma.$transaction(
      async (tx) => {
        const [row, settings] = await Promise.all([
          tx.storeContent.findUnique({ where, select: contentSelect }),
          tx.storeSettings.findUnique({
            where,
            select: {
              ...businessProfileSelect,
              wholesaleProgramEnabled: true,
              wholesaleApplyLinkVisible: true,
            },
          }),
        ]);
        if (!row) throw contentNotSeeded();
        if (!settings) throw settingsNotSeeded();
        const visible = previewableContent(contentFromRow(row), now);
        const refs = await loadReferences(tx, collectReferences(visible), true);
        return projectPreview(visible, refs, settings, now);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async references(kind: ContentReferenceKind, q = "") {
    return { items: await searchReferences(this.prisma, kind, q) };
  }
}
