import { describe, expect, it } from "vitest";

import { cartItems, formQuantity } from "./cart";

function docWithQuantity(value: string | null) {
  return {
    querySelector: () => (value === null ? null : { value }),
  } as unknown as Document;
}

describe("storefront cart handoff", () => {
  it("reads the theme quantity input and clamps it", () => {
    expect(formQuantity(docWithQuantity("3"))).toBe(3);
    expect(formQuantity(docWithQuantity(null))).toBe(1);
    expect(formQuantity(docWithQuantity("0"))).toBe(1);
    expect(formQuantity(docWithQuantity("abc"))).toBe(1);
    expect(formQuantity(docWithQuantity("2.7"))).toBe(2);
    expect(formQuantity(docWithQuantity("5000"))).toBe(99);
  });

  it("adds the design line alone when no fee was approved", () => {
    expect(cartItems({ variantId: "11", properties: { _coordinate_studio_design: "csd_x" } }, 2)).toEqual([
      { id: 11, quantity: 2, properties: { _coordinate_studio_design: "csd_x" } },
    ]);
  });

  it("nests the fee under the design line at the same quantity", () => {
    const items = cartItems({ variantId: 11, properties: {}, feeVariantId: "900" }, 3);
    expect(items[1]).toEqual({ id: 900, quantity: 3, parent_id: 11 });
    expect(items[1]).not.toHaveProperty("price");
  });
});
