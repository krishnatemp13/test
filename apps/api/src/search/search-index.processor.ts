import { Injectable } from "@nestjs/common";
import type { Prisma, SearchIndexState } from "@prisma/client";
import { SearchSynonymGroups } from "@shopbns/types";
import { PrismaService } from "../core/prisma/prisma.service";
import { MeiliSearch, SearchIndexError } from "./meili-search";
import {
  searchableProduct,
  searchProductSelect,
  toSearchDocument,
} from "./search-document";
import { SEARCH_STATE_ID, ensureSearchState } from "./search-state";

const PAGE_SIZE = 100;
const stateKey = { id: SEARCH_STATE_ID };
const resetReindexRetry = {
  reindexAttempts: 0,
  reindexRetryAt: null,
  reindexFailureCode: null,
  reindexFailedAt: null,
};
const due = (retryAt: Date | null) => !retryAt || retryAt.getTime() <= Date.now();

function retry(previousAttempts: number) {
  const attempts = Math.min(previousAttempts + 1, 2_147_483_647);
  const failedAt = new Date();
  const retryAt = new Date(
    failedAt.getTime() + Math.min(1_000 * 2 ** Math.min(attempts, 9), 300_000),
  );
  return { attempts, failedAt, retryAt };
}

@Injectable()
export class SearchIndexProcessor {
  constructor(
    private readonly db: PrismaService,
    private readonly index: MeiliSearch,
  ) {}

  async tick() {
    const deadline = Date.now() + 8_000;
    for (let step = 0; step < 8 && Date.now() < deadline; step += 1) {
      if (!(await this.step())) break;
    }
  }

  step(): Promise<boolean> {
    return this.db.$transaction(
      async (tx) => {
        // DB-scoped ownership, including when BullMQ retries a stalled job on another replica.
        // Only a bounded step holds this lock. Producers never take it.
        const [lease] = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(806301, 1) AS locked
      `;
        if (!lease?.locked) return false;
        const state = await tx.searchIndexState.findUnique({ where: stateKey });
        if (!state) {
          await ensureSearchState(tx);
          return true;
        }
        // Freeze live document changes while collecting candidate IDs by index offset.
        if (state.reindexPhase === "SCANNING_INDEX") {
          if (!due(state.reindexRetryAt)) return false;
          await this.reindexStep(tx, state);
          return true;
        }
        if (
          state.synonymRevision !== state.appliedSynonymRevision &&
          due(state.settingsRetryAt)
        ) {
          await this.applySettings(tx, state);
          return true;
        }
        if (state.appliedSynonymRevision < 0) return false;
        const reindexActive =
          state.reindexPhase !== "IDLE" && state.reindexPhase !== "COMPLETE";
        if (reindexActive && due(state.reindexRetryAt)) {
          await this.reindexStep(tx, state);
          return true;
        }
        return this.outboxStep(tx);
      },
      { timeout: 100_000 },
    );
  }

  private async applySettings(tx: Prisma.TransactionClient, state: SearchIndexState) {
    // Never mark a newer edit applied (or failed) on behalf of this revision.
    const where = { ...stateKey, synonymRevision: state.synonymRevision };
    try {
      await this.index.applySettings(SearchSynonymGroups.parse(state.synonymGroups));
    } catch (error) {
      if (!(error instanceof SearchIndexError)) throw error;
      const { attempts, failedAt, retryAt } = retry(state.settingsAttempts);
      await tx.searchIndexState.updateMany({
        where,
        data: {
          settingsAttempts: attempts,
          settingsFailedAt: failedAt,
          settingsRetryAt: retryAt,
          settingsFailureCode: error.code,
        },
      });
      return;
    }
    await tx.searchIndexState.updateMany({
      where,
      data: {
        appliedSynonymRevision: state.synonymRevision,
        settingsAttempts: 0,
        settingsFailedAt: null,
        settingsRetryAt: null,
        settingsFailureCode: null,
      },
    });
  }

  private async outboxStep(tx: Prisma.TransactionClient): Promise<boolean> {
    const pending = await tx.searchOutbox.findMany({
      where: { availableAt: { lte: new Date() } },
      orderBy: [{ availableAt: "asc" }, { productId: "asc" }],
      take: PAGE_SIZE,
    });
    const [first] = pending;
    if (!first) return false;
    // First-attempt rows can batch. Isolate retried rows so a rejected document can't poison a batch forever.
    const batch = first.attempts ? [first] : pending.filter((row) => !row.attempts);
    const ids = batch.map(({ productId }) => productId);
    const products = await tx.product.findMany({
      where: { id: { in: ids }, ...searchableProduct },
      select: searchProductSelect,
    });
    const docs = products.map(toSearchDocument).filter((doc) => doc !== null);
    const indexedIds = new Set(docs.map(({ id }) => id));
    const where = {
      OR: batch.map(({ productId, revision }) => ({ productId, revision })),
    };
    try {
      await this.index.replaceDocuments(docs);
      await this.index.deleteDocuments(ids.filter((id) => !indexedIds.has(id)));
    } catch (error) {
      if (!(error instanceof SearchIndexError)) throw error;
      const { attempts, failedAt, retryAt } = retry(first.attempts);
      await tx.searchOutbox.updateMany({
        where,
        data: {
          attempts,
          lastFailedAt: failedAt,
          availableAt: retryAt,
          lastFailureCode: error.code,
        },
      });
      return true;
    }
    // A concurrent catalogue/inventory transaction replaced the revision; leave it for the next read.
    await tx.searchOutbox.deleteMany({ where });
    await tx.searchIndexState.update({
      where: stateKey,
      data: { lastIndexedAt: new Date() },
    });
    return true;
  }

  private async reindexStep(tx: Prisma.TransactionClient, state: SearchIndexState) {
    let updates: Prisma.SearchIndexStateUpdateInput;
    try {
      updates = await this.reindexPage(tx, state);
    } catch (error) {
      if (!(error instanceof SearchIndexError)) throw error;
      const { attempts, failedAt, retryAt } = retry(state.reindexAttempts);
      await tx.searchIndexState.update({
        where: stateKey,
        data: {
          reindexAttempts: attempts,
          reindexFailedAt: failedAt,
          reindexRetryAt: retryAt,
          reindexFailureCode: error.code,
        },
      });
      return;
    }
    await tx.searchIndexState.update({
      where: stateKey,
      data: { ...updates, ...resetReindexRetry },
    });
  }

  private async reindexPage(
    tx: Prisma.TransactionClient,
    state: SearchIndexState,
  ): Promise<Prisma.SearchIndexStateUpdateInput> {
    switch (state.reindexPhase) {
      case "QUEUED":
        return { reindexPhase: "INDEXING", reindexStartedAt: new Date() };
      case "INDEXING": {
        const products = await tx.product.findMany({
          where: {
            ...searchableProduct,
            ...(state.reindexCursor ? { id: { gt: state.reindexCursor } } : {}),
          },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
          select: searchProductSelect,
        });
        const docs = products.map(toSearchDocument).filter((doc) => doc !== null);
        await this.index.replaceDocuments(docs);
        return {
          reindexPhase: products.length < PAGE_SIZE ? "SCANNING_INDEX" : "INDEXING",
          reindexCursor: products.at(-1)?.id ?? state.reindexCursor,
          reindexIndexed: { increment: docs.length },
          ...(docs.length ? { lastIndexedAt: new Date() } : {}),
        };
      }
      case "SCANNING_INDEX": {
        // A previous Meili task may still be queued after a timeout or worker restart.
        // Wait before starting the stable ID scan; don't reuse offsets across mutations.
        if (state.reindexOffset === 0) await this.index.awaitIdle();
        const page = await this.index.scanIds(state.reindexOffset, PAGE_SIZE);
        if (!page) {
          await tx.searchReindexCandidate.deleteMany({});
          return {
            appliedSynonymRevision: -1,
            reindexPhase: "QUEUED",
            reindexCursor: null,
            reindexOffset: 0,
            reindexIndexed: 0,
          };
        }
        const stale = await this.staleIds(tx, page.ids);
        if (stale.length) {
          await tx.searchReindexCandidate.createMany({
            data: stale.map((productId) => ({ productId })),
            skipDuplicates: true,
          });
        }
        return {
          reindexOffset: { increment: page.ids.length },
          reindexPhase: page.hasMore ? "SCANNING_INDEX" : "RECONCILING",
        };
      }
      case "RECONCILING": {
        const candidates = await tx.searchReindexCandidate.findMany({
          orderBy: { productId: "asc" },
          take: PAGE_SIZE,
        });
        if (!candidates.length)
          return { reindexPhase: "COMPLETE", reindexCompletedAt: new Date() };
        const ids = candidates.map(({ productId }) => productId);
        // Never delete from a generation/offset alone. Re-check each candidate against PostgreSQL.
        // A publication racing this read leaves a durable outbox revision to restore its document.
        const stale = await this.staleIds(tx, ids);
        await this.index.deleteDocuments(stale);
        await tx.searchReindexCandidate.deleteMany({ where: { productId: { in: ids } } });
        return {
          reindexRemoved: { increment: stale.length },
          ...(stale.length ? { lastIndexedAt: new Date() } : {}),
        };
      }
      default:
        return {};
    }
  }

  private async staleIds(tx: Prisma.TransactionClient, ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    const retained = await tx.product.findMany({
      where: { id: { in: ids }, ...searchableProduct },
      select: { id: true },
    });
    const published = new Set(retained.map(({ id }) => id));
    return ids.filter((id) => !published.has(id));
  }
}
