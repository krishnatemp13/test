import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Response } from "express";
import request from "supertest";
import type { CategoryDto, ParentCategoryDto, ProductDto } from "@shopbns/types";
import { SessionService } from "../src/auth/session.service";
import { PrismaService } from "../src/core/prisma/prisma.service";
import { createTestApp } from "./test-app";

const catalogue = "/v1/admin/catalogue";
const fixtures = `p2e-${randomUUID()}`;
const actorId = `${fixtures}-admin`;
const imageId = `${fixtures}-image`;

/** Uses the Phase 1 dedicated localhost target guard; never the development database. */
describe("Phase 2 catalogue and inventory with PostgreSQL", () => {
  let app: INestApplication;
  let db: PrismaService;
  let cookie: string;
  let setupCookie: string;
  const client = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(PrismaService);
    await db.adminUser.create({
      data: {
        id: actorId,
        email: `${fixtures}@example.invalid`,
        name: "Catalogue test admin",
        role: "OWNER",
        passwordHash: "fixture-only",
        totpConfirmed: true,
      },
    });
    const sessions = app.get(SessionService);
    await sessions.createSession(
      {
        cookie: (name: string, value: string) => {
          cookie = `${name}=${value}`;
        },
      } as Response,
      actorId,
    );
    await sessions.createSession(
      {
        cookie: (name: string, value: string) => {
          setupCookie = `${name}=${value}`;
        },
      } as Response,
      actorId,
      true,
    );
    await db.media.create({
      data: {
        id: imageId,
        storageProvider: "FILESYSTEM",
        storageKey: `tests/${imageId}.webp`,
        url: "https://fixture.invalid/image.webp",
        alt: "Test media",
        width: 80,
        height: 100,
        bytes: 20,
        mimeType: "image/webp",
        createdBy: actorId,
      },
    });
  });

  afterAll(async () => {
    try {
      if (!db) return;
      const products = await db.product.findMany({
        where: { slug: { startsWith: fixtures } },
        select: { id: true },
      });
      const productIds = products.map(({ id }) => id);
      const variants = { productId: { in: productIds } };
      const admins = { actorId };
      const cats = await db.category.findMany({
        where: { parent: { slug: { startsWith: fixtures } } },
        select: { id: true },
      });
      const parents = await db.parentCategory.findMany({
        where: { slug: { startsWith: fixtures } },
        select: { id: true },
      });
      await db.$transaction([
        db.product.updateMany({
          where: { id: { in: productIds } },
          data: { status: "ARCHIVED" },
        }),
        db.stockMovement.deleteMany({ where: { inventory: { variant: variants } } }),
        db.inventory.deleteMany({ where: { variant: variants } }),
        db.productVariant.deleteMany({ where: variants }),
        db.productMedia.deleteMany({ where: { productId: { in: productIds } } }),
        db.productCategory.deleteMany({ where: { productId: { in: productIds } } }),
        db.searchOutbox.deleteMany({ where: { productId: { in: productIds } } }),
        db.product.deleteMany({ where: { id: { in: productIds } } }),
        db.slugRedirect.deleteMany({
          where: {
            targetId: {
              in: [
                ...productIds,
                ...cats.map(({ id }) => id),
                ...parents.map(({ id }) => id),
              ],
            },
          },
        }),
        db.category.deleteMany({ where: { id: { in: cats.map(({ id }) => id) } } }),
        db.parentCategory.deleteMany({
          where: { id: { in: parents.map(({ id }) => id) } },
        }),
        db.media.deleteMany({ where: { id: imageId } }),
        db.auditLog.deleteMany({ where: admins }),
        db.adminUser.deleteMany({ where: { id: actorId } }),
      ]);
    } finally {
      await app?.close();
    }
  });

  test("rejects anonymous and setup-only sessions across business routes", async () => {
    for (const path of [
      `${catalogue}/products`,
      "/v1/admin/inventory",
      "/v1/admin/customers",
      "/v1/admin/wholesale/program",
      "/v1/admin/content",
      "/v1/admin/settings",
      "/v1/admin/search/status",
      "/v1/admin/audit",
    ]) {
      await client().get(path).expect(401);
      await client().get(path).set("Cookie", setupCookie).expect(403);
    }
  });

  test("creates, publishes, previews, renames and duplicates a product with transactional stock and audit", async () => {
    const parent = (
      await client()
        .post(`${catalogue}/parents`)
        .set("Cookie", cookie)
        .send({ name: "Shringar", slug: `${fixtures}-parent`, status: "PUBLISHED" })
        .expect(201)
    ).body as ParentCategoryDto;
    await client()
      .post(`${catalogue}/categories`)
      .set("Cookie", cookie)
      .send({ name: "Invalid" })
      .expect(400);
    await client()
      .post(`${catalogue}/categories`)
      .set("Cookie", cookie)
      .send({ name: "Invalid", parentId: parent.id, unexpected: true })
      .expect(400);
    const category = (
      await client()
        .post(`${catalogue}/categories`)
        .set("Cookie", cookie)
        .send({ name: "Poshak", parentId: parent.id, status: "PUBLISHED" })
        .expect(201)
    ).body as CategoryDto;
    const draft = (
      await client()
        .post(`${catalogue}/products`)
        .set("Cookie", cookie)
        .send({
          name: "Holiday poshak",
          slug: `${fixtures}-product`,
          categoryIds: [category.id],
          primaryCategoryId: category.id,
        })
        .expect(201)
    ).body as ProductDto;
    const check = await client()
      .get(`${catalogue}/products/${draft.id}/publish-check`)
      .set("Cookie", cookie)
      .expect(200);
    expect(check.body.problems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "NO_IMAGE" }),
        expect.objectContaining({ code: "NO_VARIANT" }),
      ]),
    );
    await client()
      .post(`${catalogue}/products/${draft.id}/status`)
      .set("Cookie", cookie)
      .send({ version: draft.version, status: "PUBLISHED" })
      .expect(400);
    await client()
      .post(`${catalogue}/products/${draft.id}/variants`)
      .set("Cookie", cookie)
      .send({ sku: `${fixtures}-1`, retailPricePaise: 0 })
      .expect(400);
    const withVariant = (
      await client()
        .post(`${catalogue}/products/${draft.id}/variants`)
        .set("Cookie", cookie)
        .send({
          sku: `${fixtures}-1`,
          retailPricePaise: 12000,
          wholesalePricePaise: 9500,
          wholesaleMinQty: 6,
        })
        .expect(201)
    ).body as ProductDto;
    const variant = withVariant.variants[0]!;
    expect(
      await db.inventory.findUnique({ where: { variantId: variant.id } }),
    ).toMatchObject({ onHand: 0, held: 0 });
    const uploadLinked = (
      await client()
        .patch(`${catalogue}/products/${draft.id}`)
        .set("Cookie", cookie)
        .send({ version: withVariant.version, mediaIds: [imageId] })
        .expect(200)
    ).body as ProductDto;
    const published = (
      await client()
        .post(`${catalogue}/products/${draft.id}/status`)
        .set("Cookie", cookie)
        .send({ version: uploadLinked.version, status: "PUBLISHED" })
        .expect(200)
    ).body as ProductDto;
    expect(published.status).toBe("PUBLISHED");
    const preview = await client()
      .get(`${catalogue}/products/${draft.id}/preview`)
      .set("Cookie", cookie)
      .expect(200);
    expect(preview.headers["cache-control"]).toBe("private, no-store");
    expect(preview.body.variants[0]).toEqual({
      sku: variant.sku,
      options: {},
      retailPricePaise: 12000,
      compareAtPricePaise: null,
      stockStatus: "SOLD_OUT",
    });
    expect(JSON.stringify(preview.body)).not.toMatch(
      /wholesale|onHand|held|internalNote|costPaise/,
    );
    await client()
      .patch(`${catalogue}/categories/${category.id}`)
      .set("Cookie", cookie)
      .send({ version: category.version, status: "ARCHIVED" })
      .expect(409);
    const saves = await Promise.all(
      ["A", "B"].map((title) =>
        client()
          .patch(`${catalogue}/products/${draft.id}`)
          .set("Cookie", cookie)
          .send({ version: published.version, seoTitle: title }),
      ),
    );
    expect(saves.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(saves.find(({ status }) => status === 409)?.body.code).toBe("STALE_WRITE");
    const latestVersion = (saves.find(({ status }) => status === 200)?.body as ProductDto)
      .version;
    await client()
      .patch(`${catalogue}/products/${draft.id}`)
      .set("Cookie", cookie)
      .send({ version: latestVersion, slug: `${fixtures}-updated` })
      .expect(200);
    expect(
      await db.slugRedirect.findUnique({ where: { fromPath: `/p/${draft.slug}` } }),
    ).toMatchObject({ targetType: "PRODUCT", targetId: draft.id });
    const copy = (
      await client()
        .post(`${catalogue}/products/${draft.id}/duplicate`)
        .set("Cookie", cookie)
        .send({})
        .expect(201)
    ).body as ProductDto;
    expect(copy).toMatchObject({
      status: "DRAFT",
      mediaIds: [imageId],
      primaryCategoryId: category.id,
    });
    expect(copy.variants[0]?.sku).toBe(`${variant.sku}-COPY`);
    await client()
      .post(`/v1/admin/inventory/${variant.id}/adjustments`)
      .set("Cookie", cookie)
      .send({ delta: 1, reason: "RECEIVED" })
      .expect(201);
    const attempts = await Promise.all(
      Array.from({ length: 50 }, () =>
        client()
          .post(`/v1/admin/inventory/${variant.id}/adjustments`)
          .set("Cookie", cookie)
          .send({ delta: -1, reason: "COUNTED" }),
      ),
    );
    expect(attempts.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(attempts.filter(({ status }) => status === 409)).toHaveLength(49);
    expect(
      await db.inventory.findUnique({ where: { variantId: variant.id } }),
    ).toMatchObject({ onHand: 0, held: 0 });
    expect(await db.stockMovement.count({ where: { variantId: variant.id } })).toBe(2);
    expect(
      await db.auditLog.count({ where: { actorId, entityId: draft.id } }),
    ).toBeGreaterThanOrEqual(6);
    await expect(
      db.inventory.update({ where: { variantId: variant.id }, data: { onHand: -1 } }),
    ).rejects.toThrow(/constraint/i);
    await expect(
      db.$transaction(async (tx) => {
        await tx.productMedia.deleteMany({ where: { productId: draft.id } });
      }),
    ).rejects.toThrow(/published products need/i);
  });
});
