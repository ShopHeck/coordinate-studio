import { describe, expect, it } from "vitest";

import { cartValidationsGenerateRun } from "./cart_validations_generate_run.js";

const REFERENCE = `csd_${"a".repeat(40)}`;

function line(input: {
  id: string;
  quantity?: number;
  title?: string;
  required?: boolean;
  feeProduct?: boolean;
  design?: string | null;
  fee?: string | null;
  parent?: string;
}) {
  return {
    id: input.id,
    quantity: input.quantity ?? 1,
    design: input.design === undefined || input.design === null ? null : { value: input.design },
    fee: input.fee === undefined || input.fee === null ? null : { value: input.fee },
    parentRelationship: input.parent ? { parent: { id: input.parent } } : null,
    merchandise: {
      __typename: "ProductVariant",
      id: `gid://shopify/ProductVariant/${input.id}`,
      product: {
        title: input.title ?? "Bar necklace",
        personalizationRequired: input.required ?? false,
        personalizationFee: input.feeProduct ?? false,
      },
    },
  };
}

function run(step: string, lines: ReturnType<typeof line>[]) {
  return cartValidationsGenerateRun({ buyerJourney: { step }, cart: { lines } }).operations[0].validationAdd.errors;
}

describe("Coordinate Studio checkout rules", () => {
  it("passes carts with no Coordinate Studio products", () => {
    expect(run("CHECKOUT_COMPLETION", [line({ id: "1" })])).toEqual([]);
  });

  it("blocks a required product without an approved design at every step", () => {
    for (const step of ["CART_INTERACTION", "CHECKOUT_INTERACTION", "CHECKOUT_COMPLETION"]) {
      const errors = run(step, [line({ id: "1" }), line({ id: "2", required: true, title: "Ring" })]);
      expect(errors).toHaveLength(1);
      expect(errors[0].target).toBe("$.cart.lines[1].quantity");
      expect(errors[0].message).toContain("Personalize Ring");
    }
  });

  it("rejects a malformed design reference on a required product", () => {
    expect(run("CHECKOUT_COMPLETION", [line({ id: "1", required: true, design: "hello" })])).toHaveLength(1);
    expect(run("CHECKOUT_COMPLETION", [line({ id: "1", required: true, design: "csd_short" })])).toHaveLength(1);
  });

  it("accepts a required product with an approved design and no fee", () => {
    expect(run("CHECKOUT_COMPLETION", [line({ id: "1", required: true, design: REFERENCE })])).toEqual([]);
  });

  it("accepts an approved design whose nested fee covers its quantity", () => {
    const errors = run("CHECKOUT_COMPLETION", [
      line({ id: "1", quantity: 3, required: true, design: REFERENCE, fee: "required" }),
      line({ id: "2", quantity: 2, feeProduct: true, parent: "1" }),
      line({ id: "3", quantity: 1, feeProduct: true, parent: "1" }),
    ]);
    expect(errors).toEqual([]);
  });

  it("blocks checkout when the fee was removed", () => {
    const errors = run("CHECKOUT_COMPLETION", [
      line({ id: "1", design: REFERENCE, fee: "required", title: "Keychain" }),
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain("fee for Keychain was removed");
  });

  it("asks for the matching fee quantity when it is short", () => {
    const errors = run("CHECKOUT_INTERACTION", [
      line({ id: "1", quantity: 2, design: REFERENCE, fee: "required" }),
      line({ id: "2", quantity: 1, feeProduct: true, parent: "1" }),
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain("quantity for Bar necklace to 2");
  });

  it("does not count untagged products or fees nested under another line", () => {
    const errors = run("CHECKOUT_COMPLETION", [
      line({ id: "1", design: REFERENCE, fee: "required" }),
      line({ id: "2", feeProduct: false, parent: "1" }),
      line({ id: "3", design: REFERENCE, fee: "required" }),
      line({ id: "4", feeProduct: true, parent: "3" }),
    ]);
    expect(errors.map((error) => error.target)).toEqual(["$.cart.lines[0].quantity"]);
  });

  it("leaves fee mismatches to checkout so shoppers can edit the cart", () => {
    expect(run("CART_INTERACTION", [line({ id: "1", quantity: 2, design: REFERENCE, fee: "required" })])).toEqual([]);
  });

  it("ignores non-variant merchandise", () => {
    const errors = cartValidationsGenerateRun({
      buyerJourney: { step: "CHECKOUT_COMPLETION" },
      cart: { lines: [{ id: "1", quantity: 1, merchandise: { __typename: "CustomProduct" } }] },
    }).operations[0].validationAdd.errors;
    expect(errors).toEqual([]);
  });
});
