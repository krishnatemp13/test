import {
  ProductCreate,
  CategoryCreate,
  CatalogueListQuery,
  VariantCreate,
} from "@shopbns/types";
import {
  checkCategorySelection,
  checkVariantOptions,
  checkVariantPrice,
  chooseSlug,
  publicationProblems,
  slugFromName,
} from "./catalogue-rules";

const ready = {
  name: "Sample poshak",
  slug: "sample-poshak",
  categories: [
    {
      isPrimary: true,
      category: { status: "PUBLISHED", parent: { status: "PUBLISHED" } },
    },
  ],
  variants: [
    {
      status: "ACTIVE",
      sku: "PS-1",
      retailPricePaise: 29900,
      inventory: { lowStockLevel: 5 },
    },
  ],
  media: [{ id: "image" }],
};

test("produces deterministic Unicode slugs and preserves the suffix within 80 characters", async () => {
  expect(slugFromName("  Láddu Gopal -- Poshak 🪷 ")).toBe("laddu-gopal-poshak");
  expect(slugFromName("लड्डू गोपाल")).toBe("लड्डू-गोपाल");
  expect(slugFromName("🪷")).toBe("item");
  const long = "a".repeat(160);
  const names = new Set(["a".repeat(80), `${"a".repeat(78)}-2`]);
  expect(await chooseSlug(undefined, long, async (slug) => names.has(slug))).toBe(
    `${"a".repeat(78)}-3`,
  );
  await expect(
    chooseSlug("a".repeat(80), long, async (slug) => names.has(slug)),
  ).rejects.toThrow(/already in use/);
});

test("reports publication blockers individually and accepts a valid product", () => {
  expect(publicationProblems(ready)).toEqual([]);
  expect(
    publicationProblems({
      name: "",
      slug: "",
      categories: [],
      variants: [],
      media: [],
    }).map(({ code }) => code),
  ).toEqual([
    "NO_NAME",
    "NO_SLUG",
    "NO_CATEGORY",
    "PRIMARY_REQUIRED",
    "NO_VARIANT",
    "NO_IMAGE",
  ]);
  expect(
    publicationProblems({
      ...ready,
      categories: [
        {
          isPrimary: true,
          category: { status: "PUBLISHED", parent: { status: "ARCHIVED" } },
        },
      ],
      variants: [{ ...ready.variants[0]!, inventory: null }],
    }).map(({ code }) => code),
  ).toEqual(["PRIMARY_NOT_PUBLISHED", "INVALID_VARIANT"]);
});

test("requires the primary to be an assigned category and options to match the master definitions", () => {
  expect(() => checkCategorySelection(["one"], "two")).toThrow(/select one/i);
  expect(() => checkCategorySelection(["one", "two"], "two")).not.toThrow();
  const definitions = [{ name: "size", values: ["1", "2"] }];
  expect(() => checkVariantOptions(definitions, { size: "2" })).not.toThrow();
  for (const choices of [{}, { size: "3" }, { size: "2", colour: "red" }] as Record<
    string,
    string
  >[])
    expect(() => checkVariantOptions(definitions, choices)).toThrow(/one allowed value/);
  expect(() => checkVariantPrice(120, 119, null)).toThrow(/comparison price/);
  expect(() => checkVariantPrice(120, null, 121)).toThrow(/wholesale price/);
  expect(() => checkVariantPrice(120, 120, 120)).not.toThrow();
});

test("rejects unknown fields and invalid paid quantities at the contract boundary", () => {
  expect(CategoryCreate.safeParse({ name: "Poshak" }).success).toBe(false);
  expect(
    CategoryCreate.safeParse({
      name: "Poshak",
      parentId: "shringar",
      categoryId: "invalid",
    }).success,
  ).toBe(false);
  expect(
    ProductCreate.safeParse({ name: "Product", mediaIds: ["duplicate", "duplicate"] })
      .success,
  ).toBe(false);
  expect(
    ProductCreate.safeParse({
      name: "Product",
      youtubeUrl: "https://youtube.com@example.invalid/",
    }).success,
  ).toBe(false);
  expect(VariantCreate.safeParse({ sku: "P-1", retailPricePaise: 0 }).success).toBe(
    false,
  );
  expect(
    VariantCreate.safeParse({ sku: "P-1", retailPricePaise: 100, wholesaleMinQty: 1.1 })
      .success,
  ).toBe(false);
  expect(VariantCreate.parse({ sku: "p-1", retailPricePaise: 100 }).sku).toBe("P-1");
  expect(CatalogueListQuery.parse({})).toEqual({ page: 1, pageSize: 25 });
  expect(CatalogueListQuery.safeParse({ pageSize: "101" }).success).toBe(false);
});
