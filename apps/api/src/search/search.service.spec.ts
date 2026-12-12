import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../core/prisma/prisma.service";
import type { MeiliSearch } from "./meili-search";
import { SearchService } from "./search.service";

function setup() {
  const state = {
    id: "catalogue",
    synonymGroups: [],
    synonymRevision: 0,
    appliedSynonymRevision: 0,
    reindexPhase: "IDLE",
  };
  const tx = {
    searchIndexState: {
      findUnique: jest.fn(async () => state),
      findUniqueOrThrow: jest.fn(async () => state),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
  };
  const db = {
    $transaction: (fn: (client: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const audit = { write: jest.fn(async () => undefined) };
  const index = {} as MeiliSearch;
  const config = {
    host: "http://search.invalid",
    apiKey: "fake-key",
    index: "spec_products",
    redis: { host: "redis.invalid", port: 6379, db: 0 },
  };
  const service = new SearchService(db, audit as unknown as AuditService, index, config);
  return { service, tx, audit };
}

it("writes normalized synonym changes and their audit entry through the same transaction", async () => {
  const { tx, audit, service } = setup();
  await service.saveSynonyms("admin-1", { version: 0, groups: [[" Laddu ", "Ladoo"]] });
  expect(tx.searchIndexState.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: "catalogue", synonymRevision: 0 },
      data: expect.objectContaining({
        synonymGroups: [["laddu", "ladoo"]],
        synonymRevision: { increment: 1 },
      }),
    }),
  );
  expect(audit.write).toHaveBeenCalledWith(
    expect.objectContaining({ actorId: "admin-1", action: "search.synonyms.update" }),
    tx,
  );
});

it("queues one durable full reindex, audits it in the transaction, and rejects a duplicate request", async () => {
  const { tx, audit, service } = setup();
  await service.requestReindex("admin-1");
  expect(tx.searchIndexState.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: "catalogue", reindexPhase: { in: ["IDLE", "COMPLETE"] } },
      data: expect.objectContaining({ reindexPhase: "QUEUED", reindexOffset: 0 }),
    }),
  );
  expect(audit.write).toHaveBeenCalledWith(
    expect.objectContaining({ actorId: "admin-1", action: "search.reindex.request" }),
    tx,
  );
  tx.searchIndexState.updateMany.mockResolvedValueOnce({ count: 0 });
  await expect(service.requestReindex("admin-1")).rejects.toHaveProperty("status", 409);
  expect(audit.write).toHaveBeenCalledTimes(1);
});
