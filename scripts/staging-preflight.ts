import { DurableJobStatus, PrivacyRequestStatus, ShopifyAppSubscriptionStatus, ShopifyUsageEventStatus } from "@prisma/client";

import submissionManifest from "@/docs/launch/shopify-submission-evidence.json";
import { getServerEnv } from "@/lib/config/env";
import { withPrismaRead } from "@/lib/db/client";
import {
  evaluateStagingPreflight,
  stagingPreflightInputSchema,
} from "@/lib/domain/operations/staging-preflight";
import {
  evaluateShopifySubmissionEvidence,
  type ShopifySubmissionEvidence,
} from "@/lib/domain/operations/shopify-submission";

const strict = process.argv.includes("--strict");
const env = getServerEnv();
if (env.APP_ENV !== "staging") throw new Error("STAGING_PREFLIGHT_REQUIRES_STAGING_ENV");
if (!env.NEXT_PUBLIC_APP_URL || !env.NEXT_PUBLIC_APP_URL.includes("staging")) {
  throw new Error("STAGING_PREFLIGHT_REQUIRES_STAGING_ORIGIN");
}
const origin = new URL(env.NEXT_PUBLIC_APP_URL).origin;
const publicSiteOrigin = "https://studio.ourcoordinates.com";

async function status(path: string) {
  const response = await fetch(new URL(path, origin), {
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  return response.status;
}

async function publicDocument(path: string) {
  const response = await fetch(new URL(path, origin), {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  return { status: response.status, body: await response.text() };
}

const [
  healthResponse,
  privacyStatus,
  termsStatus,
  supportStatus,
  deletionStatus,
  faqDocument,
  shopifySetupDocument,
  changelogDocument,
  robotsDocument,
  sitemapDocument,
  anonymousPrivacyWorker,
  anonymousBillingWorker,
  database,
] = await Promise.all([
  fetch(new URL("/api/health", origin), { cache: "no-store", signal: AbortSignal.timeout(15_000) }),
  status("/privacy"),
  status("/terms"),
  status("/support"),
  status("/data-deletion"),
  publicDocument("/faq"),
  publicDocument("/merchant-setup"),
  publicDocument("/changelog"),
  publicDocument("/robots.txt"),
  publicDocument("/sitemap.xml"),
  status("/api/internal/workers/privacy"),
  status("/api/internal/workers/shopify-billing"),
  withPrismaRead(async (prisma) => {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1_000);
    const staleWebhookCutoff = new Date(Date.now() - 5 * 60 * 1_000);
    const staleUsageCutoff = new Date(Date.now() - 2 * 60 * 60 * 1_000);
    const [
      tenantRows,
      protectedRows,
      failedWebhooks24h,
      stalledWebhooks,
      durableDeadLetters,
      usageDeadLetters,
      staleUsageEvents,
      subscriptionSyncErrors,
      overduePrivacyRequests,
    ] = await Promise.all([
      prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(DISTINCT "tenantId") AS count
        FROM "StorefrontConnection"
        WHERE "provider" = 'SHOPIFY'::"StorefrontProvider"
          AND "status" = 'ACTIVE'::"StorefrontConnectionStatus"
          AND "disconnectedAt" IS NULL
      `,
      prisma.$queryRaw<Array<{ protected: boolean }>>`
        SELECT bool_and(
          c.relrowsecurity
          AND NOT has_table_privilege('anon', format('%I.%I', n.nspname, c.relname), 'SELECT,INSERT,UPDATE,DELETE')
          AND NOT has_table_privilege('authenticated', format('%I.%I', n.nspname, c.relname), 'SELECT,INSERT,UPDATE,DELETE')
        ) AS protected
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname IN ('WebhookEvent', 'DurableJob', 'ShopifyUsageEvent', 'ShopifyAppSubscription')
      `,
      prisma.webhookEvent.count({ where: { failedAt: { gte: dayAgo } } }),
      prisma.webhookEvent.count({ where: { processedAt: null, failedAt: null, createdAt: { lte: staleWebhookCutoff } } }),
      prisma.durableJob.count({ where: { status: DurableJobStatus.DEAD_LETTER } }),
      prisma.shopifyUsageEvent.count({ where: { status: ShopifyUsageEventStatus.DEAD_LETTER } }),
      prisma.shopifyUsageEvent.count({
        where: {
          status: { in: [ShopifyUsageEventStatus.PENDING, ShopifyUsageEventStatus.RETRY_WAIT] },
          occurredAt: { lte: staleUsageCutoff },
        },
      }),
      prisma.shopifyAppSubscription.count({ where: { status: ShopifyAppSubscriptionStatus.SYNC_ERROR } }),
      prisma.privacyRequest.count({
        where: {
          dueAt: { lt: new Date() },
          status: { notIn: [PrivacyRequestStatus.COMPLETED, PrivacyRequestStatus.LEGAL_HOLD] },
        },
      }),
    ]);
    return {
      activeShopifyTenants: Number(tenantRows[0]?.count ?? 0),
      protectedOperationalTables: protectedRows[0]?.protected ?? false,
      failedWebhooks24h,
      stalledWebhooks,
      durableDeadLetters,
      usageDeadLetters,
      staleUsageEvents,
      subscriptionSyncErrors,
      overduePrivacyRequests,
    };
  }),
]);

const health = await healthResponse.json() as {
  status?: string;
  integrations?: Record<string, boolean>;
};
const input = stagingPreflightInputSchema.parse({
  appEnv: env.APP_ENV,
  origin,
  endpoints: {
    health: healthResponse.status === 200 && health.status === "ok",
    privacy: privacyStatus === 200,
    terms: termsStatus === 200,
    support: supportStatus === 200,
    dataDeletion: deletionStatus === 200,
    faq: faqDocument.status === 200
      && faqDocument.body.includes("FAQPage")
      && faqDocument.body.includes("Does Coordinate Studio replace Shopify checkout"),
    shopifySetup: shopifySetupDocument.status === 200
      && shopifySetupDocument.body.includes("From product import to an operator-reviewed engraving file"),
    changelog: changelogDocument.status === 200
      && changelogDocument.body.includes("Shopify App Store launch candidate"),
    robots: robotsDocument.status === 200
      && robotsDocument.body.includes("Disallow: /dashboard/")
      && robotsDocument.body.includes(`${publicSiteOrigin}/sitemap.xml`),
    sitemap: sitemapDocument.status === 200
      && sitemapDocument.body.includes(`${publicSiteOrigin}/faq`)
      && sitemapDocument.body.includes(`${publicSiteOrigin}/merchant-setup`)
      && sitemapDocument.body.includes(`${publicSiteOrigin}/changelog`),
    privacyWorkerRejectsAnonymous: anonymousPrivacyWorker === 401,
    billingWorkerRejectsAnonymous: anonymousBillingWorker === 401,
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
  database,
});
const result = evaluateStagingPreflight(input, strict);
const submissionEvidence = evaluateShopifySubmissionEvidence(
  submissionManifest as ShopifySubmissionEvidence,
);
console.log(JSON.stringify({
  origin,
  ...result,
  preSubmissionEvidenceStillRequired: submissionEvidence.preSubmissionBlockers.map(({ id }) => id),
  reviewCompletionEvidenceStillRequired: submissionEvidence.reviewCompletionBlockers.map(({ id }) => id),
}, null, 2));
if (!result.passed) process.exitCode = 1;
