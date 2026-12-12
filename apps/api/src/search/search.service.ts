import {
  ConflictException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  SearchFailureCode,
  type SearchFailure,
  type SearchFailuresResponse,
  type SearchReindex,
  type SearchStatusResponse,
  type SearchSynonymsBody,
  type SearchSynonymsResponse,
  type SearchTestQueryBody,
  type SearchTestQueryResponse,
} from "@shopbns/types";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { MeiliSearch, SearchIndexError } from "./meili-search";
import { SEARCH_CONFIG, type SearchConfig } from "./search-config";
import {
  SEARCH_STATE_ID,
  ensureSearchState,
  reindexDto,
  synonymsDto,
} from "./search-state";
import { normalizeSynonyms } from "./search-synonyms";

const where = { id: SEARCH_STATE_ID };
const disabled = () =>
  new ServiceUnavailableException({
    code: "SEARCH_DISABLED",
    message: "Search is not configured on this server.",
  });

function failure(code: string | null, attempts: number, failedAt: Date, retryAt: Date) {
  return {
    code: SearchFailureCode.catch("SEARCH_INTERNAL_ERROR").parse(code),
    attempts,
    failedAt: failedAt.toISOString(),
    retryAt: retryAt.toISOString(),
  };
}

@Injectable()
export class SearchService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditService,
    private readonly index: MeiliSearch,
    @Inject(SEARCH_CONFIG) private readonly config: SearchConfig | null,
  ) {}

  async status(): Promise<SearchStatusResponse> {
    const [state, pending, documentCount] = await Promise.all([
      this.db.searchIndexState.findUnique({ where }),
      this.db.searchOutbox.groupBy({ by: ["lastFailureCode"], _count: { _all: true } }),
      this.config
        ? this.index
            .documentCount()
            .then((count) => count ?? 0)
            .catch(() => null)
        : null,
    ]);
    return {
      health: !this.config
        ? "DISABLED"
        : documentCount === null
          ? "UNAVAILABLE"
          : "AVAILABLE",
      index: this.config?.index ?? null,
      documentCount,
      pendingProducts: pending.reduce((total, group) => total + group._count._all, 0),
      failedProducts: pending.reduce(
        (total, group) => total + (group.lastFailureCode ? group._count._all : 0),
        0,
      ),
      lastIndexedAt: state?.lastIndexedAt?.toISOString() ?? null,
      reindex: reindexDto(state),
    };
  }

  async listFailures(): Promise<SearchFailuresResponse> {
    const [state, rows] = await Promise.all([
      this.db.searchIndexState.findUnique({ where }),
      this.db.searchOutbox.findMany({
        where: { lastFailedAt: { not: null } },
        orderBy: [{ lastFailedAt: "desc" }, { productId: "asc" }],
        take: 50,
      }),
    ]);
    const items: SearchFailure[] = [];
    if (state?.settingsFailedAt && state.settingsRetryAt) {
      items.push({
        scope: "SYNONYMS",
        ...failure(
          state.settingsFailureCode,
          state.settingsAttempts,
          state.settingsFailedAt,
          state.settingsRetryAt,
        ),
      });
    }
    if (state?.reindexFailedAt && state.reindexRetryAt) {
      items.push({
        scope: "REINDEX",
        ...failure(
          state.reindexFailureCode,
          state.reindexAttempts,
          state.reindexFailedAt,
          state.reindexRetryAt,
        ),
      });
    }
    for (const row of rows) {
      if (row.lastFailedAt) {
        items.push({
          scope: "PRODUCT",
          productId: row.productId,
          ...failure(
            row.lastFailureCode,
            row.attempts,
            row.lastFailedAt,
            row.availableAt,
          ),
        });
      }
    }
    return { items };
  }

  async getSynonyms(): Promise<SearchSynonymsResponse> {
    return synonymsDto(await this.db.searchIndexState.findUnique({ where }));
  }

  async saveSynonyms(
    adminId: string,
    input: SearchSynonymsBody,
  ): Promise<SearchSynonymsResponse> {
    const groups = normalizeSynonyms(input.groups);
    return this.db.$transaction(async (tx) => {
      await ensureSearchState(tx);
      const updated = await tx.searchIndexState.updateMany({
        where: { ...where, synonymRevision: input.version },
        data: {
          synonymGroups: groups,
          synonymRevision: { increment: 1 },
          settingsAttempts: 0,
          settingsRetryAt: null,
          settingsFailureCode: null,
          settingsFailedAt: null,
        },
      });
      if (!updated.count)
        throw new ConflictException({
          code: "SEARCH_SYNONYMS_VERSION_CONFLICT",
          message:
            "Synonyms changed in another session. Load the latest groups before saving.",
        });
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId: adminId,
          action: "search.synonyms.update",
          entityType: "SearchIndex",
          entityId: SEARCH_STATE_ID,
          metadata: { version: input.version + 1, groupCount: groups.length },
        },
        tx,
      );
      return synonymsDto(await tx.searchIndexState.findUniqueOrThrow({ where }));
    });
  }

  async requestReindex(adminId: string): Promise<SearchReindex> {
    if (!this.config) throw disabled();
    return this.db.$transaction(async (tx) => {
      await ensureSearchState(tx);
      const updated = await tx.searchIndexState.updateMany({
        where: { ...where, reindexPhase: { in: ["IDLE", "COMPLETE"] } },
        data: {
          appliedSynonymRevision: -1,
          settingsAttempts: 0,
          settingsRetryAt: null,
          settingsFailureCode: null,
          settingsFailedAt: null,
          reindexPhase: "QUEUED",
          reindexRequestedAt: new Date(),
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
        },
      });
      if (!updated.count)
        throw new ConflictException({
          code: "SEARCH_REINDEX_IN_PROGRESS",
          message: "A full reindex is already queued or running.",
        });
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId: adminId,
          action: "search.reindex.request",
          entityType: "SearchIndex",
          entityId: SEARCH_STATE_ID,
          metadata: { index: this.config?.index },
        },
        tx,
      );
      return reindexDto(await tx.searchIndexState.findUniqueOrThrow({ where }));
    });
  }

  async testQuery(input: SearchTestQueryBody): Promise<SearchTestQueryResponse> {
    if (!this.config) throw disabled();
    try {
      return await this.index.search(input.query);
    } catch (error) {
      if (!(error instanceof SearchIndexError)) throw error;
      throw new ServiceUnavailableException({
        code: error.code,
        message:
          "The catalogue index could not run this query. Check its status and try again.",
      });
    }
  }
}
