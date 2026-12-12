import type { StoreSettingsDto } from "@shopbns/types";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ApiError } from "../../lib/api";
import { SettingsPage } from "./SettingsPage";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../../env", () => ({ API_URL: "http://localhost:4000/v1" }));
vi.mock("../../lib/api", async (original) => ({
  ...(await original<typeof import("../../lib/api")>()),
  api: request,
}));

const settings: StoreSettingsDto = {
  id: "store",
  version: 1,
  updatedAt: "2026-01-01T00:00:00.000Z",
  shopName: "ShopWithBNS",
  address: null,
  phone: null,
  whatsappNumber: null,
  email: null,
  hours: null,
  mapUrl: null,
  deliveryEnabled: false,
  deliveryFlatFeePaise: 0,
  freeDeliveryThresholdPaise: null,
  storePickupEnabled: false,
  blockedPincodes: [],
  cashOnDeliveryEnabled: false,
  cashOnDeliveryLimitPaise: null,
  cashOnDeliveryFeePaise: 0,
  wholesaleProgramEnabled: false,
  wholesaleApplyLinkVisible: false,
};

beforeEach(() => {
  request.mockReset();
});

it("saves rupees as integer paise and suppresses duplicate submissions", async () => {
  let resolveSave: (data: StoreSettingsDto) => void = () => undefined;
  const pending = new Promise<StoreSettingsDto>((resolve) => {
    resolveSave = resolve;
  });
  request.mockImplementation((_path, init) =>
    init?.method === "PUT" ? pending : Promise.resolve(settings),
  );
  const user = userEvent.setup();
  render(<SettingsPage />);
  const amount = await screen.findByRole("textbox", { name: "Flat delivery fee (₹)" });
  await user.clear(amount);
  await user.type(amount, "23.08");
  await user.click(screen.getByRole("checkbox", { name: "Enable delivery" }));
  expect(screen.getByText("Unsaved changes")).toBeVisible();
  const form = screen.getByRole("button", { name: "Save changes" }).closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  const saves = request.mock.calls.filter(([, init]) => init?.method === "PUT");
  expect(saves).toHaveLength(1);
  expect(saves[0]?.[0]).toBe("/admin/settings");
  expect(JSON.parse(saves[0]?.[1].body)).toMatchObject({
    version: 1,
    deliveryFlatFeePaise: 2308,
    deliveryEnabled: true,
  });
  resolveSave({
    ...settings,
    version: 2,
    deliveryFlatFeePaise: 2308,
    deliveryEnabled: true,
  });
  expect(await screen.findByText("Changes saved")).toBeVisible();
});

it("keeps an edit on version conflict and only reloads it after confirmation", async () => {
  request
    .mockResolvedValueOnce(settings)
    .mockRejectedValueOnce(
      new ApiError(409, {
        code: "STALE_STORE_SETTINGS",
        message: "Reload settings before saving again.",
      }),
    )
    .mockResolvedValueOnce({ ...settings, version: 2, shopName: "Latest name" });
  const confirm = vi
    .spyOn(window, "confirm")
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true);
  const user = userEvent.setup();
  try {
    render(<SettingsPage />);
    const shop = await screen.findByRole("textbox", { name: "Shop name" });
    await user.clear(shop);
    await user.type(shop, "Unsaved shop name");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Reload settings before saving again.",
    );
    expect(shop).toHaveValue("Unsaved shop name");
    const reload = screen.getByRole("button", { name: "Reload latest" });
    await user.click(reload);
    expect(shop).toHaveValue("Unsaved shop name");
    await user.click(reload);
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Shop name" })).toHaveValue(
        "Latest name",
      ),
    );
  } finally {
    confirm.mockRestore();
  }
});
