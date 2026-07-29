import "server-only";

import { z } from "zod";

import { getServerEnv } from "@/lib/config/env";

const decimalSchema = z.union([z.string(), z.number()]).transform(String);
const dateSchema = z.iso.datetime().transform((value) => new Date(value));
const nullableDateSchema = dateSchema.nullable();

const subscriptionItemSchema = z.object({
  handle: z.string().min(1).max(120),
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
    items: z.array(z.object({ handle: z.string().min(1).max(120) }).strict()).min(1).max(20),
    legacySubscriptionId: z.string().nullable(),
  }).strict().nullable(),
  legacySubscriptionId: z.string().nullable(),
}).strict();

const responseSchema = z.object({
  data: z.object({
    activeSubscription: activeSubscriptionSchema.nullable(),
  }).strict().optional(),
  errors: z.array(z.object({
    message: z.string(),
  }).passthrough()).optional(),
}).strict();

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
    | "SHOPIFY_PARTNER_API_RESPONSE_INVALID") {
    super(code);
  }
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
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_DENIED");
    }
    if (!response.ok) {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_UNAVAILABLE");
    }

    let parsed: z.infer<typeof responseSchema>;
    try {
      parsed = responseSchema.parse(await response.json());
    } catch {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_RESPONSE_INVALID");
    }
    if (parsed.errors?.length || !parsed.data) {
      throw new ShopifyAppPricingProviderError("SHOPIFY_PARTNER_API_DENIED");
    }
    return parsed.data.activeSubscription;
  },
};
