import { beforeEach, describe, expect, it } from "vitest";

import {
  enforceRateLimit,
  fixedRateLimitWindow,
  hashRateLimitSubject,
  RequestRateLimitError,
  requestNetworkSubject,
  requestRateLimitHeaders,
  requestRateLimitPolicies,
  tenantActorRateLimitSubject,
} from "@/lib/domain/security/request-rate-limit";

describe("request rate limiting", () => {
  beforeEach(() => {
    process.env.SESSION_HASH_SECRET = "test-secret-that-is-at-least-thirty-two-bytes";
  });

  it("hashes the scope and subject without retaining the network address", () => {
    const request = new Request("https://studio.example/api", {
      headers: {
        "x-vercel-forwarded-for": "203.0.113.7, 10.0.0.1",
      },
    });
    const subject = requestNetworkSubject(request);
    const digest = hashRateLimitSubject(
      "storefront-preview",
      subject,
      process.env.SESSION_HASH_SECRET!,
    );

    expect(subject).toBe("network:203.0.113.7");
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toContain("203.0.113.7");
    expect(hashRateLimitSubject(
      "another-scope",
      subject,
      process.env.SESSION_HASH_SECRET!,
    )).not.toBe(digest);
  });

  it("uses deterministic fixed windows", () => {
    expect(fixedRateLimitWindow(
      new Date("2026-07-30T12:00:59.900Z"),
      60_000,
    )).toEqual({
      windowStart: new Date("2026-07-30T12:00:00.000Z"),
      expiresAt: new Date("2026-07-30T12:01:00.000Z"),
    });
  });

  it("builds server-derived tenant actor subjects and defines direct-route budgets", () => {
    expect(tenantActorRateLimitSubject({ tenantId: "tenant-1", userId: "user-1", guestSessionId: "guest-1" }))
      .toBe("tenant:tenant-1:user:user-1");
    expect(tenantActorRateLimitSubject({ tenantId: "tenant-1", guestSessionId: "guest-1" }))
      .toBe("tenant:tenant-1:guest:guest-1");
    expect(requestRateLimitPolicies.designCreate.limit).toBeLessThan(requestRateLimitPolicies.designMutation.limit);
    expect(requestRateLimitPolicies.locationSearch.scope).toBe("location-search");
    expect(requestRateLimitPolicies.productionDownload.scope).toBe("production-download");
    expect(requestRateLimitPolicies.shopifyPaidOrderRecovery.limit).toBeLessThanOrEqual(10);
  });

  it("allows the configured count and rejects the next request", async () => {
    let requestCount = 0;
    const now = new Date("2026-07-30T12:00:30.000Z");
    const store = async (input: { windowStart: Date; expiresAt: Date }) => ({
      requestCount: requestCount += 1,
      windowStart: input.windowStart,
      expiresAt: input.expiresAt,
    });
    const policy = { scope: "test", limit: 2, windowMs: 60_000 };

    await expect(enforceRateLimit({
      policy,
      subject: "tenant:1",
      secret: process.env.SESSION_HASH_SECRET!,
      now,
      store,
    })).resolves.toMatchObject({ remaining: 1 });
    await expect(enforceRateLimit({
      policy,
      subject: "tenant:1",
      secret: process.env.SESSION_HASH_SECRET!,
      now,
      store,
    })).resolves.toMatchObject({ remaining: 0 });
    await expect(enforceRateLimit({
      policy,
      subject: "tenant:1",
      secret: process.env.SESSION_HASH_SECRET!,
      now,
      store,
    })).rejects.toMatchObject({
      code: "REQUEST_RATE_LIMIT_EXCEEDED",
      receipt: { remaining: 0 },
    });
  });

  it("returns retry metadata without exposing the subject", () => {
    const error = new RequestRateLimitError("REQUEST_RATE_LIMIT_EXCEEDED", {
      limit: 10,
      remaining: 0,
      resetAt: new Date(Date.now() + 30_000),
    });
    const headers = requestRateLimitHeaders(error.receipt!);

    expect(headers["retry-after"]).toMatch(/^\d+$/);
    expect(headers["x-ratelimit-limit"]).toBe("10");
    expect(JSON.stringify(headers)).not.toContain("tenant:");
  });
});
