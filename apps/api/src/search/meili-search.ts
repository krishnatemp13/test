import { Inject, Injectable } from "@nestjs/common";
import { setTimeout as delay } from "node:timers/promises";
import {
  SearchHit,
  type SearchFailureCode,
  type SearchSynonymGroups,
  type SearchTestQueryResponse,
} from "@shopbns/types";
import { z } from "zod";
import { SEARCH_CONFIG, type SearchConfig } from "./search-config";
import { HIT_FIELDS, type SearchDocument } from "./search-document";
import { meiliSynonyms } from "./search-synonyms";

const count = z.number().int().nonnegative();
const listDocuments = z.object({
  results: z.array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]+$/) })),
  offset: count,
  total: count,
});
const taskReceipt = z.object({ taskUid: count });
const pendingTasks = z.object({ results: z.array(z.object({ uid: count })).max(1) });
const task = z.object({
  status: z.enum(["enqueued", "processing", "succeeded", "failed", "canceled"]),
});
const searchResult = z.object({
  hits: z.array(SearchHit).max(20),
  processingTimeMs: count,
});
const multiResult = z.object({ results: z.array(searchResult).min(1).max(2) });
const indexStats = z.object({ numberOfDocuments: count });
const indexMissing = z.object({ code: z.literal("index_not_found") });
const READ_TIMEOUT_MS = 2_500;
const WRITE_TIMEOUT_MS = 8_000;
const TASK_TIMEOUT_MS = 30_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const RESULT_LIMIT = 20;

export class SearchIndexError extends Error {
  constructor(readonly code: SearchFailureCode) {
    super(code);
  }
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.body) throw new SearchIndexError("INDEX_RESPONSE_INVALID");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new SearchIndexError("INDEX_RESPONSE_INVALID");
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(body + decoder.decode()) as unknown;
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new SearchIndexError("INDEX_RESPONSE_INVALID");
    throw error;
  } finally {
    reader.releaseLock();
  }
}

@Injectable()
export class MeiliSearch {
  constructor(@Inject(SEARCH_CONFIG) private readonly config: SearchConfig | null) {}

  private get indexPath() {
    return `/indexes/${this.config?.index ?? ""}`;
  }

  private async request<T>(
    path: string,
    schema: z.ZodType<T>,
    options: {
      method?: "POST" | "PATCH";
      body?: unknown;
      missing?: true;
      timeout?: number;
    } = {},
  ): Promise<T | null> {
    if (!this.config) throw new SearchIndexError("INDEX_UNAVAILABLE");
    try {
      const response = await fetch(`${this.config.host}${path}`, {
        method: options.method,
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: AbortSignal.timeout(options.timeout ?? READ_TIMEOUT_MS),
        redirect: "error",
      });
      if (response.status === 404 && options.missing) {
        if (indexMissing.safeParse(await readJson(response)).success) return null;
        throw new SearchIndexError("INDEX_REJECTED");
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new SearchIndexError(
          response.status === 429 || response.status >= 500
            ? "INDEX_UNAVAILABLE"
            : "INDEX_REJECTED",
        );
      }
      const parsed = schema.safeParse(await readJson(response));
      if (!parsed.success) throw new SearchIndexError("INDEX_RESPONSE_INVALID");
      return parsed.data;
    } catch (error) {
      if (error instanceof SearchIndexError) throw error;
      throw new SearchIndexError("INDEX_UNAVAILABLE");
    }
  }

  private async mutate(
    path: string,
    method: "POST" | "PATCH",
    body: unknown,
    missing?: true,
  ) {
    const receipt = await this.request(path, taskReceipt, {
      method,
      body,
      missing,
      timeout: WRITE_TIMEOUT_MS,
    });
    if (!receipt) return;
    const deadline = Date.now() + TASK_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const result = await this.request(`/tasks/${receipt.taskUid}`, task, {
        timeout: Math.max(1, Math.min(READ_TIMEOUT_MS, deadline - Date.now())),
      });
      if (result?.status === "succeeded") return;
      if (result?.status === "failed" || result?.status === "canceled")
        throw new SearchIndexError("INDEX_TASK_FAILED");
      await delay(Math.max(0, Math.min(250, deadline - Date.now())));
    }
    throw new SearchIndexError("INDEX_TASK_TIMEOUT");
  }

  async applySettings(groups: SearchSynonymGroups) {
    if (!this.config) throw new SearchIndexError("INDEX_UNAVAILABLE");
    if ((await this.documentCount()) === null) {
      await this.mutate("/indexes", "POST", { uid: this.config.index, primaryKey: "id" });
    }
    await this.mutate(`${this.indexPath}/settings`, "PATCH", {
      displayedAttributes: HIT_FIELDS,
      searchableAttributes: [
        "name",
        "skus",
        "categoryNames",
        "parentCategoryNames",
        "variantValues",
        "tags",
        "shortDescription",
        "description",
      ],
      filterableAttributes: ["skus"],
      typoTolerance: {
        enabled: true,
        minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 },
        disableOnAttributes: ["skus"],
      },
      synonyms: meiliSynonyms(groups),
    });
  }

  async replaceDocuments(documents: SearchDocument[]) {
    if (!documents.length) return;
    // POST replaces the entire document; fields removed from the allowlist cannot linger.
    await this.mutate(`${this.indexPath}/documents?primaryKey=id`, "POST", documents);
  }

  async deleteDocuments(ids: string[]) {
    if (!ids.length) return;
    await this.mutate(`${this.indexPath}/documents/delete-batch`, "POST", ids, true);
  }

  async documentCount(): Promise<number | null> {
    const stats = await this.request(`${this.indexPath}/stats`, indexStats, {
      missing: true,
    });
    return stats?.numberOfDocuments ?? null;
  }

  async awaitIdle() {
    const deadline = Date.now() + TASK_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const result = await this.request(
        `/tasks?indexUids=${this.config?.index}&statuses=enqueued,processing&limit=1`,
        pendingTasks,
        {
          timeout: Math.max(1, Math.min(READ_TIMEOUT_MS, deadline - Date.now())),
        },
      );
      if (result?.results.length === 0) return;
      await delay(Math.max(0, Math.min(250, deadline - Date.now())));
    }
    throw new SearchIndexError("INDEX_TASK_TIMEOUT");
  }

  async scanIds(
    offset: number,
    limit: number,
  ): Promise<{ ids: string[]; hasMore: boolean } | null> {
    const page = await this.request(
      `${this.indexPath}/documents?fields=id&offset=${offset}&limit=${limit}`,
      listDocuments,
      { missing: true },
    );
    if (!page) return null;
    const ids = page.results.map(({ id }) => id);
    if (
      page.offset !== offset ||
      ids.length !== Math.min(limit, Math.max(0, page.total - offset)) ||
      new Set(ids).size !== ids.length
    ) {
      throw new SearchIndexError("INDEX_RESPONSE_INVALID");
    }
    return { ids, hasMore: offset + ids.length < page.total };
  }

  async search(query: string): Promise<SearchTestQueryResponse> {
    const search = { indexUid: this.config?.index, attributesToRetrieve: HIT_FIELDS };
    // Only the catalogue SKU alphabet can enter a filter expression.
    const exact = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(query);
    const queries = [
      { ...search, q: query, limit: RESULT_LIMIT },
      ...(exact
        ? [{ ...search, q: "", filter: `skus = "${query.toUpperCase()}"`, limit: 1 }]
        : []),
    ];
    const response = await this.request("/multi-search", multiResult, {
      method: "POST",
      body: { queries },
      missing: true,
    });
    if (!response) return { query, hits: [], processingTimeMs: 0 };
    const [normal, exactMatches] = response.results;
    if (!normal || response.results.length !== queries.length)
      throw new SearchIndexError("INDEX_RESPONSE_INVALID");
    const hits = new Map<string, SearchHit>();
    for (const hit of [...(exactMatches?.hits ?? []), ...normal.hits]) {
      if (!hits.has(hit.id)) hits.set(hit.id, hit);
    }
    return {
      query,
      hits: [...hits.values()].slice(0, RESULT_LIMIT),
      processingTimeMs: Math.max(
        ...response.results.map((result) => result.processingTimeMs),
      ),
    };
  }
}
