import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { InventoryItemDto } from "@shopbns/types";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, ApiError } from "../../lib/api";
import { InventoryPage } from "./InventoryPage";

vi.mock("../../env", () => ({ API_URL: "http://example.invalid/v1" }));
vi.mock("../../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/api")>()),
  api: vi.fn(),
}));

const variant: InventoryItemDto = {
  variantId: "v1",
  variantStatus: "ACTIVE",
  sku: "BRASS-03",
  options: { Size: "3" },
  productId: "p1",
  productName: "Brass bell",
  onHand: 7,
  held: 3,
  available: 4,
  lowStockLevel: 5,
  stockStatus: "LOW_STOCK",
  version: 2,
  updatedAt: "2026-01-01T00:00:00Z",
};
const defaultList = { items: [variant], nextCursor: null };
const mockedApi = vi.mocked(api);

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <InventoryPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockedApi.mockReset();
  // Native dialog semantics are supplied by the browser; jsdom lacks the modal methods.
  if (typeof HTMLDialogElement.prototype.showModal !== "function") {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  }
});

it("supports stock filters, server search, and bounded next/previous navigation", async () => {
  mockedApi.mockImplementation(async (path) =>
    path.includes("cursor=v1")
      ? { items: [{ ...variant, variantId: "v2", sku: "BRASS-04" }], nextCursor: null }
      : { ...defaultList, nextCursor: "v1" },
  );
  const user = userEvent.setup();
  renderPage();
  expect(await screen.findByText("BRASS-03")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Low stock" }));
  await user.type(screen.getByRole("searchbox"), "Brass bell");
  await user.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() =>
    expect(mockedApi).toHaveBeenCalledWith(
      "/admin/inventory?q=Brass+bell&status=LOW_STOCK",
      expect.anything(),
    ),
  );
  await user.click(await screen.findByRole("button", { name: "Next" }));
  expect(await screen.findByText("BRASS-04")).toBeInTheDocument();
  expect(screen.getByText("Page 2")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Previous" }));
  expect(await screen.findByText("BRASS-03")).toBeInTheDocument();
});

it("validates reason and held stock, then posts once only after confirming the diff", async () => {
  mockedApi.mockImplementation(async (path) =>
    path.endsWith("adjustments") ? { item: { ...variant, onHand: 9 } } : defaultList,
  );
  const user = userEvent.setup();
  renderPage();
  await user.click(
    await screen.findByRole("button", { name: "Adjust stock for BRASS-03" }),
  );
  const dialog = screen.getByRole("dialog", { name: "Adjust stock" });
  const amount = within(dialog).getByLabelText("Change to on-hand stock");
  await user.type(amount, "-5");
  await user.click(within(dialog).getByRole("button", { name: "Review adjustment" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("Choose a reason");
  await user.selectOptions(within(dialog).getByLabelText("Reason"), "RECEIVED");
  await user.click(within(dialog).getByRole("button", { name: "Review adjustment" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("3 held units");
  await user.clear(amount);
  await user.type(amount, "+2");
  await user.click(within(dialog).getByRole("button", { name: "Review adjustment" }));
  expect(within(dialog).getByText("Final on hand").parentElement).toHaveTextContent("9");
  expect(
    mockedApi.mock.calls.filter(([path]) => path.endsWith("adjustments")),
  ).toHaveLength(0);
  await user.click(within(dialog).getByRole("button", { name: "Confirm adjustment" }));
  expect(
    await screen.findByText("Stock adjusted. BRASS-03 now has 9 on hand."),
  ).toBeInTheDocument();
  const writes = mockedApi.mock.calls.filter(([path]) => path.endsWith("adjustments"));
  expect(writes).toHaveLength(1);
  expect(JSON.parse(String(writes[0]?.[1]?.body))).toMatchObject({
    delta: 2,
    reason: "RECEIVED",
    expectedVersion: 2,
  });
});

it("shows movement history with the recorded reason and administrator", async () => {
  mockedApi.mockImplementation(async (path) =>
    path.endsWith("movements")
      ? {
          movements: [
            {
              id: "m1",
              variantId: "v1",
              previousOnHand: 5,
              delta: 2,
              finalOnHand: 7,
              reason: "RECEIVED",
              note: "Delivery #81",
              actorType: "ADMIN",
              actorId: "a1",
              actorName: "Stockkeeper",
              createdAt: "2026-01-01T00:00:00Z",
            },
          ],
          nextCursor: null,
        }
      : defaultList,
  );
  const user = userEvent.setup();
  renderPage();
  await user.click(
    await screen.findByRole("button", { name: "Stock history for BRASS-03" }),
  );
  const dialog = screen.getByRole("dialog", { name: "Stock history" });
  expect(await within(dialog).findByText("Delivery #81")).toBeInTheDocument();
  expect(within(dialog).getByText("Stockkeeper")).toBeInTheDocument();
  expect(within(dialog).getByText("+2")).toBeInTheDocument();
});

it("shows CSV errors and never applies an invalid or stale preview", async () => {
  const csv = "sku,onHand\nBRASS-03,9";
  const file = new File([csv], "stock.csv", { type: "text/csv" });
  const user = userEvent.setup();
  let previews = 0;
  mockedApi.mockImplementation(async (path) => {
    if (path.endsWith("csv/preview")) {
      previews++;
      return previews === 1
        ? {
            rows: [],
            errors: [
              {
                line: 2,
                code: "UNKNOWN_SKU",
                message: "No inventory record matches this SKU.",
              },
            ],
            changedCount: 0,
            previewToken: null,
          }
        : {
            rows: [
              {
                line: 2,
                sku: "BRASS-03",
                previousOnHand: 7,
                held: 3,
                delta: 2,
                finalOnHand: 9,
              },
            ],
            errors: [],
            changedCount: 1,
            previewToken: "preview-proof",
          };
    }
    if (path.endsWith("csv/apply"))
      throw new ApiError(409, {
        code: "INVENTORY_PREVIEW_STALE",
        message: "Preview this CSV again.",
      });
    return defaultList;
  });
  renderPage();
  await user.click(screen.getByRole("button", { name: "Import CSV" }));
  const dialog = screen.getByRole("dialog", { name: "Import stock from CSV" });
  await user.upload(within(dialog).getByLabelText("Stock counts CSV"), file);
  await user.click(within(dialog).getByRole("button", { name: "Preview CSV" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Line 2");
  expect(
    within(dialog).queryByRole("button", { name: "Apply CSV changes" }),
  ).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Preview CSV" }));
  expect(await within(dialog).findByText(/1 row will change/)).toBeInTheDocument();
  expect(
    mockedApi.mock.calls.filter(([path]) => path.endsWith("csv/apply")),
  ).toHaveLength(0);
  await user.click(within(dialog).getByRole("button", { name: "Apply CSV changes" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Preview this CSV again.",
  );
  expect(
    within(dialog).queryByRole("button", { name: "Apply CSV changes" }),
  ).not.toBeInTheDocument();
  const writes = mockedApi.mock.calls.filter(([path]) => path.endsWith("csv/apply"));
  expect(writes).toHaveLength(1);
  expect(JSON.parse(String(writes[0]?.[1]?.body))).toEqual({
    csv,
    previewToken: "preview-proof",
  });
});
