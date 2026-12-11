import { evaluateProductionPreflight } from "@/lib/domain/operations/production-preflight";

const origin = "https://studio.ourcoordinates.com" as const;

async function response(path: string) {
  return fetch(new URL(path, origin), {
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
}

const [
  healthResponse,
  privacy,
  terms,
  support,
  dataDeletion,
  faq,
  merchantSetup,
  changelog,
  robots,
  sitemap,
  privacyWorker,
  billingWorker,
] = await Promise.all([
  response("/api/health"),
  response("/privacy"),
  response("/terms"),
  response("/support"),
  response("/data-deletion"),
  response("/faq"),
  response("/merchant-setup"),
  response("/changelog"),
  response("/robots.txt"),
  response("/sitemap.xml"),
  response("/api/internal/workers/privacy"),
  response("/api/internal/workers/shopify-billing"),
]);

const health = await healthResponse.json() as {
  status?: string;
  integrations?: Record<string, boolean>;
};
const result = evaluateProductionPreflight({
  origin,
  endpoints: {
    health: healthResponse.status === 200 && health.status === "ok",
    privacy: privacy.status === 200,
    terms: terms.status === 200,
    support: support.status === 200,
    dataDeletion: dataDeletion.status === 200,
    faq: faq.status === 200,
    merchantSetup: merchantSetup.status === 200,
    changelog: changelog.status === 200,
    robots: robots.status === 200,
    sitemap: sitemap.status === 200,
    privacyWorkerRejectsAnonymous: privacyWorker.status === 401,
    billingWorkerRejectsAnonymous: billingWorker.status === 401,
  },
  integrations: {
    database: health.integrations?.database === true,
    supabase: health.integrations?.supabase === true,
    productionStorage: health.integrations?.productionStorage === true,
    privacyWorker: health.integrations?.privacyWorker === true,
    mapbox: health.integrations?.mapbox === true,
    shopify: health.integrations?.shopify === true,
    shopifyAppPricing: health.integrations?.shopifyAppPricing === true,
    shopifyAppEvents: health.integrations?.shopifyAppEvents === true,
    operationsAlerts: health.integrations?.operationsAlerts === true,
  },
});

console.log(JSON.stringify({ origin, ...result }, null, 2));
if (!result.passed) process.exitCode = 1;
