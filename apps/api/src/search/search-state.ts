import type { Prisma, SearchIndexState } from "@prisma/client";
import {
  SearchSynonymGroups,
  type SearchReindex,
  type SearchSynonymsResponse,
} from "@shopbns/types";

export const SEARCH_STATE_ID = "catalogue";

type StateClient = Pick<Prisma.TransactionClient, "searchIndexState">;

export async function ensureSearchState(db: StateClient): Promise<SearchIndexState> {
  const where = { id: SEARCH_STATE_ID };
  const existing = await db.searchIndexState.findUnique({ where });
  if (existing) return existing;
  await db.searchIndexState.createMany({ data: where, skipDuplicates: true });
  return db.searchIndexState.findUniqueOrThrow({ where });
}

export function reindexDto(state: SearchIndexState | null): SearchReindex {
  return {
    phase: state?.reindexPhase ?? "IDLE",
    requestedAt: state?.reindexRequestedAt?.toISOString() ?? null,
    startedAt: state?.reindexStartedAt?.toISOString() ?? null,
    completedAt: state?.reindexCompletedAt?.toISOString() ?? null,
    retryAt: state?.reindexRetryAt?.toISOString() ?? null,
    indexed: state?.reindexIndexed ?? 0,
    removed: state?.reindexRemoved ?? 0,
  };
}

export function synonymsDto(state: SearchIndexState | null): SearchSynonymsResponse {
  return {
    groups: state ? SearchSynonymGroups.parse(state.synonymGroups) : [],
    version: state?.synonymRevision ?? 0,
    appliedVersion:
      state && state.appliedSynonymRevision >= 0 ? state.appliedSynonymRevision : null,
  };
}
