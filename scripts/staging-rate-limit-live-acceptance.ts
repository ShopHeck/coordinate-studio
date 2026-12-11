import assert from "node:assert/strict";

const origin = (process.env.STAGING_ORIGIN ?? "https://staging-studio.ourcoordinates.com")
  .replace(/\/$/, "");

type ProbeResult = {
  route: string;
  requestCount: number;
  firstLimitedRequest: number;
  statusCounts: Record<string, number>;
  retryAfterPresent: boolean;
  limitHeader: string | null;
};

async function exerciseLimit(route: string, expectedLimit: number): Promise<ProbeResult> {
  const statusCounts: Record<string, number> = {};
  let firstLimitedRequest = 0;
  let retryAfterPresent = false;
  let limitHeader: string | null = null;
  const requestsPerAttempt = expectedLimit + 5;
  let requestCount = 0;

  // A fixed-window bucket can roll over while this deliberately sequential
  // probe is running. One immediate retry keeps the acceptance deterministic
  // without sleeping or sending credentials: the first pass will already have
  // consumed part of the new window.
  for (let attempt = 1; attempt <= 2 && firstLimitedRequest === 0; attempt += 1) {
    for (let index = 1; index <= requestsPerAttempt; index += 1) {
      requestCount += 1;
      const response = await fetch(`${origin}${route}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
        redirect: "manual",
      });
      statusCounts[String(response.status)] = (statusCounts[String(response.status)] ?? 0) + 1;
      if (response.status !== 429) continue;

      firstLimitedRequest ||= requestCount;
      retryAfterPresent ||= Boolean(response.headers.get("retry-after"));
      limitHeader ??= response.headers.get("x-ratelimit-limit");
    }
  }

  assert.ok(firstLimitedRequest > 0, `${route} did not return 429 within the bounded probe`);
  assert.equal(limitHeader, String(expectedLimit), `${route} returned the wrong limit header`);
  assert.equal(retryAfterPresent, true, `${route} omitted retry-after`);

  return {
    route,
    requestCount,
    firstLimitedRequest,
    statusCounts,
    retryAfterPresent,
    limitHeader,
  };
}

const results = [];
results.push(await exerciseLimit("/api/shopify/storefront/session", 30));
results.push(await exerciseLimit("/api/shopify/storefront/places", 30));

console.log(JSON.stringify({
  origin,
  passed: true,
  probes: results,
  credentialsSent: false,
}, null, 2));
