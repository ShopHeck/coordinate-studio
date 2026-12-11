import "server-only";

import { z } from "zod";

import { getServerEnv } from "@/lib/config/env";
import {
  shopifyAppEventHandleSchema,
  shopifyAppEventIdempotencyKey,
  shopifyAppEventQuantitySchema,
} from "@/lib/domain/billing/shopify-app-events";

const tokenResponseSchema = z.object({
  access_token: z.string().min(20),
  token_type: z.string().max(40).optional(),
  expires_in: z.number().int().positive().optional(),
  scope: z.string().optional(),
});

const eventResponseSchema = z.object({
  success: z.boolean(),
  error: z.string().max(500).optional(),
});

export type ShopifyAppBillingEvent = {
  shopId: string;
  eventHandle: string;
  occurredAt: Date;
  internalIdempotencyKey: string;
  quantity: string;
};

export type ShopifyAppEventsProvider = {
  configured(): boolean;
  deliverBillingEvent(event: ShopifyAppBillingEvent): Promise<{
    acceptedReference: string;
    idempotentReplay: boolean;
  }>;
};

export class ShopifyAppEventsProviderError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_APP_EVENTS_NOT_CONFIGURED"
    | "SHOPIFY_APP_EVENTS_AUTH_FAILED"
    | "SHOPIFY_APP_EVENTS_UNAVAILABLE"
    | "SHOPIFY_APP_EVENTS_DENIED"
    | "SHOPIFY_APP_EVENTS_RATE_LIMITED"
    | "SHOPIFY_APP_EVENTS_CONFLICT"
    | "SHOPIFY_APP_EVENTS_RESPONSE_INVALID") {
    super(code);
  }
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken() {
  const env = getServerEnv();
  if (!env.SHOPIFY_CLIENT_ID || !env.SHOPIFY_CLIENT_SECRET) {
    throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_NOT_CONFIGURED");
  }
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 60_000) return cachedToken.value;

  let response: Response;
  try {
    response = await fetch("https://api.shopify.com/auth/access_token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_id: env.SHOPIFY_CLIENT_ID,
        client_secret: env.SHOPIFY_CLIENT_SECRET,
        grant_type: "client_credentials",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_UNAVAILABLE");
  }
  if (response.status === 401 || response.status === 403) {
    throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_AUTH_FAILED");
  }
  if (!response.ok) {
    throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_UNAVAILABLE");
  }
  const responseText = await response.text().catch(() => "");
  let responseBody: unknown = null;
  try {
    responseBody = responseText ? JSON.parse(responseText) : null;
  } catch {
    responseBody = null;
  }
  const parsed = tokenResponseSchema.safeParse(responseBody);
  if (!parsed.success) {
    const responseRecord = responseBody && typeof responseBody === "object" && !Array.isArray(responseBody)
      ? responseBody as Record<string, unknown>
      : null;
    console.error("shopify_app_events.token_response_invalid", {
      status: response.status,
      contentType: response.headers.get("content-type")?.slice(0, 80) ?? null,
      bodyLength: responseText.length,
      bodyType: Array.isArray(responseBody) ? "array" : typeof responseBody,
      bodyKeys: responseRecord ? Object.keys(responseRecord).sort().slice(0, 12) : [],
      accessTokenType: responseRecord ? typeof responseRecord.access_token : "missing",
      expiresInType: responseRecord ? typeof responseRecord.expires_in : "missing",
      scopeType: responseRecord ? typeof responseRecord.scope : "missing",
    });
    throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_RESPONSE_INVALID");
  }
  if (
    parsed.data.scope
    && !parsed.data.scope.split(/[ ,]+/).includes("write_global_api_app_events")
  ) {
    throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_DENIED");
  }
  cachedToken = {
    value: parsed.data.access_token,
    expiresAt: now + (parsed.data.expires_in ?? 300) * 1_000,
  };
  return cachedToken.value;
}

export const shopifyAppEventsProvider: ShopifyAppEventsProvider = {
  configured() {
    const env = getServerEnv();
    return Boolean(env.SHOPIFY_CLIENT_ID && env.SHOPIFY_CLIENT_SECRET);
  },

  async deliverBillingEvent(event) {
    const eventHandle = shopifyAppEventHandleSchema.parse(event.eventHandle);
    const quantity = shopifyAppEventQuantitySchema.parse(event.quantity);
    const providerKey = shopifyAppEventIdempotencyKey(event.internalIdempotencyKey);
    const token = await accessToken();
    let response: Response;
    try {
      response = await fetch("https://api.shopify.com/app/unstable/events", {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          shop_id: event.shopId,
          event_handle: eventHandle,
          timestamp: event.occurredAt.toISOString(),
          idempotency_key: providerKey,
          attributes: { value: quantity.includes(".") ? quantity : Number(quantity) },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_UNAVAILABLE");
    }
    if (response.status === 401) {
      cachedToken = null;
      throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_AUTH_FAILED");
    }
    if (response.status === 403) {
      throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_DENIED");
    }
    if (response.status === 409) {
      throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_CONFLICT");
    }
    if (response.status === 429) {
      throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_RATE_LIMITED");
    }
    if (response.status !== 202) {
      throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_UNAVAILABLE");
    }
    const responseText = await response.text().catch(() => "");
    let responseBody: unknown = null;
    try {
      responseBody = responseText ? JSON.parse(responseText) : null;
    } catch {
      responseBody = null;
    }
    const parsed = eventResponseSchema.safeParse(responseBody);
    if (!parsed.success || !parsed.data.success) {
      const responseRecord = responseBody && typeof responseBody === "object" && !Array.isArray(responseBody)
        ? responseBody as Record<string, unknown>
        : null;
      console.error("shopify_app_events.response_invalid", {
        status: response.status,
        contentType: response.headers.get("content-type")?.slice(0, 80) ?? null,
        bodyLength: responseText.length,
        bodyType: Array.isArray(responseBody) ? "array" : typeof responseBody,
        bodyKeys: responseRecord ? Object.keys(responseRecord).sort().slice(0, 12) : [],
        successType: responseRecord ? typeof responseRecord.success : "missing",
        errorType: responseRecord ? typeof responseRecord.error : "missing",
      });
      throw new ShopifyAppEventsProviderError("SHOPIFY_APP_EVENTS_RESPONSE_INVALID");
    }
    return {
      acceptedReference: `app-events:${providerKey}`,
      idempotentReplay: response.headers.get("idempotent-replay") === "true",
    };
  },
};
