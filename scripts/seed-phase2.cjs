const path = require("node:path");
const { createRequire } = require("node:module");
const { getTestTargets } = require("./test-targets.cjs");

const names = [
  ["Shringar", "Poshak", "Mukut", "Singhasan"],
  ["Divine idols", "Laddu Gopal", "Krishna", "Ganesh"],
  ["Jewellery", "Earrings", "Bangles", "Necklaces"],
  ["Kids stationery", "Notebooks", "Pens", "Art kits"],
];
const slugify = (text) => text.toLowerCase().replace(/ /g, "-");
const stamp = new Date("2026-12-11T00:00:00Z");

async function seed(prisma, count) {
  const parents = names.map(([name], i) => ({
    id: `p2sample-parent-${i}`,
    name,
    slug: `p2sample-${slugify(name)}`,
    sortOrder: i,
    status: "PUBLISHED",
  }));
  const categories = names.flatMap(([, ...children], i) =>
    children.map((name, j) => ({
      id: `p2sample-category-${i}-${j}`,
      parentId: parents[i].id,
      name,
      slug: slugify(name),
      sortOrder: j,
      status: "PUBLISHED",
    })),
  );
  const image = {
    id: "p2sample-image",
    storageProvider: "FILESYSTEM",
    storageKey: "test-fixtures/metadata-only.webp",
    url: "https://fixture.invalid/catalogue.webp",
    alt: "Synthetic performance fixture",
    width: 800,
    height: 1000,
    bytes: 1,
    mimeType: "image/webp",
    createdBy: "fixture",
  };
  await prisma.$transaction([
    prisma.parentCategory.createMany({ data: parents, skipDuplicates: true }),
    prisma.category.createMany({ data: categories, skipDuplicates: true }),
    prisma.media.createMany({ data: [image], skipDuplicates: true }),
  ]);
  for (let start = 0; start < count; start += 200) {
    const products = [],
      links = [],
      images = [],
      variants = [],
      stock = [],
      movements = [];
    for (let i = start; i < Math.min(count, start + 200); i++) {
      const n = String(i + 1).padStart(5, "0");
      const category = categories[i % categories.length];
      const id = `p2sample-product-${n}`;
      products.push({
        id,
        name: `${category.name} sample ${n}`,
        slug: `p2sample-product-${n}`,
        status: "PUBLISHED",
        publishedAt: stamp,
        tags: ["phase2-fixture"],
        optionDefinitions: [{ name: "size", values: ["1", "2", "3"] }],
      });
      links.push({ productId: id, categoryId: category.id, isPrimary: true });
      images.push({ productId: id, mediaId: image.id, sortOrder: 0 });
      for (const size of ["1", "2", "3"]) {
        const variantId = `${id}-${size}`;
        const retailPricePaise = 12_000 + (i % 250) * 100 + Number(size) * 500;
        variants.push({
          id: variantId,
          productId: id,
          sku: `P2SAMPLE-${n}-${size}`,
          options: { size },
          retailPricePaise,
          wholesalePricePaise: i % 3 === 0 ? null : retailPricePaise - 2500,
          wholesaleMinQty: 6,
          sortOrder: Number(size),
        });
        const onHand = (i + Number(size)) % 40;
        stock.push({ variantId, onHand });
        if (onHand)
          movements.push({
            id: `p2sample-movement-${n}-${size}`,
            variantId,
            previousOnHand: 0,
            delta: onHand,
            finalOnHand: onHand,
            reason: "RECEIVED",
            actorType: "SYSTEM",
            createdAt: stamp,
          });
      }
    }
    await prisma.$transaction(
      [
        prisma.product.createMany({ data: products, skipDuplicates: true }),
        prisma.productCategory.createMany({ data: links, skipDuplicates: true }),
        prisma.productMedia.createMany({ data: images, skipDuplicates: true }),
        prisma.productVariant.createMany({ data: variants, skipDuplicates: true }),
        prisma.inventory.createMany({ data: stock, skipDuplicates: true }),
        prisma.stockMovement.createMany({ data: movements, skipDuplicates: true }),
      ],
      { timeout: 20_000 },
    );
  }
  await prisma.$transaction(async (tx) => {
    for (const [i, status] of ["NONE", "APPROVED", "REQUESTED", "REVOKED"].entries()) {
      const id = `p2sample-customer-${i}`;
      const { wholesaleStatus } = await tx.customer.upsert({
        where: { id },
        create: {
          id,
          email: `phase2-customer-${i}@example.invalid`,
          name: `Sample customer ${i + 1}`,
          wholesaleStatus: status,
        },
        update: {},
        select: { wholesaleStatus: true },
      });
      if (wholesaleStatus === "REQUESTED") {
        const applicationId = "p2sample-wholesale-request";
        await tx.wholesaleApplication.upsert({
          where: { id: applicationId },
          create: {
            id: applicationId,
            customerId: id,
            status: "REQUESTED",
            businessName: "Sample retailer",
            city: "Sample city",
            state: "Rajasthan",
            buyerType: "RETAIL_SHOP",
            categoriesInterested: ["Shringar"],
          },
          update: {},
        });
      }
    }
  });
  console.info(
    `Seeded the disposable Phase 2 fixture (${count} products, ${3 * count} variants). Use ERP Search → Reindex to index it.`,
  );
}

async function main() {
  const { databaseUrl } = getTestTargets();
  const count = process.argv.includes("--load") ? 5000 : 60;
  const requireDatabase = createRequire(
    path.resolve(__dirname, "../packages/database/package.json"),
  );
  const { PrismaClient } = requireDatabase("@prisma/client");
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    await seed(prisma, count);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.code ? `Phase 2 seed failed (${error.code}).` : error.message);
  process.exitCode = 1;
});
