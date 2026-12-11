import { describe, expect, it } from "vitest";

import { issueSummary, numericOrderId, orderModel, productionStatusDisplay } from "./order.js";

describe("order details block helpers", () => {
  it("extracts only numeric Shopify order IDs", () => {
    expect(numericOrderId("gid://shopify/Order/450789469")).toBe("450789469");
    expect(numericOrderId("gid://shopify/Product/1")).toBeNull();
    expect(numericOrderId("gid://shopify/Order/1/../2")).toBeNull();
    expect(numericOrderId(undefined)).toBeNull();
  });

  it("labels every production status and flags missing jobs", () => {
    for (const status of ["QUEUED", "NEEDS_REVIEW", "READY", "ENGRAVING", "QUALITY_CONTROL", "PASSED", "FAILED", "COMPLETED", "CANCELLED"]) {
      expect(productionStatusDisplay(status).label).not.toBe("Unknown");
    }
    expect(productionStatusDisplay(null)).toEqual({ label: "No production job", tone: "warning" });
    expect(productionStatusDisplay("constructor").label).toBe("Unknown");
  });

  it("separates fee shortfalls from production-blocking issues", () => {
    expect(issueSummary([])).toBeNull();
    expect(issueSummary(["PERSONALIZATION_FEE_MISSING"])).toBe("Personalization fee not paid on 1 line");
    expect(issueSummary(["DESIGN_REFERENCE_UNKNOWN", "DESIGN_REFERENCE_UNKNOWN", "PERSONALIZATION_FEE_MISSING"]))
      .toBe("2 lines need review before production · Personalization fee not paid on 1 line");
  });

  it("builds a render model and drops non-https proof URLs", () => {
    const model = orderModel({ data: {
      orderNumber: "SHP-1001",
      openIssues: [],
      items: [
        { productName: "Bar necklace", quantity: 2, productionStatus: "READY", proof: { url: "https://studio.example/p" } },
        { productName: "Tag", quantity: 1, productionStatus: null, proof: { url: "javascript:alert(1)" } },
      ],
    } });
    expect(model?.items[0]).toMatchObject({ productName: "Bar necklace", quantity: 2, proofUrl: "https://studio.example/p" });
    expect(model?.items[1].proofUrl).toBeNull();
    expect(orderModel({ data: null })).toBeNull();
  });
});
