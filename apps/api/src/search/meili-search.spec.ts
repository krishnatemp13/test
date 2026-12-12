import type { SearchHit } from "@shopbns/types";
import { MeiliSearch } from "./meili-search";
import { readSearchConfig } from "./search-config";
import { HIT_FIELDS } from "./search-document";

const index = new MeiliSearch({
  host: "http://search.invalid",
  index: "spec_products",
  apiKey: "fake-key",
  redis: { host: "redis.invalid", port: 6379, db: 0 },
});
const hit: SearchHit = {
  id: "p1",
  slug: "besan-ladoo",
  name: "Besan ladoo",
  shortDescription: "Festive sweet",
  categoryNames: ["Ladoo"],
  parentCategoryNames: ["Indian Sweets"],
  skus: ["LADOO-500"],
  variantValues: ["500 g"],
  retailPriceFromPaise: 25_000,
  inStock: true,
};
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });
let network: jest.SpiedFunction<typeof fetch>;

beforeEach(() => {
  // No test makes a real Meilisearch or Redis request.
  network = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("No mock response"));
});
afterEach(() => jest.restoreAllMocks());

it("disables unconfigured and test workers even if test processes inherit live Meili variables", async () => {
  expect(readSearchConfig({ REDIS_URL: "redis://redis.invalid" })).toBeNull();
  expect(
    readSearchConfig({
      NODE_ENV: "test",
      REDIS_URL: "redis://redis.invalid",
      MEILI_HOST: "http://search.invalid",
      MEILI_MASTER_KEY: "fake-key",
    }),
  ).toBeNull();
  await expect(new MeiliSearch(null).documentCount()).rejects.toMatchObject({
    code: "INDEX_UNAVAILABLE",
  });
  expect(network).not.toHaveBeenCalled();
});

it("creates a missing index, enables relevant fields and typos, applies all synonym directions, and awaits tasks", async () => {
  network
    .mockResolvedValueOnce(json({ code: "index_not_found" }, 404))
    .mockResolvedValueOnce(json({ taskUid: 10 }, 202))
    .mockResolvedValueOnce(json({ status: "succeeded" }))
    .mockResolvedValueOnce(json({ taskUid: 11 }, 202))
    .mockResolvedValueOnce(json({ status: "succeeded" }));
  await index.applySettings([["ladoo", "laddu", "laddoo"]]);
  expect(network.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
    "/indexes/spec_products/stats",
    "/indexes",
    "/tasks/10",
    "/indexes/spec_products/settings",
    "/tasks/11",
  ]);
  const settings = network.mock.calls[3]?.[1];
  expect(settings).toMatchObject({ method: "PATCH", redirect: "error" });
  expect(JSON.parse(String(settings?.body))).toMatchObject({
    searchableAttributes: expect.arrayContaining([
      "name",
      "parentCategoryNames",
      "categoryNames",
      "skus",
      "variantValues",
    ]),
    displayedAttributes: HIT_FIELDS,
    filterableAttributes: ["skus"],
    typoTolerance: { enabled: true, disableOnAttributes: ["skus"] },
    synonyms: {
      ladoo: ["laddu", "laddoo"],
      laddu: ["ladoo", "laddoo"],
      laddoo: ["ladoo", "laddu"],
    },
  });
});

it("places an exact SKU before regular relevance results, without duplicates", async () => {
  const other = { ...hit, id: "p2", name: "LADOO-500 gift assortment", skus: ["GIFT-1"] };
  network.mockResolvedValueOnce(
    json({
      results: [
        { hits: [other, hit], processingTimeMs: 5 },
        { hits: [hit], processingTimeMs: 1 },
      ],
    }),
  );
  await expect(index.search("ladoo-500")).resolves.toEqual({
    query: "ladoo-500",
    hits: [hit, other],
    processingTimeMs: 5,
  });
  expect(JSON.parse(String(network.mock.calls[0]?.[1]?.body))).toEqual({
    queries: [
      {
        indexUid: "spec_products",
        q: "ladoo-500",
        limit: 20,
        attributesToRetrieve: HIT_FIELDS,
      },
      {
        indexUid: "spec_products",
        q: "",
        filter: 'skus = "LADOO-500"',
        limit: 1,
        attributesToRetrieve: HIT_FIELDS,
      },
    ],
  });
});

it("rejects unexpected hit properties and treats a failed asynchronous indexing task as a failure", async () => {
  network.mockResolvedValueOnce(
    json({
      results: [{ hits: [{ ...hit, wholesalePricePaise: 1234 }], processingTimeMs: 3 }],
    }),
  );
  await expect(index.search('Ladoo "box"')).rejects.toMatchObject({
    code: "INDEX_RESPONSE_INVALID",
  });
  expect(JSON.parse(String(network.mock.calls[0]?.[1]?.body)).queries).toHaveLength(1);

  network
    .mockResolvedValueOnce(json({ taskUid: 19 }, 202))
    .mockResolvedValueOnce(
      json({ status: "failed", error: { message: "secret-key material" } }),
    );
  await expect(index.deleteDocuments(["p1"])).rejects.toThrow("INDEX_TASK_FAILED");
});
