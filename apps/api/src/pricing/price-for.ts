export interface PriceableVariant {
  retailPricePaise: number;
  wholesalePricePaise: number | null;
  wholesaleMinQty: number;
  status: "ACTIVE" | "ARCHIVED";
}

export interface PricingCustomer {
  status: "ACTIVE" | "BLOCKED";
  wholesaleStatus: "NONE" | "REQUESTED" | "APPROVED" | "REJECTED" | "REVOKED";
}

export type LinePrice = { unitPricePaise: number; priceType: "RETAIL" | "WHOLESALE" };

/** Pure rule shared by later quote and order workflows. Call only for purchasable quantities. */
export function priceFor(
  variant: PriceableVariant,
  quantity: number,
  customer: PricingCustomer | null,
  settings: { wholesaleProgramEnabled: boolean },
): LinePrice {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || variant.status !== "ACTIVE") {
    throw new RangeError(
      "An active variant and a positive integer quantity are required.",
    );
  }
  if (
    settings.wholesaleProgramEnabled &&
    customer?.status === "ACTIVE" &&
    customer.wholesaleStatus === "APPROVED" &&
    variant.wholesalePricePaise !== null &&
    quantity >= variant.wholesaleMinQty
  ) {
    return { unitPricePaise: variant.wholesalePricePaise, priceType: "WHOLESALE" };
  }
  return { unitPricePaise: variant.retailPricePaise, priceType: "RETAIL" };
}
