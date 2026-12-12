import { randomUUID } from "node:crypto";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type {
  MediaListQuery,
  MediaListResponse,
  MediaUploadBody,
  MediaUploadResponse,
} from "@shopbns/types";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { encodeMediaImage } from "./media-image";
import {
  MEDIA_IMAGE_MIME_TYPE,
  ORIGINAL_MEDIA_FILE,
  mediaObjectKey,
  type PublicMediaParams,
} from "./media-objects";
import { MediaStorage, discardFailedUpload } from "./media-storage";

const mediaSelect = {
  id: true,
  url: true,
  alt: true,
  width: true,
  height: true,
  bytes: true,
  derivatives: {
    orderBy: { targetWidth: "desc" },
    select: { targetWidth: true, url: true, width: true, height: true, bytes: true },
  },
} satisfies Prisma.MediaSelect;

function imageNotFound() {
  return new NotFoundException({ code: "MEDIA_NOT_FOUND", message: "Image not found." });
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: MediaStorage,
  ) {}

  async upload(
    adminId: string,
    { alt }: MediaUploadBody,
    input: Buffer,
  ): Promise<MediaUploadResponse> {
    const assetId = randomUUID();
    const { original, derivatives } = await encodeMediaImage(input);
    const record = ({
      file,
      width,
      height,
      bytes,
    }: typeof original | (typeof derivatives)[number]) => {
      const storageKey = mediaObjectKey(assetId, file);
      return {
        storageKey,
        url: this.storage.publicUrl(storageKey),
        width,
        height,
        bytes,
      };
    };
    const stored = record(original);
    const discard = await this.storage.store(assetId, [original, ...derivatives]);
    let mayHaveCommitted = false;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const media = await tx.media.create({
          data: {
            ...stored,
            alt,
            mimeType: MEDIA_IMAGE_MIME_TYPE,
            storageProvider: this.storage.provider,
            createdBy: adminId,
            derivatives: {
              create: derivatives.map((image) => ({
                ...record(image),
                targetWidth: image.targetWidth,
              })),
            },
          },
          select: mediaSelect,
        });
        await this.audit.write(
          {
            actorType: "ADMIN",
            actorId: adminId,
            action: "MEDIA_UPLOADED",
            entityType: "Media",
            entityId: media.id,
            metadata: {
              width: media.width,
              height: media.height,
              bytes: media.bytes,
              derivativeCount: media.derivatives.length,
            },
          },
          tx,
        );
        mayHaveCommitted = true;
        return media;
      });
    } catch (error) {
      if (!mayHaveCommitted) {
        await discardFailedUpload(assetId, discard);
      } else {
        // A failed commit response can be ambiguous; deleting here could break a committed row.
        this.logger.warn(
          { assetId },
          "Media transaction outcome was uncertain; retained generated images.",
        );
      }
      throw error;
    }
  }

  async list({ q, limit, cursor }: MediaListQuery): Promise<MediaListResponse> {
    const rows = await this.prisma.media.findMany({
      where: q
        ? { alt: { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } }
        : undefined,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
      select: mediaSelect,
    });
    const items = rows.slice(0, limit);
    return { items, nextCursor: rows.length > limit ? items.at(-1)!.id : null };
  }

  async readLocal(params: PublicMediaParams): Promise<Buffer> {
    if (this.storage.provider !== "FILESYSTEM") throw imageNotFound();
    const storageKey = mediaObjectKey(params.assetId, params.file);
    // Only a committed image or derivative can be read from the private directory.
    const media =
      params.file === ORIGINAL_MEDIA_FILE
        ? await this.prisma.media.findUnique({
            where: { storageKey, storageProvider: "FILESYSTEM" },
            select: { bytes: true },
          })
        : await this.prisma.mediaDerivative.findUnique({
            where: { storageKey, media: { storageProvider: "FILESYSTEM" } },
            select: { bytes: true },
          });
    const data = media && (await this.storage.readLocal(params, media.bytes));
    if (!data) throw imageNotFound();
    return data;
  }
}
