import "server-only";

import { z } from "zod";

import { getServerEnv } from "@/lib/config/env";

const decimalSchema = z.union([z.string(), z.number()]).transform(String);
const dateSchema = z.iso.datetime().transform((value) => new Date(value));
const nullableDateSchema = dateSchema.nullable();

const subscriptionItemSchema = z.object({
  handle: z.string().min(1).max(120).nullable(),
  description: z.string().max(500).nullable(),
  usage: z.object({
    quantity: decimalSchema,
    cost: z.object({
      amount: decimalSchema,
      currencyCode: z.string().regex(/^[A-Z]{3}$/),
    }).strict(),
  }).strict().nullable(),
}).strict();

const activeSubscriptionSchema = z.object({
  shop: z.object({
    id: z.string().regex(/^gid:\/\/shopify\/Shop\/\d+$/),
    myshopifyDomain: z.string().regex(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i),
  }).strict(),
  billingPeriod: z.string().min(1).max(80),
  cancelAtEndOfCycle: z.boolean(),
  trialEndsAt: nullableDateSchema,
  currentBillingCycle: z.object({
    startTime: dateSchema,
    endTime: dateSchema,
  }).strict().nullable(),
  items: z.array(subscriptionItemSchema).min(1).max(20),
  pendingUpdate: z.object({
    billingPeriod: z.string().min(1).max(80),
    items: z.array(z.object({
      handle: z.string().min(1).max(120).nullable(),
    }).strict()).min(1).max(20),
    legacySubscriptionId: z.string().nullable(),
  }).strict().nullable(),
  legacySubscriptionId: z.string().nullable(),
}).strict();

const responseSchema = z.object({
  data: z.object({
    activeSubscription: activeSubscriptionSchema.nullable(),
  }).passthrough().optional(),
  errors: z.array(z.object({
    message: z.string(),
    extensions: z.object({
      code: z.string().optional(),
    }).passthrough().optional(),
    path: z.array(z.union([z.string(), z.number()])).optional(),
  }).passthrough()).optional(),
}).passthrough();

const activeSubscriptionQuery = `#graphql
  query CoordinateStudioActiveSubscription($appId: ID!, $shopId: ID!) {
    activeSubscription(appId: $appId, shopId: $shopId) {
      shop {
        id
        myshopifyDomain
      }
      billingPeriod
      cancelAtEndOfCycle
      trialEndsAt
      currentBillingCycle {
        startTime
        endTime
      }
      items {
        handle
        description
        usage {
          quantity
          cost {
            amount
            currencyCode
          }
        }
      }
      pendingUpdate {
        billingPeriod
        items {
          handle
        }
        legacySubscriptionId
      }
      legacySubscriptionId
    }
  }
`;

export type ShopifyActiveSubscription = z.infer<typeof activeSubscriptionSchema>;

export interface ShopifyAppPricingProvider {
  configured(): boolean;
  getActiveSubscription(input: {
    appId: string;
    shopId: string;
  }): Promise<ShopifyActiveSubscription | null>;
}

export class ShopifyAppPricingProviderError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_APP_PRICING_NOT_CONFIGURED"
    | "SHOPIFY_PARTNER_API_UNAVAILABLE"
    | "SHOPIFY_PARTNER_API_DENIED"
    | "SHOPIFY_PARTNER_API_AUTH_DENIED"
    | "SHOPIFY_PARTNER_API_GRAPHQL_DENIED"
    | "SHOPIFY_PARTNER_APP_NOT_PUBLIC"
    | "SHOPIFY_PARTNER_SHOP_NOT_FOUND"
    | "SHOPIFY_PARTNER_ACTIVE_SUBSCRIPTION_FEATURE_UNAVAILABLE"
    | "SHOPIFY_PARTNER_APP_AUTHORITY_INVALID"
    | "SHOPIFY_PARTNER_SHOP_AUTHORITY_INVALID"
    | "SHOPIFY_PARTNER_API_PERMISSION_DENIED"
    | "SHOPIFY_PARTNER_QUERY_UNSUPPORTED"
    | "SHOPIFY_PARTNER_API_INTERNAL_ERROR"
    | "SHOPIFY_PARTNER_API_RESPONSE_INVALID") {
    super(code);
  }
}

function classifyGraphqlError(errors: Array<{
  message: string;
  extensions?: { code?: string };
}>) {
  const messages = errors.map((error) => error.message.toLowerCase());
  const extensionCodes = errors.flatMap((error) => error.extensions?.code
    ? [error.extensions.code.toUpperCase()]
    : []);
  if (messages.some((message) => message.includes("public") && message.includes("app"))) {
    return "SHOPIFY_PARTNER_APP_NOT_PUBLIC" as const;
  }
  if (messages.some((message) => message.includes("shop") && (
    message.includes("not found")
    || message.includes("does not exist")
    || message.includes("couldn't find")
  ))) {
    return "SHOPIFY_PARTNER_SHOP_NOT_FOUND" as const;
  }
  if (messages.some((message) => (
    message.includes("feature")
    || message.includes("active subscription")
  ) && (
    message.includes("not enabled")
    || message.includes("unavailable")
    || message.includes("not available")
  ))) {
    return "SHOPIFY_PARTNER_ACTIVE_SUBSCRIPTION_FEATURE_UNAVAILABLE" as const;
  }
  if (messages.some((message) => message.includes("app") && (
    message.includes("not found")
    || message.includes("invalid")
    || message.includes("does not exist")
  ))) {
    return "SHOPIFY_PARTNER_APP_AUTHORITY_INVALID" as const;
  }
  if (messages.some((message) => message.includes("shop") && message.includes("invalid"))) {
    return "SHOPIFY_PARTNER_SHOP_AUTHORITY_INVALID" as const;
  }
  if (messages.some((message) => (
    message.includes("cannot query field")
    || message.includes("unknown field")
    || message.includes("not defined by type")
  ))) {
    return "SHOPIFY_PARTNER_QUERY_UNSUPPORTED" as const;
  }
  if (
    extensionCodes.some((code) => ["ACCESS_DENIED", "FORBIDDEN", "UNAUTHORIZED"].includes(code))
    || messages.some((message) => (
      message.includes("permission")
      || message.includes("access denied")
      || message.includes("forbidden")
      || message.includes("not authorized")
      || message.includes("unauthorized")
    ))
  ) {
    return "SHOPIFY_PARTNER_API_PERMISSION_DENIED" as const;
  }
  if (
    extensionCodes.some((code) => ["500", "INTERNAL_SERVER_ERROR"].includes(code))
    || messages.some((message) => (
      message.includes("internal error")
      || message.includes("unexpected system error")
      || message.includes("something went wrong")
    ))
  ) {
    return "SHOPIFY_PARTNER_API_INTERNAL_ERROR" as const;
  }
  return "SHOPIFY_PARTNER_API_GRAPHQL_DENIED" as const;
}

function safeGraphqlDiagnostic(message: string) {
  if (/token|password|secret|credential|authorization/i.test(message)) {
    return "[sensitive diagnostic redacted]";
  }
  return message
    .replace(/gid:\/\/shopify\/[a-z]+\/\d+/gi, "[shopify-gid]")
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/[a-z0-9_-]{32,}/gi, "[opaque-value]")
    .replace(/\b\d{5,}\b/g, "[id]")
    .replace(/[^\x20-\x7e]/g, " ")
    .slice(0, 180);
}

export const shopifyAppPricingProvider: ShopifyAppPricingProvider = {
  configured() {
    const env = getServerEnv();
    return Boolean(
      env.SHOPIFY_PARTNER_ORGANIZATION_ID
      && env.SHOPIFY_PARTNER_ACCESS_TOKEN
      && env.SHOPIFY_APP_GID,
    );
  },

  async getActiveSubscription({ appId, shopId }) {
    const env = getServerEnv();
    if (
      !env.SHOPIFY_PARTNER_ORGANIZATION_ID
      || !env.SHOPIFY_PARTNER_ACCESS_TOKEN
      || !env.SHOPIFY_APP_GID
    ) {
      throw new ShopifyAppPricingProviderError("SHOPIFY_APP_PRICING_NOT_CONFIGURED");
    }
    if (appId !== env.SHOPIFY_APP_GID) {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_DENIED");
    }

    let response: Response;
    try {
      response = await fetch(
        `https://partners.shopify.com/${encodeURIComponent(env.SHOPIFY_PARTNER_ORGANIZATION_ID)}/api/2026-07/graphql.json`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-shopify-access-token": env.SHOPIFY_PARTNER_ACCESS_TOKEN,
          },
          body: JSON.stringify({
            query: activeSubscriptionQuery,
            variables: { appId, shopId },
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_UNAVAILABLE");
    }

    if (response.status === 401 || response.status === 403) {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_AUTH_DENIED");
    }
    if (!response.ok) {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_UNAVAILABLE");
    }

    let rawResponse: unknown;
    try {
      rawResponse = await response.json();
    } catch {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_RESPONSE_INVALID");
    }
    const result = responseSchema.safeParse(rawResponse);
    if (!result.success) {
      console.error("shopify_app_pricing.response_invalid", {
        issuePaths: [...new Set(result.error.issues.map((issue) => issue.path.join(".")))]
          .filter(Boolean)
          .slice(0, 10),
      });
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_RESPONSE_INVALID");
    }
    const parsed = result.data;
    if (parsed.errors?.length) {
      const code = classifyGraphqlError(parsed.errors);
      if (code === "SHOPIFY_PARTNER_API_GRAPHQL_DENIED") {
        console.error("shopify_app_pricing.graphql_denied", {
          diagnostics: parsed.errors.slice(0, 3).map((error) => safeGraphqlDiagnostic(error.message)),
          extensionCodes: parsed.errors.flatMap((error) => error.extensions?.code
            ? [error.extensions.code.slice(0, 80)]
            : []),
        });
      }
      throw new ShopifyAppPricingProviderError(code);
    }
    if (!parsed.data) {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_GRAPHQL_DENIED");
    }
    return parsed.data.activeSubscription;
  },
};
