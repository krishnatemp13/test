import type { Prisma, SearchIndexState, SearchOutbox } from "@prisma/client";
import type { PrismaService } from "../core/prisma/prisma.service";
import { SearchIndexError, type MeiliSearch } from "./meili-search";
import type { SearchDocument, SearchProduct } from "./search-document";
import { SearchIndexProcessor } from "./search-index.processor";

function product(id: string, name = id): SearchProduct {
  return {
    id,
    name,
    slug: id,
    status: "PUBLISHED",
    description: "",
    shortDescription: "",
    tags: [],
    categories: [],
    variants: [
      {
        sku: id.toUpperCase(),
        retailPricePaise: 1_000,
        inventory: { onHand: 6, held: 1 },
        options: {},
      },
    ],
  };
}

function dirty(productId: string, revision: string): SearchOutbox {
  return {
    productId,
    revision,
    attempts: 0,
    availableAt: new Date(0),
    requestedAt: new Date(0),
    lastFailedAt: null,
    lastFailureCode: null,
  };
}

function cleanState(): SearchIndexState {
  return {
    id: "catalogue",
    synonymGroups: [],
    synonymRevision: 0,
    appliedSynonymRevision: 0,
    settingsAttempts: 0,
    settingsRetryAt: null,
    settingsFailureCode: null,
    settingsFailedAt: null,
    lastIndexedAt: null,
    reindexPhase: "IDLE",
    reindexRequestedAt: null,
    reindexStartedAt: null,
    reindexCompletedAt: null,
    reindexCursor: null,
    reindexOffset: 0,
    reindexIndexed: 0,
    reindexRemoved: 0,
    reindexAttempts: 0,
    reindexRetryAt: null,
    reindexFailureCode: null,
    reindexFailedAt: null,
  };
}

type Revisions = Array<Pick<SearchOutbox, "productId" | "revision">>;

function harness() {
  const state = cleanState();
  const outbox = new Map<string, SearchOutbox>();
  const products = new Map<string, SearchProduct>();
  const candidates = new Set<string>();
  const indexIds = new Set<string>();
  const matching = (rows: Revisions) =>
    rows.filter(
      ({ productId, revision }) => outbox.get(productId)?.revision === revision,
    );
  const tx = {
    $queryRaw: jest.fn(async () => [{ locked: true }]),
    searchIndexState: {
      findUnique: jest.fn(async () => state),
      update: jest.fn(async ({ data }: { data: Prisma.SearchIndexStateUpdateInput }) => {
        for (const key of [
          "reindexOffset",
          "reindexIndexed",
          "reindexRemoved",
        ] as const) {
          const value = data[key];
          if (value && typeof value === "object" && typeof value.increment === "number") {
            data[key] = state[key] + value.increment;
          }
        }
        Object.assign(state, data);
      }),
    },
    searchOutbox: {
      findMany: jest.fn(async () =>
        [...outbox.values()].filter(
          ({ availableAt }) => availableAt.getTime() <= Date.now(),
        ),
      ),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { OR: Revisions };
          data: Partial<SearchOutbox>;
        }) => {
          for (const { productId } of matching(where.OR))
            Object.assign(outbox.get(productId)!, data);
        },
      ),
      deleteMany: jest.fn(async ({ where }: { where: { OR: Revisions } }) => {
        for (const { productId } of matching(where.OR)) outbox.delete(productId);
      }),
    },
    product: {
      findMany: jest.fn(async ({ where, take }: Prisma.ProductFindManyArgs) => {
        const ids = typeof where?.id === "object" && where.id;
        return [...products.values()]
          .filter((row) => row.status === where?.status && row.variants.length)
          .filter(
            (row) =>
              !ids ||
              ((!Array.isArray(ids.in) || ids.in.includes(row.id)) &&
                (typeof ids.gt !== "string" || row.id > ids.gt)),
          )
          .sort((left, right) => left.id.localeCompare(right.id))
          .slice(0, take);
      }),
    },
    searchReindexCandidate: {
      createMany: jest.fn(async ({ data }: { data: Array<{ productId: string }> }) => {
        for (const { productId } of data) candidates.add(productId);
      }),
      findMany: jest.fn(async () =>
        [...candidates].sort().map((productId) => ({ productId })),
      ),
      deleteMany: jest.fn(async (args: { where?: { productId: { in: string[] } } }) => {
        for (const id of args.where?.productId.in ?? [...candidates])
          candidates.delete(id);
      }),
    },
  };
  const index = {
    replaceDocuments: jest.fn(async (docs: SearchDocument[]) => {
      for (const doc of docs) indexIds.add(doc.id);
    }),
    deleteDocuments: jest.fn(async (ids: string[]) => {
      for (const id of ids) indexIds.delete(id);
    }),
    scanIds: jest.fn(async (offset: number, limit: number) => ({
      ids: [...indexIds].slice(offset, offset + limit),
      hasMore: indexIds.size > offset + limit,
    })),
    awaitIdle: jest.fn(async () => undefined),
  };
  const db = {
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService;
  const worker = new SearchIndexProcessor(db, index as unknown as MeiliSearch);
  return { state, outbox, products, candidates, indexIds, index, tx, worker };
}

it("does not replace or acknowledge a revision from another worker and reconsiders a concurrent publisher", async () => {
  const h = harness();
  h.outbox.set("p1", dirty("p1", "v1"));
  h.products.set("p1", product("p1", "Old name"));
  h.tx.$queryRaw.mockResolvedValueOnce([{ locked: false }]);
  await expect(h.worker.step()).resolves.toBe(false);
  expect(h.index.replaceDocuments).not.toHaveBeenCalled();

  h.index.replaceDocuments.mockImplementationOnce(async (docs) => {
    expect(docs[0]?.name).toBe("Old name");
    h.products.set("p1", product("p1", "New name"));
    h.outbox.set("p1", dirty("p1", "v2"));
  });
  await h.worker.step();
  expect(h.outbox.get("p1")?.revision).toBe("v2");
  expect(h.tx.searchOutbox.deleteMany).toHaveBeenLastCalledWith({
    where: { OR: [{ productId: "p1", revision: "v1" }] },
  });
  await h.worker.step();
  expect(h.index.replaceDocuments).toHaveBeenLastCalledWith([
    expect.objectContaining({ name: "New name" }),
  ]);
  expect(h.outbox.size).toBe(0);
});

it("persists backoff after a failed Meili task and retries the latest state, deleting an archived product", async () => {
  const h = harness();
  h.outbox.set("p1", dirty("p1", "v1"));
  h.products.set("p1", product("p1"));
  h.indexIds.add("p1");
  h.index.replaceDocuments.mockRejectedValueOnce(
    new SearchIndexError("INDEX_TASK_FAILED"),
  );
  await h.worker.step();
  const row = h.outbox.get("p1")!;
  expect(row).toMatchObject({ attempts: 1, lastFailureCode: "INDEX_TASK_FAILED" });
  expect(row.availableAt.getTime()).toBeGreaterThan(row.lastFailedAt!.getTime());
  await expect(h.worker.step()).resolves.toBe(false);
  h.products.set("p1", { ...product("p1"), status: "ARCHIVED" });
  row.availableAt = new Date(0);
  await h.worker.step();
  expect(h.index.deleteDocuments).toHaveBeenLastCalledWith(["p1"]);
  expect(h.indexIds.has("p1")).toBe(false);
  expect(h.outbox.size).toBe(0);
});

it("persists a paginated reindex, checks stale candidates again, and converges to the same index on rerun", async () => {
  const h = harness();
  h.state.reindexPhase = "QUEUED";
  for (let i = 0; i < 103; i++) {
    const id = `current-${String(i).padStart(3, "0")}`;
    h.products.set(id, product(id));
  }
  for (const id of [
    "draft-product",
    "archived-product",
    "newly-published",
    "deleted-product",
  ])
    h.indexIds.add(id);
  h.products.set("draft-product", { ...product("draft-product"), status: "DRAFT" });
  h.products.set("archived-product", {
    ...product("archived-product"),
    status: "ARCHIVED",
  });
  h.index.scanIds.mockRejectedValueOnce(new SearchIndexError("INDEX_UNAVAILABLE"));
  for (let i = 0; i < 12 && h.state.reindexPhase !== ("COMPLETE" as string); i++) {
    await h.worker.step();
    if (h.state.reindexRetryAt) {
      expect(h.state.reindexPhase).toBe("SCANNING_INDEX");
      expect(h.state.reindexOffset).toBe(0);
      expect(h.index.deleteDocuments).not.toHaveBeenCalled();
      h.state.reindexRetryAt = new Date(0);
    }
    if (h.state.reindexPhase === ("RECONCILING" as string))
      h.products.set("newly-published", product("newly-published"));
  }
  expect(h.state.reindexPhase).toBe("COMPLETE");
  expect(h.index.replaceDocuments.mock.calls.map(([docs]) => docs.length)).toEqual([
    100, 3,
  ]);
  expect(h.index.scanIds.mock.calls).toEqual([
    [0, 100],
    [0, 100],
    [100, 100],
  ]);
  expect(h.index.deleteDocuments).toHaveBeenCalledTimes(1);
  expect(h.index.deleteDocuments).toHaveBeenCalledWith([
    "archived-product",
    "deleted-product",
    "draft-product",
  ]);
  expect(h.candidates.size).toBe(0);
  const built = [...h.indexIds].sort();
  expect(built).toHaveLength(104);
  expect(built).toContain("newly-published");

  Object.assign(h.state, cleanState(), { reindexPhase: "QUEUED" });
  for (let i = 0; i < 10; i++)
    if (h.state.reindexPhase !== ("COMPLETE" as string)) await h.worker.step();
  expect(h.state.reindexPhase).toBe("COMPLETE");
  expect([...h.indexIds].sort()).toEqual(built);
});
