import { createHmac } from "node:crypto";

export type RequestRateLimitPolicy = {
  scope: string;
  limit: number;
  windowMs: number;
};

export type RequestRateLimitReceipt = {
  limit: number;
  remaining: number;
  resetAt: Date;
};

export type RateLimitBucket = {
  requestCount: number;
  windowStart: Date;
  expiresAt: Date;
};

export type RateLimitStore = (input: {
  scope: string;
  subjectHash: string;
  windowStart: Date;
  expiresAt: Date;
}) => Promise<RateLimitBucket>;

export const requestRateLimitPolicies = {
  shopifyInstall: { scope: "shopify-install", limit: 20, windowMs: 10 * 60_000 },
  storefrontSession: { scope: "shopify-storefront-session", limit: 30, windowMs: 60_000 },
  storefrontPlaceSearch: { scope: "shopify-storefront-place-search", limit: 30, windowMs: 60_000 },
  storefrontMapTile: { scope: "shopify-storefront-map", limit: 180, windowMs: 60_000 },
  storefrontPreview: { scope: "shopify-storefront-preview", limit: 120, windowMs: 60_000 },
  storefrontApproval: { scope: "shopify-storefront-approval", limit: 20, windowMs: 60_000 },
  storefrontImport: { scope: "shopify-storefront-import", limit: 10, windowMs: 5 * 60_000 },
  storefrontConfiguration: { scope: "shopify-storefront-configuration", limit: 20, windowMs: 5 * 60_000 },
  designCreate: { scope: "design-create", limit: 20, windowMs: 5 * 60_000 },
  designRead: { scope: "design-read", limit: 120, windowMs: 60_000 },
  designMutation: { scope: "design-mutation", limit: 120, windowMs: 60_000 },
  designApproval: { scope: "design-approval", limit: 20, windowMs: 60_000 },
  locationSearch: { scope: "location-search", limit: 60, windowMs: 60_000 },
  productionExport: { scope: "production-export", limit: 10, windowMs: 60_000 },
  productionDownload: { scope: "production-download", limit: 30, windowMs: 60_000 },
  shopifyWebhook: { scope: "shopify-webhook", limit: 300, windowMs: 60_000 },
  shopifyComplianceWebhook: { scope: "shopify-compliance-webhook", limit: 60, windowMs: 60_000 },
  shopifyBillingRead: { scope: "shopify-billing-read", limit: 120, windowMs: 60_000 },
  shopifyBillingSync: { scope: "shopify-billing-sync", limit: 10, windowMs: 10 * 60_000 },
  shopifyPaidOrderRecovery: { scope: "shopify-paid-order-recovery", limit: 10, windowMs: 10 * 60_000 },
  shopifyBuyerDesignProof: { scope: "shopify-buyer-design-proof", limit: 60, windowMs: 60_000 },
  shopifyAdminOrderProof: { scope: "shopify-admin-order-proof", limit: 120, windowMs: 60_000 },
  designProofImage: { scope: "design-proof-image", limit: 240, windowMs: 60_000 },
} satisfies Record<string, RequestRateLimitPolicy>;

export class RequestRateLimitError extends Error {
  constructor(
    public readonly code: "REQUEST_RATE_LIMIT_EXCEEDED" | "REQUEST_RATE_LIMIT_UNAVAILABLE",
    public readonly receipt?: RequestRateLimitReceipt,
  ) {
    super(code);
  }
}

function boundedHeaderSubject(value: string | null) {
  const first = value?.split(",")[0]?.trim();
  return first && first.length <= 128 ? first : null;
}

export function requestNetworkSubject(request: Request) {
  const address = boundedHeaderSubject(request.headers.get("x-vercel-forwarded-for"))
    ?? boundedHeaderSubject(request.headers.get("cf-connecting-ip"))
    ?? boundedHeaderSubject(request.headers.get("x-forwarded-for"))
    ?? "unavailable";
  return `network:${address}`;
}

export function tenantActorRateLimitSubject(input: {
  tenantId: string;
  userId?: string | null;
  guestSessionId?: string | null;
}) {
  if (input.userId) return `tenant:${input.tenantId}:user:${input.userId}`;
  if (input.guestSessionId) return `tenant:${input.tenantId}:guest:${input.guestSessionId}`;
  return `tenant:${input.tenantId}:anonymous`;
}

export function hashRateLimitSubject(scope: string, subject: string, secret: string) {
  return createHmac("sha256", secret)
    .update("coordinate-studio-rate-limit-v1")
    .update("\0")
    .update(scope)
    .update("\0")
    .update(subject)
    .digest("hex");
}

export function fixedRateLimitWindow(now: Date, windowMs: number) {
  const startMs = Math.floor(now.getTime() / windowMs) * windowMs;
  return {
    windowStart: new Date(startMs),
    expiresAt: new Date(startMs + windowMs),
  };
}

export function requestRateLimitHeaders(receipt: RequestRateLimitReceipt) {
  const retryAfter = Math.max(1, Math.ceil((receipt.resetAt.getTime() - Date.now()) / 1000));
  return {
    "retry-after": String(retryAfter),
    "x-ratelimit-limit": String(receipt.limit),
    "x-ratelimit-remaining": String(receipt.remaining),
    "x-ratelimit-reset": String(Math.ceil(receipt.resetAt.getTime() / 1000)),
  };
}

export function requestRateLimitErrorResponse(error: unknown, baseHeaders: HeadersInit = {}) {
  if (!(error instanceof RequestRateLimitError)) return null;
  const status = error.code === "REQUEST_RATE_LIMIT_EXCEEDED" ? 429 : 503;
  const headers = new Headers(baseHeaders);
  if (error.receipt) {
    for (const [name, value] of Object.entries(requestRateLimitHeaders(error.receipt))) {
      headers.set(name, value);
    }
  }
  return Response.json({ error: { code: error.code } }, { status, headers });
}

export async function enforceRateLimit(input: {
  policy: RequestRateLimitPolicy;
  subject: string;
  secret: string;
  store: RateLimitStore;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const { windowStart, expiresAt } = fixedRateLimitWindow(now, input.policy.windowMs);
  let bucket: RateLimitBucket;
  try {
    bucket = await input.store({
      scope: input.policy.scope,
      subjectHash: hashRateLimitSubject(input.policy.scope, input.subject, input.secret),
      windowStart,
      expiresAt,
    });
  } catch {
    throw new RequestRateLimitError("REQUEST_RATE_LIMIT_UNAVAILABLE");
  }
  const receipt = {
    limit: input.policy.limit,
    remaining: Math.max(0, input.policy.limit - bucket.requestCount),
    resetAt: bucket.expiresAt,
  };
  if (bucket.requestCount > input.policy.limit) {
    throw new RequestRateLimitError("REQUEST_RATE_LIMIT_EXCEEDED", receipt);
  }
  return receipt;
}
