import "server-only";

import { requireEnv } from "@/lib/config/env";
import { consumeRateLimitBucket } from "@/lib/db/request-rate-limit-repository";
import {
  enforceRateLimit,
  requestNetworkSubject,
  type RateLimitStore,
  type RequestRateLimitPolicy,
} from "@/lib/domain/security/request-rate-limit";

export {
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/domain/security/request-rate-limit";

export async function enforceRequestRateLimit(input: {
  policy: RequestRateLimitPolicy;
  subject: string;
  now?: Date;
  store?: RateLimitStore;
}) {
  try {
    return await enforceRateLimit({
      ...input,
      secret: requireEnv("SESSION_HASH_SECRET"),
      store: input.store ?? consumeRateLimitBucket,
    });
  } catch (error) {
    if (
      error instanceof Error
      && error.message === "REQUEST_RATE_LIMIT_UNAVAILABLE"
    ) {
      console.error("request_rate_limit.unavailable", {
        scope: input.policy.scope,
      });
    }
    throw error;
  }
}

export function enforceNetworkRateLimit(
  request: Request,
  policy: RequestRateLimitPolicy,
) {
  return enforceRequestRateLimit({
    policy,
    subject: requestNetworkSubject(request),
  });
}
