import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../lib/api";
import { CataloguePage } from "./CataloguePage";
import type { Parent, Product } from "./catalogueApi";

vi.mock("../../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/api")>()),
  api: vi.fn(),
}));
const request = vi.mocked(api);
const root = "/admin/catalogue";
const productPath = `${root}/products/poshak`;
const draft: Product = {
  id: "poshak",
  version: 1,
  name: "Cotton poshak",
  slug: "cotton-poshak",
  description: "",
  shortDescription: "",
  tags: [],
  attributes: {},
  optionDefinitions: [],
  seoTitle: null,
  seoDescription: null,
  youtubeUrl: null,
  sizeGuideId: null,
  categoryIds: [],
  primaryCategoryId: null,
  mediaIds: [],
  media: [],
  variants: [],
  status: "DRAFT",
  publishedAt: null,
};
const parent: Parent = {
  id: "shringar",
  version: 1,
  name: "Shringar",
  slug: "shringar",
  description: "",
  imageId: null,
  seoTitle: null,
  seoDescription: null,
  status: "DRAFT",
  sortOrder: 0,
  showInMenu: true,
};
const category = {
  id: "poshak-category",
  version: 1,
  name: "Poshak",
  slug: "poshak",
  parentId: parent.id,
  parent: { id: parent.id, name: parent.name, slug: parent.slug },
  description: "",
  imageId: null,
  status: "DRAFT",
  sortOrder: 0,
  filterKeys: [],
};
const summary = {
  id: draft.id,
  version: draft.version,
  name: draft.name,
  slug: draft.slug,
  status: draft.status,
  variantCount: 0,
  thumbnailUrl: null,
  primaryCategoryLabel: null,
};

function mount() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <CataloguePage />
    </QueryClientProvider>,
  );
}

type Handler = (path: string, init?: RequestInit) => unknown;
function respond(override?: Handler) {
  request.mockImplementation(async (path, init) => {
    const custom = override?.(path, init);
    if (custom !== undefined) return await custom;
    const url = new URL(path, "https://test.invalid");
    if (init?.method) throw new Error(`Unexpected ${init.method} ${path}`);
    if (url.pathname === productPath) return draft;
    if (url.pathname === `${root}/parents/${parent.id}`) return parent;
    const items =
      url.pathname === `${root}/products`
        ? [summary]
        : url.pathname === `${root}/categories`
          ? [category]
          : [];
    return {
      items,
      page: Number(url.searchParams.get("page")) || 1,
      pageSize: Number(url.searchParams.get("pageSize")) || 20,
      total: items.length,
    };
  });
}
const calls = (method: string, path: string) =>
  request.mock.calls.filter(([url, init]) => url === path && init?.method === method);
const body = (init?: RequestInit) => JSON.parse(init?.body as string);

async function openProduct() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: draft.name }));
  await screen.findByRole("textbox", { name: "Product name" });
  return user;
}

beforeEach(() => request.mockReset());
afterEach(() => vi.restoreAllMocks());

describe("catalogue workspace", () => {
  it("applies product search and filters, pages results, and loads category choices in batches of 100", async () => {
    respond((path) => {
      const url = new URL(path, "https://test.invalid");
      const page = Number(url.searchParams.get("page"));
      if (url.pathname === `${root}/categories`)
        return {
          items:
            page === 1
              ? [category]
              : [{ ...category, id: "jewellery", name: "Jewellery" }],
          page,
          pageSize: 100,
          total: 101,
        };
      if (url.pathname === `${root}/products`)
        return { items: [summary], page, pageSize: 20, total: 41 };
    });
    const user = userEvent.setup();
    mount();
    await screen.findByRole("option", { name: "Shringar / Jewellery" });
    expect(request.mock.calls.map(([url]) => url)).toContain(
      `${root}/categories?page=2&pageSize=100`,
    );
    await user.selectOptions(screen.getByLabelText("Category"), "jewellery");
    await user.selectOptions(screen.getByLabelText("Status"), "PUBLISHED");
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "poshak");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await user.click(await screen.findByRole("button", { name: "Next" }));
    expect(await screen.findByText("41 records. Page 2 of 3.")).toBeVisible();
    expect(request.mock.calls.map(([url]) => url)).toContain(
      `${root}/products?q=poshak&status=PUBLISHED&page=2&pageSize=20&categoryId=jewellery`,
    );
  });

  it("warns on unsaved navigation and sends one create request on repeat submission", async () => {
    let finish: (value: Parent) => void = () => {
      throw new Error("Save was not started");
    };
    respond((path, init) =>
      path === `${root}/parents` && init?.method === "POST"
        ? new Promise<Parent>((resolve) => {
            finish = resolve;
          })
        : undefined,
    );
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    mount();
    await user.click(screen.getByRole("button", { name: "Parent categories" }));
    await user.click(screen.getByRole("button", { name: "New parent category" }));
    const input = screen.getByRole("textbox", { name: "Name" });
    await user.type(input, parent.name);
    await user.click(screen.getByRole("button", { name: "Back to parent categories" }));
    expect(confirm).toHaveBeenCalledWith("Discard your unsaved catalogue changes?");
    expect(input).toHaveValue(parent.name);
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    const form = input.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(calls("POST", `${root}/parents`)).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Back to parent categories" }),
    ).toBeDisabled();
    await act(async () => {
      finish(parent);
    });
    expect(await screen.findByText("Parent category created.")).toBeVisible();
    expect(
      await screen.findByRole("heading", { name: "Edit parent category" }),
    ).toBeVisible();
  });

  it("shows all publication blockers, then publishes and unpublishes the saved version", async () => {
    let checks = 0;
    respond((path, init) => {
      if (path === `${productPath}/publish-check`)
        return {
          problems: checks++
            ? []
            : [
                { code: "MEDIA", message: "Attach at least one image." },
                { code: "VARIANT", message: "Add an active variant." },
              ],
        };
      if (path === `${productPath}/status`)
        return { ...draft, version: body(init).version + 1, status: body(init).status };
    });
    mount();
    const user = await openProduct();
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Attach at least one image.")).toBeVisible();
    expect(screen.getByText("Add an active variant.")).toBeVisible();
    expect(calls("POST", `${productPath}/status`)).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await user.click(await screen.findByRole("button", { name: "Unpublish" }));
    expect(await screen.findByText("Product moved to draft.")).toBeVisible();
    expect(calls("POST", `${productPath}/status`).map(([, init]) => body(init))).toEqual([
      { version: 1, status: "PUBLISHED" },
      { version: 2, status: "DRAFT" },
    ]);
  });

  it("rejects invalid uploads, attaches a valid image, and saves keyboard and dragged image order", async () => {
    const front = { id: "front", url: "/v1/media/front/400.webp", alt: "Front view" };
    const back = { id: "back", url: "/v1/media/back/400.webp", alt: "Back view" };
    const detail = { id: "detail", url: "/v1/media/detail/400.webp", alt: "Stitching" };
    const product = { ...draft, media: [front, back], mediaIds: [front.id, back.id] };
    respond((path, init) => {
      if (path === "/admin/media") return detail;
      if (path === productPath)
        return init?.method === "PATCH"
          ? { ...product, ...body(init), version: 2, media: [front, back, detail] }
          : product;
    });
    const { container } = mount();
    const user = await openProduct();
    const file = screen.getByLabelText("Image file");
    fireEvent.change(file, {
      target: { files: [new File(["bad"], "manual.pdf", { type: "application/pdf" })] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a JPEG, PNG or WebP image",
    );
    expect(calls("POST", "/admin/media")).toHaveLength(0);
    fireEvent.change(file, {
      target: { files: [new File(["image"], "stitching.png", { type: "image/png" })] },
    });
    await user.type(screen.getByLabelText(/Image alt text/), detail.alt);
    await user.click(screen.getByRole("button", { name: "Upload image" }));
    expect(await screen.findByText(detail.alt)).toBeVisible();
    const form = calls("POST", "/admin/media")[0]?.[1]?.body;
    expect(form).toBeInstanceOf(FormData);
    expect((form as FormData).get("alt")).toBe(detail.alt);
    expect(((form as FormData).get("file") as File).name).toBe("stitching.png");
    const earlier = screen.getByRole("button", { name: "Move Back view earlier" });
    earlier.focus();
    await user.keyboard("{Enter}");
    expect(
      within(screen.getByRole("list", { name: "Product image order" })).getAllByRole(
        "listitem",
      )[0],
    ).toHaveTextContent("Back viewCover image");
    const grips = screen.getAllByTitle("Drag to reorder");
    const transfer = { setData: vi.fn(), effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(grips[2]!, { dataTransfer: transfer });
    fireEvent.dragOver(grips[0]!.closest("li")!, { dataTransfer: transfer });
    fireEvent.drop(grips[0]!.closest("li")!, { dataTransfer: transfer });
    expect(container.querySelector("img[src*='/v1/media/detail/']")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save product" }));
    expect(await screen.findByText("Product saved.")).toBeVisible();
    expect(body(calls("PATCH", productPath)[0]?.[1])).toEqual({
      mediaIds: ["detail", "back", "front"],
      version: 1,
    });
  });

  it("creates a product with a primary category, shows its retail preview, and opens a draft copy", async () => {
    const copy = {
      ...draft,
      id: "copy",
      name: "Cotton poshak (copy)",
      slug: "cotton-poshak-copy",
    };
    let product = draft;
    respond((path, init) => {
      if (path === `${root}/products` && init?.method === "POST")
        return (product = { ...draft, ...body(init) });
      if (path === productPath) return product;
      if (path === `${productPath}/duplicate`) return copy;
      if (path === `${root}/products/copy`) return copy;
      if (path === `${productPath}/preview`)
        return {
          name: product.name,
          slug: product.slug,
          description: "Cotton fabric",
          images: [],
          breadcrumb: [{ name: "Poshak", slug: "poshak" }],
          variants: [
            {
              sku: "POSHAK-1",
              options: {},
              retailPricePaise: 39900,
              compareAtPricePaise: null,
              stockStatus: "LOW_STOCK",
            },
          ],
        };
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: "New product" }));
    await user.type(screen.getByRole("textbox", { name: "Product name" }), draft.name);
    await screen.findByRole("option", { name: "Shringar / Poshak" });
    await user.selectOptions(screen.getByLabelText("Add category"), category.id);
    await user.click(screen.getByRole("radio", { name: "Shringar / Poshak" }));
    await user.click(screen.getByRole("button", { name: "Create draft" }));
    expect(await screen.findByText("Product draft created.")).toBeVisible();
    expect(body(calls("POST", `${root}/products`)[0]?.[1])).toMatchObject({
      name: draft.name,
      primaryCategoryId: category.id,
      categoryIds: [category.id],
    });
    await user.click(
      await screen.findByRole("button", { name: "Preview retail details" }),
    );
    expect(await screen.findByText("Low stock")).toBeVisible();
    expect(screen.getByText("₹399.00")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Duplicate as draft" }));
    expect(await screen.findByDisplayValue(copy.name)).toBeVisible();
    expect(body(calls("POST", `${productPath}/duplicate`)[0]?.[1])).toEqual({});
  });

  it("creates, edits, orders and archives variants using paise and variant versions", async () => {
    const variantPath = `${productPath}/variants`;
    let product: Product = {
      ...draft,
      optionDefinitions: [{ name: "size", values: ["Small", "Large"] }],
      variants: [
        {
          id: "large",
          version: 1,
          sku: "POSHAK-2",
          options: { size: "Large" },
          retailPricePaise: 49900,
          wholesalePricePaise: null,
          compareAtPricePaise: null,
          wholesaleMinQty: 1,
          lowStockLevel: 5,
          weightGrams: null,
          sortOrder: 0,
          status: "ACTIVE",
        },
      ],
    };
    respond((path, init) => {
      if (path === productPath) return product;
      if (path === variantPath && init?.method === "POST") {
        product = {
          ...product,
          version: 2,
          variants: [...product.variants, { ...body(init), id: "small", version: 1 }],
        };
        return product;
      }
      if (init?.method === "PATCH" && path?.startsWith(`${variantPath}/`)) {
        product = {
          ...product,
          version: product.version + 1,
          variants: product.variants.map((variant) =>
            path.endsWith(`/${variant.id}`)
              ? { ...variant, ...body(init), version: variant.version + 1 }
              : variant,
          ),
        };
        return product;
      }
    });
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mount();
    await openProduct();
    await user.click(screen.getByRole("button", { name: "Add variant" }));
    await user.type(screen.getByRole("textbox", { name: "SKU" }), "POSHAK-1");
    await user.selectOptions(screen.getByLabelText("size"), "Small");
    await user.type(screen.getByRole("textbox", { name: "Retail price (₹)" }), "399.45");
    await user.type(
      screen.getByRole("textbox", { name: "Wholesale price (₹)" }),
      "349.01",
    );
    await user.click(screen.getByRole("button", { name: "Create variant" }));
    expect(await screen.findByText("Variant created.")).toBeVisible();
    expect(body(calls("POST", variantPath)[0]?.[1])).toMatchObject({
      sku: "POSHAK-1",
      options: { size: "Small" },
      retailPricePaise: 39945,
      wholesalePricePaise: 34901,
      lowStockLevel: 5,
    });
    await user.click(screen.getByRole("button", { name: "Edit POSHAK-1" }));
    const threshold = screen.getByRole("spinbutton", { name: "Low-stock threshold" });
    await user.clear(threshold);
    await user.type(threshold, "8");
    await user.click(screen.getByRole("button", { name: "Save variant" }));
    expect(await screen.findByText("Variant saved.")).toBeVisible();
    expect(body(calls("PATCH", `${variantPath}/small`)[0]?.[1])).toMatchObject({
      version: 1,
      lowStockLevel: 8,
    });
    await user.click(screen.getByRole("button", { name: "Move POSHAK-1 earlier" }));
    expect(await screen.findByText("Variant order updated.")).toBeVisible();
    expect(
      within(screen.getByRole("table")).getAllByRole("rowheader")[0],
    ).toHaveTextContent("POSHAK-1");
    await user.click(screen.getByRole("button", { name: "Archive POSHAK-1" }));
    expect(await screen.findByText("Variant archived.")).toBeVisible();
    expect(body(calls("PATCH", `${variantPath}/small`).at(-1)?.[1])).toEqual({
      version: 3,
      status: "ARCHIVED",
    });
  });
});
