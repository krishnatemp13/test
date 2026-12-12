import type {
  CustomerProfileResponse,
  WholesaleApplicationDetailResponse,
} from "@shopbns/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { api } from "../../lib/api";
import { CustomersPage } from "./CustomersPage";
import { WholesalePage } from "./WholesalePage";

vi.mock("../../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/api")>()),
  api: vi.fn(),
}));

const instant = "2026-12-10T12:00:00.000Z";
const customer: CustomerProfileResponse = {
  id: "customer_1",
  name: "Aarti Kumar",
  email: "aarti@example.test",
  whatsappNumber: "+919123456789",
  status: "ACTIVE",
  wholesaleStatus: "NONE",
  createdAt: instant,
  updatedAt: instant,
  version: 1,
  emailVerifiedAt: null,
  blockedAt: null,
  blockReason: null,
  pendingApplicationId: null,
  wholesaleReapplyAt: null,
};
const empty = { items: [], page: 1, limit: 25, total: 0 };
const mockApi = vi.mocked(api);

function mount(page: ReactNode, path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  mockApi.mockReset();
});

it("grants and revokes directly, prevents double submit, and reflects each returned status", async () => {
  let profile = customer;
  mockApi.mockImplementation(async (url) => {
    if (url.endsWith("wholesale/grant"))
      profile = { ...profile, wholesaleStatus: "APPROVED", version: 2 };
    if (url.endsWith("wholesale/revoke"))
      profile = {
        ...profile,
        wholesaleStatus: "REVOKED",
        version: 3,
        wholesaleReapplyAt: instant,
      };
    return url.includes("?") ? empty : profile;
  });
  const user = mount(<CustomersPage />, "/customers?customer=customer_1");
  await user.click(await screen.findByRole("button", { name: "Grant wholesale access" }));
  const grant = screen.getByRole("button", { name: "Confirm grant" });
  expect(grant).toBeDisabled();
  await user.type(
    screen.getByRole("textbox", { name: "Reason (required)" }),
    "Known regular buyer",
  );
  await user.dblClick(grant);
  expect(await screen.findByText("Wholesale access granted.")).toBeInTheDocument();
  const grantRequests = mockApi.mock.calls.filter(([path]) =>
    path.endsWith("wholesale/grant"),
  );
  expect(grantRequests).toHaveLength(1);
  expect(JSON.parse(String(grantRequests[0]?.[1]?.body))).toEqual({
    expectedVersion: 1,
    reason: "Known regular buyer",
  });

  await user.click(screen.getByRole("button", { name: "Revoke wholesale access" }));
  await user.type(
    screen.getByRole("textbox", { name: "Reason (required)" }),
    "Terms changed",
  );
  await user.click(
    screen.getByRole("checkbox", { name: "Allow the customer to reapply" }),
  );
  await user.click(screen.getByRole("button", { name: "Confirm revoke" }));
  expect(await screen.findByText("Wholesale access revoked.")).toBeInTheDocument();
  const revoke = mockApi.mock.calls.find(([path]) => path.endsWith("wholesale/revoke"));
  expect(JSON.parse(String(revoke?.[1]?.body))).toEqual({
    expectedVersion: 2,
    reason: "Terms changed",
    allowReapply: true,
  });
  expect(
    screen.queryByRole("button", { name: "Grant wholesale access" }),
  ).not.toBeInTheDocument();
});

it("searches through a private POST body and opens the matched profile", async () => {
  mockApi.mockImplementation(async (url) =>
    url === "/admin/customers/search"
      ? { ...empty, items: [customer], total: 1 }
      : url.endsWith(customer.id)
        ? customer
        : empty,
  );
  const user = mount(<CustomersPage />, "/customers");
  await user.type(
    screen.getByRole("searchbox", { name: "Name, email or WhatsApp" }),
    customer.email,
  );
  await user.click(screen.getByRole("button", { name: "Search" }));
  const link = await screen.findByRole("link", { name: customer.name });
  const search = mockApi.mock.calls.find(([path]) => path === "/admin/customers/search");
  expect(search?.[1]?.method).toBe("POST");
  expect(JSON.parse(String(search?.[1]?.body))).toEqual({ page: 1, q: customer.email });
  await user.click(link);
  expect(await screen.findByRole("heading", { name: customer.name })).toBeInTheDocument();
});

it("requires a rejection reason and records an optional internal review note", async () => {
  let application: WholesaleApplicationDetailResponse = {
    id: "application_1",
    customer: { ...customer, wholesaleStatus: "REQUESTED" },
    businessName: "Aarti Pooja Shop",
    city: "Udaipur",
    state: "Rajasthan",
    status: "REQUESTED",
    buyerType: "RETAIL_SHOP",
    categoriesInterested: ["Shringar"],
    expectedMonthlyOrderValue: null,
    gstNumber: null,
    applicantNote: null,
    reviewedAt: null,
    reviewedByAdminId: null,
    decisionReason: null,
    createdAt: instant,
  };
  mockApi.mockImplementation(async (url) => {
    if (url.endsWith("/reject"))
      application = {
        ...application,
        status: "REJECTED",
        reviewedAt: instant,
        reviewedByAdminId: "admin_1",
        decisionReason: "Confirm shop details",
        customer: { ...application.customer, wholesaleStatus: "REJECTED", version: 2 },
      };
    return application;
  });
  const user = mount(<WholesalePage />, "/wholesale?application=application_1");
  await user.click(await screen.findByRole("button", { name: "Reject application" }));
  expect(screen.getByRole("button", { name: "Confirm rejection" })).toBeDisabled();
  await user.type(
    screen.getByRole("textbox", { name: "Rejection reason (required)" }),
    "Confirm shop details",
  );
  await user.type(
    screen.getByRole("textbox", { name: "Internal note (optional)" }),
    "Follow up after next call",
  );
  await user.click(screen.getByRole("button", { name: "Confirm rejection" }));
  expect(await screen.findByText("Application rejected.")).toBeInTheDocument();
  const rejection = mockApi.mock.calls.find(([path]) => path.endsWith("/reject"));
  expect(JSON.parse(String(rejection?.[1]?.body))).toEqual({
    expectedVersion: 1,
    reason: "Confirm shop details",
    internalNote: "Follow up after next call",
  });
  expect(
    screen.queryByRole("button", { name: "Approve application" }),
  ).not.toBeInTheDocument();
});
