import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

// Exercise the shipped browser functions rather than a duplicate implementation.
const source = readFileSync(new URL("../../public/shopify-app.js", import.meta.url), "utf8");
const billingFunctions = source.slice(
  source.indexOf("  function renderBilling("),
  source.indexOf("  function renderAvailability("),
);

function plan(needsRefresh = false) {
  return {
    configured: true,
    canUsePaidFeatures: !needsRefresh,
    verification: { needsRefresh },
    subscription: { status: "ACTIVE", planLabel: "Studio" },
    entitlements: {},
    limits: { publishedProducts: 2, includedProducts: 25, productsRemaining: 23 },
    usage: {
      quantity: "1", included: 300, currencyCode: "USD",
      additionalUnitPriceMinor: 25, meterActive: true, projectedOverageUnits: 0,
    },
    pricingUrl: "https://admin.shopify.com/store/fixture/charges/fixture/pricing_plans",
  };
}

function harness(jsonRequest: ReturnType<typeof vi.fn>) {
  const ui = Object.fromEntries([
    "billingPlan", "billingStatus", "billingUsage", "billingOverage", "billingMessage",
    "pricingLink", "billingProducts", "billingProductsRemaining", "syncBillingButton",
  ].map((key) => [key, { textContent: "Checking…", hidden: false, disabled: false }]));
  const root = { dataset: {} as Record<string, string> };
  const warn = vi.fn();
  const loadOnboarding = vi.fn();
  const context = {
    ...ui, root, embeddedContext: {}, jsonRequest, loadOnboarding,
    billingSyncDetail: () => null, console: { warn }, Intl, TypeError, SyntaxError,
  };
  return {
    ui, root, warn, loadOnboarding,
    load: (forceSync = false) => runInNewContext(
      `${billingFunctions}\nloadBilling(${forceSync})`, context,
    ) as Promise<void>,
  };
}

describe("embedded billing display", () => {
  it("renders an active plan and allowances without refreshing fresh state", async () => {
    const request = vi.fn().mockResolvedValue(plan());
    const h = harness(request);
    await h.load();
    expect(h.ui.billingPlan.textContent).toBe("Studio");
    expect(h.ui.billingStatus.textContent).toBe("active");
    expect(h.ui.billingProducts.textContent).toBe("2 of 25 included");
    expect(request).toHaveBeenCalledTimes(1);
    expect(h.loadOnboarding).toHaveBeenCalledOnce();
    expect(h.warn).not.toHaveBeenCalled();
  });

  it("renders saved state before automatically refreshing a stale plan", async () => {
    const request = vi.fn().mockResolvedValueOnce(plan(true)).mockResolvedValueOnce(plan());
    const h = harness(request);
    await h.load();
    expect(request.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "POST"]);
    expect(h.ui.billingPlan.textContent).toBe("Studio");
    expect(h.ui.billingMessage.textContent).toContain("Shopify verified this plan");
    expect(h.root.dataset.billingError).toBeUndefined();
  });

  it("keeps saved details visibly unverified if an automatic refresh fails", async () => {
    const saved = plan(true);
    const request = vi.fn().mockResolvedValueOnce(saved).mockRejectedValueOnce(new Error("private provider detail"));
    const h = harness(request);
    await h.load();
    expect(h.ui.billingPlan.textContent).toBe("Studio");
    expect(h.ui.billingStatus.textContent).toContain("verification needs refresh");
    expect(h.ui.billingMessage.textContent).toContain("Last saved details");
    expect(saved.canUsePaidFeatures).toBe(false);
    expect(h.ui.syncBillingButton.disabled).toBe(false);
    expect(h.root.dataset.billingError).toBe("request_refresh:REQUEST_FAILED");
    expect(JSON.stringify(h.warn.mock.calls)).not.toContain("private provider detail");
  });

  it("replaces the loading placeholder when initial retrieval fails", async () => {
    const h = harness(vi.fn().mockRejectedValue(new SyntaxError("private response body")));
    await h.load();
    expect(h.ui.billingPlan.textContent).toBe("Plan unavailable");
    expect(h.ui.billingStatus.textContent).toBe("Verification needs retry");
    expect(h.root.dataset.billingError).toBe("request_saved:RESPONSE_PARSE_ERROR");
    expect(h.ui.syncBillingButton.disabled).toBe(false);
    expect(JSON.stringify(h.warn.mock.calls)).not.toContain("private response body");
  });

  it("supports an explicit provider refresh without a preceding saved-state read", async () => {
    const request = vi.fn().mockResolvedValue(plan());
    const h = harness(request);
    await h.load(true);
    expect(request.mock.calls.map(([, options]) => options.method)).toEqual(["POST"]);
    expect(h.ui.billingPlan.textContent).toBe("Studio");
    expect(h.ui.syncBillingButton.disabled).toBe(false);
  });
});
