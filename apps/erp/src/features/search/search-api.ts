import type {
  SearchFailuresResponse,
  SearchReindex,
  SearchStatusResponse,
  SearchSynonymsBody,
  SearchSynonymsResponse,
  SearchTestQueryResponse,
} from "@shopbns/types";
import { api } from "../../lib/api";

const base = "/admin/search";
export const searchKeys = {
  status: ["search", "status"] as const,
  failures: ["search", "failures"] as const,
  synonyms: ["search", "synonyms"] as const,
};

export const searchApi = {
  status: (signal: AbortSignal) =>
    api<SearchStatusResponse>(`${base}/status`, { signal }),
  failures: (signal: AbortSignal) =>
    api<SearchFailuresResponse>(`${base}/failures`, { signal }),
  synonyms: (signal: AbortSignal) =>
    api<SearchSynonymsResponse>(`${base}/synonyms`, { signal }),
  saveSynonyms: (input: SearchSynonymsBody) =>
    api<SearchSynonymsResponse>(`${base}/synonyms`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  reindex: () => api<SearchReindex>(`${base}/reindex`, { method: "POST", body: "{}" }),
  testQuery: (query: string) =>
    api<SearchTestQueryResponse>(`${base}/test-query`, {
      method: "POST",
      body: JSON.stringify({ query }),
    }),
};

export const secondaryButton =
  "min-h-11 rounded-md border border-brand-sand bg-white px-3 text-sm font-semibold text-green-800 hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-60";
