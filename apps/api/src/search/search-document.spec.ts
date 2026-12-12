import { SearchHit, SearchSynonymsBody, SearchTestQueryBody } from "@shopbns/types";
import {
  HIT_FIELDS,
  searchProductSelect,
  toSearchDocument,
  type SearchProduct,
} from "./search-document";
import { normalizeSynonyms } from "./search-synonyms";

const variant = {
  sku: "LADOO-500",
  options: {
    pack: "500 g",
    wholesaleMinQty: "10",
    on_hand: "17",
    nested: { secret: "not a term" },
  },
  retailPricePaise: 25_000,
  wholesalePricePaise: 12345,
  wholesaleMinQty: 10,
  inventory: { onHand: 17, held: 4, lowStockLevel: 6 },
};
const published = {
  id: "p1",
  status: "PUBLISHED",
  name: "Besan ladoo",
  slug: "besan-ladoo",
  shortDescription: "A festive sweet",
  description: "Hand-rolled besan sweets",
  tags: ["festive"],
  attributes: { internalNotes: "private" },
  categories: [{ category: { name: "Ladoo", parent: { name: "Indian Sweets" } } }],
  variants: [variant],
} satisfies SearchProduct & {
  attributes: unknown;
  variants: (SearchProduct["variants"][number] & typeof variant)[];
};

it("projects only public search fields with searchable names and options and coarse stock", () => {
  const doc = toSearchDocument(published);
  expect(doc).toEqual({
    id: "p1",
    name: "Besan ladoo",
    slug: "besan-ladoo",
    shortDescription: "A festive sweet",
    description: "Hand-rolled besan sweets",
    tags: ["festive"],
    categoryNames: ["Ladoo"],
    parentCategoryNames: ["Indian Sweets"],
    variantValues: ["500 g"],
    skus: ["LADOO-500"],
    retailPriceFromPaise: 25_000,
    inStock: true,
  });
  expect(
    SearchHit.safeParse(
      Object.fromEntries(HIT_FIELDS.map((field) => [field, doc?.[field]])),
    ).success,
  ).toBe(true);
  expect(
    toSearchDocument({
      ...published,
      variants: [{ ...variant, inventory: { onHand: 17, held: 17 } }],
    })?.inStock,
  ).toBe(false);
  expect(searchProductSelect.variants.where.status).toBe("ACTIVE");
  expect(searchProductSelect.variants.select).not.toHaveProperty("wholesalePricePaise");
  expect(searchProductSelect.categories.where.category).toMatchObject({
    status: "PUBLISHED",
    parent: { status: "PUBLISHED" },
  });
});

it("does not build a document for drafts, archives or products with no active retail variants", () => {
  expect(toSearchDocument({ ...published, status: "DRAFT" })).toBeNull();
  expect(toSearchDocument({ ...published, status: "ARCHIVED" })).toBeNull();
  expect(toSearchDocument({ ...published, variants: [] })).toBeNull();
});

it("validates inputs strictly and normalizes disjoint synonym groups", () => {
  expect(SearchTestQueryBody.parse({ query: " LADOO-500 " }).query).toBe("LADOO-500");
  expect(
    SearchTestQueryBody.safeParse({ query: "ladoo", filter: "retailPriceFromPaise > 0" })
      .success,
  ).toBe(false);
  expect(SearchSynonymsBody.safeParse({ version: "1", groups: [] }).success).toBe(false);
  expect(SearchSynonymsBody.safeParse({ version: 1, groups: [["laddu"]] }).success).toBe(
    false,
  );
  expect(normalizeSynonyms([[" Ladoo  ", " ＬＡＤＤＵ ", "Laddoo"]])).toEqual([
    ["ladoo", "laddu", "laddoo"],
  ]);
  expect(() =>
    normalizeSynonyms([
      ["ladoo", "laddu"],
      ["LADOO", "laddoo"],
    ]),
  ).toThrow(/appear only once/);
});
