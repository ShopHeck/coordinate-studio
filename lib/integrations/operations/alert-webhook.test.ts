import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("operations alert webhook", () => {
  it("sends only a redacted aggregate contract", async () => {
    process.env.OPERATIONS_ALERT_WEBHOOK_URL = "https://alerts.example.com/coordinate-studio";
    process.env.APP_ENV = "staging";
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const { sendOperationsAlert } = await import("@/lib/integrations/operations/alert-webhook");
    const result = await sendOperationsAlert({
      severity: "critical",
      code: "SHOPIFY_BILLING_WORKER_ATTENTION",
      metrics: { usageFailed: 1, usageDeadLettered: 1 },
    });
    expect(result).toEqual({ configured: true, delivered: true });
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body).toMatchObject({
      service: "coordinate-studio",
      environment: "staging",
      code: "SHOPIFY_BILLING_WORKER_ATTENTION",
    });
    expect(JSON.stringify({ ...body, service: undefined })).not.toMatch(/shopDomain|buyer|email|address|coordinates|token/i);
  });

  it("is a no-op when no destination is configured", async () => {
    delete process.env.OPERATIONS_ALERT_WEBHOOK_URL;
    const { sendOperationsAlert } = await import("@/lib/integrations/operations/alert-webhook");
    await expect(sendOperationsAlert({
      severity: "warning",
      code: "PRIVACY_WORKER_ATTENTION",
      metrics: { failed: 1 },
    })).resolves.toEqual({ configured: false, delivered: false });
  });
});
