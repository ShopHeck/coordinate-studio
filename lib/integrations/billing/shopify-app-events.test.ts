import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Shopify App Events adapter", () => {
  it("obtains a short-lived token and sends a non-identifying billing event", async () => {
    process.env.SHOPIFY_CLIENT_ID = "public-client-id";
    process.env.SHOPIFY_CLIENT_SECRET = "server-secret";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        access_token: "a".repeat(32),
        expires_in: 3599,
        scope: "write_global_api_app_events",
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    const { shopifyAppEventsProvider } = await import("@/lib/integrations/billing/shopify-app-events");
    const delivered = await shopifyAppEventsProvider.deliverBillingEvent({
      shopId: "gid://shopify/Shop/123456",
      eventHandle: "production_ready_export",
      occurredAt: new Date("2026-07-31T12:00:00Z"),
      internalIdempotencyKey: "shopify-production-export:fixture",
      quantity: "1",
    });

    expect(delivered.acceptedReference).toMatch(/^app-events:cs_/);
    const authBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(authBody).toEqual({
      client_id: "public-client-id",
      client_secret: "server-secret",
      grant_type: "client_credentials",
    });
    const eventBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(eventBody).toMatchObject({
      shop_id: "gid://shopify/Shop/123456",
      event_handle: "production_ready_export",
      attributes: { value: 1 },
    });
    expect(eventBody.idempotency_key.length).toBeLessThanOrEqual(64);
    expect(JSON.stringify(eventBody)).not.toContain("server-secret");
  });

  it("accepts Shopify's live token shape when expiry and scope are omitted", async () => {
    process.env.SHOPIFY_CLIENT_ID = "public-client-id";
    process.env.SHOPIFY_CLIENT_SECRET = "server-secret";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        access_token: "a".repeat(32),
        token_type: "Bearer",
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    const { shopifyAppEventsProvider } = await import("@/lib/integrations/billing/shopify-app-events");
    await expect(shopifyAppEventsProvider.deliverBillingEvent({
      shopId: "gid://shopify/Shop/123456",
      eventHandle: "production_ready_export",
      occurredAt: new Date("2026-08-05T12:00:00Z"),
      internalIdempotencyKey: "live-token-shape",
      quantity: "1",
    })).resolves.toEqual(expect.objectContaining({
      acceptedReference: expect.stringMatching(/^app-events:cs_/),
    }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails with stable codes and never includes a credential in the error", async () => {
    process.env.SHOPIFY_CLIENT_ID = "public-client-id";
    process.env.SHOPIFY_CLIENT_SECRET = "do-not-log-this";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("denied", { status: 401 })));
    const { shopifyAppEventsProvider } = await import("@/lib/integrations/billing/shopify-app-events");
    await expect(shopifyAppEventsProvider.deliverBillingEvent({
      shopId: "gid://shopify/Shop/123456",
      eventHandle: "production_ready_export",
      occurredAt: new Date(),
      internalIdempotencyKey: "fixture",
      quantity: "1",
    })).rejects.toEqual(expect.objectContaining({ code: "SHOPIFY_APP_EVENTS_AUTH_FAILED" }));
  });

  it("logs only response shape when Shopify returns an invalid accepted body", async () => {
    process.env.SHOPIFY_CLIENT_ID = "public-client-id";
    process.env.SHOPIFY_CLIENT_SECRET = "server-secret";
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        access_token: "a".repeat(32),
        expires_in: 3599,
        scope: "write_global_api_app_events",
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ accepted: true, private: "not-logged" }), {
        status: 202,
        headers: { "content-type": "application/json" },
      })));

    const { shopifyAppEventsProvider } = await import("@/lib/integrations/billing/shopify-app-events");
    await expect(shopifyAppEventsProvider.deliverBillingEvent({
      shopId: "gid://shopify/Shop/123456",
      eventHandle: "production_ready_export",
      occurredAt: new Date("2026-07-31T12:00:00Z"),
      internalIdempotencyKey: "fixture-invalid-response",
      quantity: "1",
    })).rejects.toEqual(expect.objectContaining({ code: "SHOPIFY_APP_EVENTS_RESPONSE_INVALID" }));
    expect(consoleError).toHaveBeenCalledWith("shopify_app_events.response_invalid", {
      status: 202,
      contentType: "application/json",
      bodyLength: 40,
      bodyType: "object",
      bodyKeys: ["accepted", "private"],
      successType: "undefined",
      errorType: "undefined",
    });
  });

  it("logs only response shape when Shopify returns an invalid token body", async () => {
    process.env.SHOPIFY_CLIENT_ID = "public-client-id";
    process.env.SHOPIFY_CLIENT_SECRET = "server-secret";
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: null,
      expires_in: "3599",
      scope: ["write_global_api_app_events"],
      private: "not-logged",
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })));

    const { shopifyAppEventsProvider } = await import("@/lib/integrations/billing/shopify-app-events");
    await expect(shopifyAppEventsProvider.deliverBillingEvent({
      shopId: "gid://shopify/Shop/123456",
      eventHandle: "production_ready_export",
      occurredAt: new Date("2026-07-31T12:00:00Z"),
      internalIdempotencyKey: "fixture-invalid-token-response",
      quantity: "1",
    })).rejects.toEqual(expect.objectContaining({ code: "SHOPIFY_APP_EVENTS_RESPONSE_INVALID" }));
    expect(consoleError).toHaveBeenCalledWith("shopify_app_events.token_response_invalid", expect.objectContaining({
      status: 200,
      contentType: "application/json",
      bodyType: "object",
      bodyKeys: ["access_token", "expires_in", "private", "scope"],
      accessTokenType: "object",
      expiresInType: "string",
      scopeType: "object",
    }));
  });
});
