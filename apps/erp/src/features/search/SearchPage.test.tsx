import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { SearchHit, SearchReindex, SearchStatusResponse } from "@shopbns/types";
import { api } from "../../lib/api";
import { SearchPage } from "./SearchPage";

vi.mock("../../lib/api", () => ({ api: vi.fn(), ApiError: class extends Error {} }));
const mockedApi = vi.mocked(api);
const idle: SearchReindex = {
  phase: "IDLE",
  requestedAt: null,
  startedAt: null,
  completedAt: null,
  retryAt: null,
  indexed: 0,
  removed: 0,
};
const hit: SearchHit = {
  id: "p1",
  slug: "besan-ladoo",
  name: "Besan ladoo",
  shortDescription: "",
  categoryNames: ["Ladoo"],
  parentCategoryNames: ["Sweets"],
  skus: ["LADOO-500"],
  variantValues: ["500 g"],
  retailPriceFromPaise: 25_000,
  inStock: true,
};

function renderPage(health: SearchStatusResponse["health"] = "AVAILABLE") {
  let reindex = idle;
  let groups = [["ladoo", "laddu"]];
  let version = 2;
  mockedApi.mockImplementation(async (path, options) => {
    switch (path) {
      case "/admin/search/status":
        return {
          health,
          index: "products",
          documentCount: 1,
          pendingProducts: 0,
          failedProducts: 0,
          lastIndexedAt: null,
          reindex,
        };
      case "/admin/search/failures":
        return { items: [] };
      case "/admin/search/synonyms": {
        if (options?.method === "PUT") {
          groups = JSON.parse(String(options.body)).groups;
          version += 1;
        }
        return { version, appliedVersion: 2, groups };
      }
      case "/admin/search/reindex":
        reindex = { ...idle, phase: "QUEUED" };
        return reindex;
      case "/admin/search/test-query":
        return { query: "LADOO-500", processingTimeMs: 4, hits: [hit] };
      default:
        throw new Error(`Unexpected route: ${path}`);
    }
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SearchPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockedApi.mockReset();
});

it("displays ranked results and requires confirmation before requesting reindex", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText("Search engine available.");
  await user.type(screen.getByRole("searchbox", { name: "Search term" }), "LADOO-500");
  await user.click(screen.getByRole("button", { name: "Run query" }));
  expect(
    within(await screen.findByRole("list", { name: "Ranked search matches" })).getByText(
      "Besan ladoo",
    ),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Full reindex" }));
  expect(mockedApi).not.toHaveBeenCalledWith("/admin/search/reindex", expect.anything());
  await user.click(screen.getByRole("button", { name: "Queue full reindex" }));
  await screen.findByText("Full reindex requested.");
  expect(screen.getByRole("button", { name: "Full reindex" })).toBeDisabled();
});

it("edits synonyms using the loaded version and validates incomplete groups", async () => {
  const user = userEvent.setup();
  renderPage();
  const group = await screen.findByRole("textbox", { name: "Group 1" });
  await user.clear(group);
  await user.type(group, "ladoo");
  await user.click(screen.getByRole("button", { name: "Save synonyms" }));
  expect(screen.getByText(/Group 1 needs 2 to 12 terms/)).toBeVisible();
  await user.type(group, "{Enter}laddu{Enter}laddoo");
  await user.click(screen.getByRole("button", { name: "Save synonyms" }));
  await waitFor(() =>
    expect(mockedApi).toHaveBeenCalledWith("/admin/search/synonyms", {
      method: "PUT",
      body: JSON.stringify({ groups: [["ladoo", "laddu", "laddoo"]], version: 2 }),
    }),
  );
  expect(await screen.findByText("Saved groups are waiting to be applied")).toBeVisible();
});

it("disables query and reindex actions while search is not configured", async () => {
  const user = userEvent.setup();
  renderPage("DISABLED");
  await screen.findByText("Search not configured.");
  await user.type(screen.getByRole("searchbox", { name: "Search term" }), "ladoo");
  expect(screen.getByRole("button", { name: "Run query" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Full reindex" })).toBeDisabled();
});
