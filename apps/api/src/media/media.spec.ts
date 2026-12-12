import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { URL } from "node:url";
import {
  UnauthorizedException,
  type ExecutionContext,
  type INestApplication,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  MEDIA_UPLOAD_MAX_BYTES,
  MediaListResponse,
  MediaUploadResponse,
} from "@shopbns/types";
import type { Request } from "express";
import sharp from "sharp";
import request from "supertest";
import type { AuditService } from "../audit/audit.service";
import { AdminSessionGuard } from "../auth/admin-session.guard";
import type { PrismaService } from "../core/prisma/prisma.service";
import { AdminMediaController, PublicMediaController } from "./media.controller";
import { MediaService } from "./media.service";
import { FilesystemMediaStorage } from "./media-storage";

const adminPath = "/v1/admin/media";
const adminHeader = "x-test-session";
const id = "cmockmedia12345";

type StoredMedia = Pick<
  MediaUploadResponse,
  "url" | "alt" | "width" | "height" | "bytes"
> & {
  storageKey: string;
};

describe("media endpoints with isolated storage", () => {
  let app: INestApplication;
  let root: string;
  let jpeg: Buffer;
  let committed: StoredMedia | undefined;
  let pending: StoredMedia | undefined;
  const create = jest.fn(async ({ data }: { data: StoredMedia }) => {
    pending = data;
    const { url, alt, width, height, bytes } = data;
    return { id, url, alt, width, height, bytes, derivatives: [] };
  });
  const tx = { media: { create } };
  const writeAudit = jest.fn<Promise<void>, Parameters<AuditService["write"]>>();
  const transact = jest.fn(async (work: (client: typeof tx) => Promise<unknown>) => {
    const result = await work(tx);
    committed = pending;
    return result;
  });
  const findUnique = jest.fn(async ({ where }: { where: { storageKey: string } }) =>
    committed && committed.storageKey === where.storageKey
      ? { bytes: committed.bytes }
      : null,
  );
  const findMany = jest.fn<Promise<MediaUploadResponse[]>, [unknown]>();

  beforeAll(async () => {
    jpeg = await sharp({
      create: { width: 30, height: 45, channels: 3, background: "red" },
    })
      .jpeg()
      .toBuffer();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    committed = undefined;
    pending = undefined;
    writeAudit.mockResolvedValue(undefined);
    findMany.mockResolvedValue([]);
    root = await mkdtemp(join(tmpdir(), "media-test-"));
    const prisma = { $transaction: transact, media: { findUnique, findMany } };
    const service = new MediaService(
      prisma as unknown as PrismaService,
      { write: writeAudit } as unknown as AuditService,
      new FilesystemMediaStorage(root, "http://localhost:4000"),
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminMediaController, PublicMediaController],
      providers: [
        { provide: MediaService, useValue: service },
        {
          provide: AdminSessionGuard,
          useValue: {
            canActivate(context: ExecutionContext) {
              const req = context.switchToHttp().getRequest<Request>();
              const session = req.get(adminHeader);
              if (!session) throw new UnauthorizedException();
              req.adminSession = {
                adminId: "test-admin",
                setupOnly: session === "setup",
                createdAt: "",
                lastSeenAt: "",
              };
              return true;
            },
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
    await rm(root, { recursive: true, force: true });
  });

  it("requires a full admin session for upload and library", async () => {
    await request(app.getHttpServer()).post(adminPath).expect(401);
    await request(app.getHttpServer()).get(adminPath).expect(401);
    await request(app.getHttpServer())
      .post(adminPath)
      .set(adminHeader, "setup")
      .expect(403);
    await request(app.getHttpServer())
      .get(adminPath)
      .set(adminHeader, "setup")
      .expect(403);
    expect(transact).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("rejects unexpected fields, disguise by MIME/extension, and oversized bytes", async () => {
    const upload = () =>
      request(app.getHttpServer()).post(adminPath).set(adminHeader, "full");
    await upload().field("alt", " ").attach("file", jpeg, "fixture.jpg").expect(400);
    await upload()
      .field("alt", "First")
      .field("alt", "Second")
      .attach("file", jpeg, "fixture.jpg")
      .expect(400);
    const invalid = await upload()
      .field("alt", "Test")
      .attach("file", Buffer.from("%PDF-1.4"), {
        filename: "fake.jpg",
        contentType: "image/jpeg",
      })
      .expect(400);
    expect(invalid.body.code).toBe("INVALID_IMAGE");
    await upload()
      .field("alt", "Too big")
      .attach("file", Buffer.alloc(MEDIA_UPLOAD_MAX_BYTES + 1), "fixture.jpg")
      .expect(413);
    expect(transact).not.toHaveBeenCalled();
  });

  it("publishes only committed generated bytes and audits within the write transaction", async () => {
    const exactlyAtLimit = Buffer.concat([
      jpeg,
      Buffer.alloc(MEDIA_UPLOAD_MAX_BYTES - jpeg.length),
    ]);
    const response = await request(app.getHttpServer())
      .post(adminPath)
      .set(adminHeader, "full")
      .field("alt", "  Red square  ")
      .attach("file", exactlyAtLimit, "untrusted-name.jpg")
      .expect(201);
    const media = MediaUploadResponse.parse(response.body);
    expect(media).toMatchObject({
      id,
      alt: "Red square",
      width: 30,
      height: 45,
      derivatives: [],
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          storageProvider: "FILESYSTEM",
          mimeType: "image/webp",
          createdBy: "test-admin",
        }),
      }),
    );
    expect(writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorType: "ADMIN",
        actorId: "test-admin",
        action: "MEDIA_UPLOADED",
        entityId: id,
      }),
      tx,
    );

    const path = new URL(media.url).pathname;
    const generated = await readFile(join(root, committed!.storageKey));
    expect(generated.length).toBe(media.bytes);
    const served = await request(app.getHttpServer())
      .get(path)
      .expect(200)
      .expect("Content-Type", "image/webp")
      .expect("Cross-Origin-Resource-Policy", "cross-origin")
      .expect("X-Content-Type-Options", "nosniff");
    expect(served.body).toEqual(generated);
    await request(app.getHttpServer())
      .get(path.replace("original.webp", "untrusted-name.jpg"))
      .expect(404);
    committed = undefined;
    await request(app.getHttpServer()).get(path).expect(404);
  });

  it("removes this upload's files when the audit write rolls back", async () => {
    writeAudit.mockRejectedValueOnce(new Error("Audit write failed"));
    await request(app.getHttpServer())
      .post(adminPath)
      .set(adminHeader, "full")
      .field("alt", "Test image")
      .attach("file", jpeg, "fixture.jpg")
      .expect(500);
    expect(committed).toBeUndefined();
    expect(await readdir(join(root, "media"))).toEqual([]);
  });

  it("preserves the files when the database commit outcome is uncertain", async () => {
    transact.mockImplementationOnce(async (work) => {
      await work(tx);
      committed = pending;
      throw new Error("Commit response lost");
    });
    await request(app.getHttpServer())
      .post(adminPath)
      .set(adminHeader, "full")
      .field("alt", "Test image")
      .attach("file", jpeg, "fixture.jpg")
      .expect(500);
    expect(await readFile(join(root, committed!.storageKey))).toHaveLength(
      committed!.bytes,
    );
  });

  it("lists selectable media with bounded, strict search and pagination", async () => {
    const first = {
      id,
      url: "http://localhost:4000/image",
      alt: "Red",
      width: 30,
      height: 45,
      bytes: 100,
      derivatives: [],
    };
    findMany.mockResolvedValueOnce([first, { ...first, id: "cmockmedia54321" }]);
    const list = (query: string) =>
      request(app.getHttpServer()).get(`${adminPath}${query}`).set(adminHeader, "full");
    const response = await list("?q=red&limit=1")
      .expect(200)
      .expect("Cache-Control", "no-store");
    expect(MediaListResponse.parse(response.body)).toEqual({
      items: [first],
      nextCursor: first.id,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { alt: { contains: "red", mode: "insensitive" } },
        take: 2,
      }),
    );
    await list(`?cursor=${first.id}`).expect(200);
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: { id: first.id }, skip: 1 }),
    );
    await list("?limit=101").expect(400);
    await list("?limit=1&limit=2").expect(400);
    await list("?unexpected=true").expect(400);
  });
});
