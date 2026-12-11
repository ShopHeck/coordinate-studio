import { describe, expect, it } from "vitest";

import {
  approvedPersonalizationFeeSchema,
  parsePersonalizationFeeConfig,
  personalizationFeeShortfalls,
  personalizationFeeUpdateSchema,
} from "@/lib/domain/storefront/personalization-fee";

const FEE = "gid://shopify/ProductVariant/900";
const CONNECTION = "6f1c1b7e-2f6a-4f69-9a51-0f4b2f8f9d11";

describe("personalization fee shortfalls", () => {
  it("passes when fee lines cover every design line", () => {
    const short = personalizationFeeShortfalls({
      designLines: [
        { externalLineItemId: "a", quantity: 2, feeVariantId: FEE },
        { externalLineItemId: "b", quantity: 1, feeVariantId: FEE },
      ],
      orderLines: [
        { externalVariantId: "gid://shopify/ProductVariant/1", quantity: 3 },
        { externalVariantId: FEE, quantity: 2 },
        { externalVariantId: FEE, quantity: 1 },
      ],
    });
    expect([...short]).toEqual([]);
  });

  it("flags only the lines the paid fees cannot cover", () => {
    const short = personalizationFeeShortfalls({
      designLines: [
        { externalLineItemId: "a", quantity: 2, feeVariantId: FEE },
        { externalLineItemId: "b", quantity: 2, feeVariantId: FEE },
      ],
      orderLines: [{ externalVariantId: FEE, quantity: 3 }],
    });
    expect([...short]).toEqual(["b"]);
  });

  it("ignores designs approved without a fee and other variants", () => {
    const short = personalizationFeeShortfalls({
      designLines: [
        { externalLineItemId: "a", quantity: 1, feeVariantId: null },
        { externalLineItemId: "b", quantity: 1, feeVariantId: FEE },
      ],
      orderLines: [{ externalVariantId: "gid://shopify/ProductVariant/901", quantity: 5 }, { externalVariantId: null, quantity: 1 }],
    });
    expect([...short]).toEqual(["b"]);
  });
});

describe("personalization fee configuration", () => {
  const config = {
    schemaVersion: 1,
    connectionId: CONNECTION,
    externalProductId: "gid://shopify/Product/12",
    externalVariantId: FEE,
    productTitle: "Engraving",
    variantTitle: "Default Title",
    priceAmount: "9.00",
    currency: "USD",
  };

  it("is active only when the flag is enabled and the config is valid", () => {
    expect(parsePersonalizationFeeConfig(true, config)).toEqual(config);
    expect(parsePersonalizationFeeConfig(false, config)).toBeNull();
    expect(parsePersonalizationFeeConfig(true, { ...config, priceAmount: "-1" })).toBeNull();
    expect(parsePersonalizationFeeConfig(true, { schemaVersion: 1, connectionId: CONNECTION })).toBeNull();
  });

  it("accepts only a variant id or null from the client, never a price", () => {
    expect(personalizationFeeUpdateSchema.safeParse({ connectionId: CONNECTION, externalVariantId: FEE }).success).toBe(true);
    expect(personalizationFeeUpdateSchema.safeParse({ connectionId: CONNECTION, externalVariantId: null }).success).toBe(true);
    expect(personalizationFeeUpdateSchema.safeParse({
      connectionId: CONNECTION,
      externalVariantId: FEE,
      priceAmount: "0.01",
    }).success).toBe(false);
    expect(personalizationFeeUpdateSchema.safeParse({ connectionId: CONNECTION, externalVariantId: "gid://shopify/Product/1" }).success).toBe(false);
  });
});

describe("approved snapshot fee binding", () => {
  it("records only the fee variant, strictly", () => {
    expect(approvedPersonalizationFeeSchema.safeParse({ externalVariantId: FEE }).success).toBe(true);
    expect(approvedPersonalizationFeeSchema.safeParse({ externalVariantId: FEE, priceAmount: "1.00" }).success).toBe(false);
  });
});
