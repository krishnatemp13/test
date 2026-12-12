import { z } from "zod";

const count = z.number().int().nonnegative();
const date = z.string().datetime();
const text = z.string();

export const SearchHit = z
  .object({
    id: text,
    slug: text,
    name: text,
    shortDescription: text,
    categoryNames: z.array(text),
    parentCategoryNames: z.array(text),
    skus: z.array(text),
    variantValues: z.array(text),
    retailPriceFromPaise: z.number().int().positive(),
    inStock: z.boolean(),
  })
  .strict();
export type SearchHit = z.infer<typeof SearchHit>;

export const SearchTestQueryBody = z
  .object({
    query: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .refine((value) => !value.includes("\0")),
  })
  .strict();
export type SearchTestQueryBody = z.infer<typeof SearchTestQueryBody>;

export const SearchTestQueryResponse = z
  .object({ query: text, processingTimeMs: count, hits: z.array(SearchHit).max(20) })
  .strict();
export type SearchTestQueryResponse = z.infer<typeof SearchTestQueryResponse>;

export const SearchSynonymGroups = z
  .array(z.array(z.string().min(1).max(80)).min(2).max(12))
  .max(100);
export type SearchSynonymGroups = z.infer<typeof SearchSynonymGroups>;

export const SearchSynonymsBody = z
  .object({ version: count, groups: SearchSynonymGroups })
  .strict();
export type SearchSynonymsBody = z.infer<typeof SearchSynonymsBody>;

export const SearchSynonymsResponse = SearchSynonymsBody.extend({
  appliedVersion: count.nullable(),
}).strict();
export type SearchSynonymsResponse = z.infer<typeof SearchSynonymsResponse>;

export const SearchReindex = z
  .object({
    phase: z.enum([
      "IDLE",
      "QUEUED",
      "INDEXING",
      "SCANNING_INDEX",
      "RECONCILING",
      "COMPLETE",
    ]),
    requestedAt: date.nullable(),
    startedAt: date.nullable(),
    completedAt: date.nullable(),
    retryAt: date.nullable(),
    indexed: count,
    removed: count,
  })
  .strict();
export type SearchReindex = z.infer<typeof SearchReindex>;
export const SearchReindexBody = z.object({}).strict();

export const SearchStatusResponse = z
  .object({
    health: z.enum(["DISABLED", "AVAILABLE", "UNAVAILABLE"]),
    index: text.nullable(),
    documentCount: count.nullable(),
    pendingProducts: count,
    failedProducts: count,
    lastIndexedAt: date.nullable(),
    reindex: SearchReindex,
  })
  .strict();
export type SearchStatusResponse = z.infer<typeof SearchStatusResponse>;

export const SearchFailureCode = z.enum([
  "INDEX_UNAVAILABLE",
  "INDEX_REJECTED",
  "INDEX_TASK_FAILED",
  "INDEX_TASK_TIMEOUT",
  "INDEX_RESPONSE_INVALID",
  "SEARCH_INTERNAL_ERROR",
]);
export type SearchFailureCode = z.infer<typeof SearchFailureCode>;

const failure = z.object({
  code: SearchFailureCode,
  attempts: count,
  failedAt: date,
  retryAt: date,
});
export const SearchFailure = z.discriminatedUnion("scope", [
  failure.extend({ scope: z.literal("PRODUCT"), productId: text }).strict(),
  failure.extend({ scope: z.literal("SYNONYMS") }).strict(),
  failure.extend({ scope: z.literal("REINDEX") }).strict(),
]);
export type SearchFailure = z.infer<typeof SearchFailure>;

export const SearchFailuresResponse = z
  .object({ items: z.array(SearchFailure) })
  .strict();
export type SearchFailuresResponse = z.infer<typeof SearchFailuresResponse>;
