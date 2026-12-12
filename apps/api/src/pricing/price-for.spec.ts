import { priceFor, type PricingCustomer } from "./price-for";

const variant = {
  retailPricePaise: 29900,
  wholesalePricePaise: 18000,
  wholesaleMinQty: 6,
  status: "ACTIVE",
} as const;
const approved = { status: "ACTIVE", wholesaleStatus: "APPROVED" } as const;
const enabled = { wholesaleProgramEnabled: true };
const retail = { unitPricePaise: 29900, priceType: "RETAIL" };

describe("priceFor", () => {
  test("applies wholesale starting at the variant minimum", () => {
    expect(priceFor(variant, 5, approved, enabled)).toEqual(retail);
    expect(priceFor(variant, 6, approved, enabled)).toEqual({
      unitPricePaise: 18000,
      priceType: "WHOLESALE",
    });
  });
  test.each<PricingCustomer | null>([
    null,
    { status: "ACTIVE", wholesaleStatus: "NONE" },
    { status: "ACTIVE", wholesaleStatus: "REQUESTED" },
    { status: "ACTIVE", wholesaleStatus: "REJECTED" },
    { status: "ACTIVE", wholesaleStatus: "REVOKED" },
    { status: "BLOCKED", wholesaleStatus: "APPROVED" },
  ])("falls back to retail without eligible access (%p)", (customer) => {
    expect(priceFor(variant, 10, customer, enabled)).toEqual(retail);
  });
  test("falls back immediately when the program is disabled or the variant has no wholesale price", () => {
    expect(priceFor(variant, 10, approved, { wholesaleProgramEnabled: false })).toEqual(
      retail,
    );
    expect(
      priceFor({ ...variant, wholesalePricePaise: null }, 10, approved, enabled),
    ).toEqual(retail);
  });
  test.each([0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid quantity %p",
    (quantity) => {
      expect(() => priceFor(variant, quantity, approved, enabled)).toThrow(RangeError);
    },
  );
  test("does not sell an archived variant", () => {
    expect(() =>
      priceFor({ ...variant, status: "ARCHIVED" }, 6, approved, enabled),
    ).toThrow(RangeError);
  });
});
