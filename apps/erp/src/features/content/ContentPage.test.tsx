import type {
  StoreContentDto,
  StoreContentPreview,
  StoreContentUpdate,
} from "@shopbns/types";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ContentPage } from "./ContentPage";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../../env", () => ({ API_URL: "http://localhost:4000/v1" }));
vi.mock("../../lib/api", async (original) => ({
  ...(await original<typeof import("../../lib/api")>()),
  api: request,
}));

const empty: StoreContentDto = {
  id: "store",
  updatedAt: "2026-06-15T10:00:00.000Z",
  version: 1,
  references: [],
  announcement: { active: false, text: null, target: null },
  banners: [],
  featuredCategories: [],
  featuredProducts: [],
  menus: { HEADER: [], FOOTER: [] },
  pages: [],
};
const emptyPreview: StoreContentPreview = {
  asOf: "2026-06-15T10:00:00.000Z",
  business: {
    shopName: "ShopWithBNS",
    address: null,
    phone: null,
    whatsappNumber: null,
    email: null,
    hours: null,
    mapUrl: null,
  },
  wholesaleApplyLinkVisible: false,
  announcement: null,
  banners: [],
  featuredCategories: [],
  featuredProducts: [],
  menus: { HEADER: [], FOOTER: [] },
  pages: [],
};

beforeEach(() => {
  request.mockReset();
});

it("creates a structured policy page and previews only the saved publication", async () => {
  let saved = empty;
  request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/admin/content/preview")
      return {
        ...emptyPreview,
        pages: saved.pages
          .filter((page) => page.status === "PUBLISHED")
          .map(({ slug, title, kind, blocks }) => ({ slug, title, kind, blocks })),
      } satisfies StoreContentPreview;
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body)) as StoreContentUpdate;
      saved = { ...empty, ...body, version: 2 };
    }
    return saved;
  });
  const user = userEvent.setup();
  render(<ContentPage />);
  await user.click(await screen.findByRole("button", { name: "Pages" }));
  await user.click(screen.getByRole("button", { name: "Add page" }));
  await user.type(screen.getByRole("textbox", { name: "Page title" }), "Shipping policy");
  await user.type(screen.getByRole("textbox", { name: "Page slug" }), "shipping");
  await user.selectOptions(screen.getByRole("combobox", { name: "Page type" }), "POLICY");
  await user.selectOptions(
    screen.getByRole("combobox", { name: "Publication" }),
    "PUBLISHED",
  );
  await user.click(screen.getByRole("button", { name: "Add paragraph" }));
  await user.type(
    screen.getByRole("textbox", { name: "Paragraph 1" }),
    "We dispatch in two working days.",
  );
  await user.click(screen.getByRole("button", { name: "Preview saved content" }));
  const proof = screen.getByRole("complementary", { name: "Saved storefront preview" });
  expect(await within(proof).findByText("No pages are published.")).toBeVisible();
  expect(within(proof).getByText(/Save your changes to see them here/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(saved.pages[0]).toMatchObject({
    slug: "shipping",
    kind: "POLICY",
    blocks: [{ kind: "PARAGRAPH", text: "We dispatch in two working days." }],
  });
  await user.click(await within(proof).findByText("Shipping policy"));
  expect(within(proof).getByText("We dispatch in two working days.")).toBeVisible();
});

it("uses bounded reference results to add and reorder featured products", async () => {
  request.mockImplementation(async (path: string) =>
    path.startsWith("/admin/content/references?")
      ? {
          items: [
            {
              kind: "PRODUCT",
              id: "velvet",
              label: "Velvet poshak",
              detail: "velvet-poshak",
              status: "PUBLISHED",
            },
            {
              kind: "PRODUCT",
              id: "silk",
              label: "Silk poshak",
              detail: "silk-poshak",
              status: "DRAFT",
            },
          ],
        }
      : empty,
  );
  const user = userEvent.setup();
  render(<ContentPage />);
  await user.click(await screen.findByRole("button", { name: "Featured" }));
  const picker = screen.getByRole("group", { name: "Add product" });
  await user.click(within(picker).getByRole("button", { name: "Choose" }));
  await user.click(await within(picker).findByRole("button", { name: /Velvet poshak/ }));
  await user.click(within(picker).getByRole("button", { name: "Choose" }));
  await user.click(await within(picker).findByRole("button", { name: /Silk poshak/ }));
  await user.click(screen.getByRole("button", { name: "Move Silk poshak (draft) up" }));
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    expect.stringContaining("Silk poshak (draft)"),
    expect.stringContaining("Velvet poshak"),
  ]);
});
