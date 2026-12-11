import { z } from "zod";

const optionalUrl = z.string().url().optional();
const optionalNonEmpty = z.string().min(1).optional();
const optionalShopifyHandle = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/).optional();

export const serverEnvSchema = z.object({
  DATABASE_URL: optionalNonEmpty,
  DIRECT_URL: optionalNonEmpty,
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmpty,
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmpty,
  STRIPE_SECRET_KEY: optionalNonEmpty,
  STRIPE_WEBHOOK_SECRET: optionalNonEmpty,
  STRIPE_MODE: z.enum(["test", "live"]).default("test"),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: optionalNonEmpty,
  NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN: optionalNonEmpty,
  MAPBOX_SECRET_ACCESS_TOKEN: optionalNonEmpty,
  SHOPIFY_CLIENT_ID: optionalNonEmpty,
  SHOPIFY_CLIENT_SECRET: optionalNonEmpty,
  SHOPIFY_CLIENT_SECRET_PREVIOUS: optionalNonEmpty,
  SHOPIFY_API_VERSION: z.string().regex(/^\d{4}-(01|04|07|10)$/).default("2026-07"),
  SHOPIFY_SCOPES: z.string().min(1).default("read_products,read_orders,write_app_proxy"),
  SHOPIFY_PARTNER_ORGANIZATION_ID: z.string().regex(/^[A-Za-z0-9_-]+$/).optional(),
  SHOPIFY_PARTNER_ACCESS_TOKEN: optionalNonEmpty,
  SHOPIFY_APP_GID: z.string().regex(/^gid:\/\/shopify\/App\/\d+$/).optional(),
  SHOPIFY_APP_HANDLE: optionalShopifyHandle,
  SHOPIFY_STARTER_PLAN_HANDLE: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/).default("starter"),
  SHOPIFY_STUDIO_PLAN_HANDLE: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/).default("studio"),
  SHOPIFY_SCALE_PLAN_HANDLE: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/).default("scale"),
  SHOPIFY_EXPORT_METER_HANDLE: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/).default("production_ready_export"),
  SHOPIFY_BILLING_ENFORCEMENT: z.enum(["off", "observe", "enforce"]).default("observe"),
  STOREFRONT_CREDENTIAL_ENCRYPTION_KEY: optionalNonEmpty,
  NEXT_PUBLIC_APP_URL: optionalUrl,
  APP_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  SESSION_HASH_SECRET: z.string().min(32).optional(),
  PUBLIC_TENANT_SLUG: z.string().min(1).max(80).default("coordinate-studio-demo"),
  GUEST_SESSION_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  STOREFRONT_DESIGN_SESSION_MINUTES: z.coerce.number().int().min(15).max(1440).default(120),
  CRON_SECRET: z.string().min(32).optional(),
  OPERATIONS_ALERT_WEBHOOK_URL: z.string().url()
    .refine((value) => new URL(value).protocol === "https:", "Operations alerts require HTTPS.")
    .optional(),
  OPERATIONS_ALERT_WEBHOOK_TOKEN: z.string().min(32).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function isDeployedAppEnv(appEnv: ServerEnv["APP_ENV"]) {
  return appEnv === "staging" || appEnv === "production";
}

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid server environment: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function requireEnv<K extends keyof ServerEnv>(key: K): NonNullable<ServerEnv[K]> {
  const value = getServerEnv()[key];
  if (value === undefined || value === "") {
    throw new Error(`Required environment variable ${key} is not configured.`);
  }
  return value as NonNullable<ServerEnv[K]>;
}

export function integrationReadiness() {
  const env = getServerEnv();
  return {
    database: Boolean(env.DATABASE_URL),
    supabase: Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    productionStorage: Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
    privacyWorker: Boolean(
      env.NEXT_PUBLIC_SUPABASE_URL
      && env.SUPABASE_SERVICE_ROLE_KEY
      && env.CRON_SECRET,
    ),
    stripe: Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET),
    mapbox: Boolean(env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || env.MAPBOX_SECRET_ACCESS_TOKEN),
    shopify: Boolean(
      env.SHOPIFY_CLIENT_ID
      && env.SHOPIFY_CLIENT_SECRET
      && env.STOREFRONT_CREDENTIAL_ENCRYPTION_KEY
      && env.NEXT_PUBLIC_APP_URL
    ),
    shopifyAppPricing: Boolean(
      env.SHOPIFY_PARTNER_ORGANIZATION_ID
      && env.SHOPIFY_PARTNER_ACCESS_TOKEN
      && env.SHOPIFY_APP_GID
      && env.SHOPIFY_APP_HANDLE
    ),
    shopifyAppEvents: Boolean(env.SHOPIFY_CLIENT_ID && env.SHOPIFY_CLIENT_SECRET),
    operationsAlerts: Boolean(env.OPERATIONS_ALERT_WEBHOOK_URL && env.OPERATIONS_ALERT_WEBHOOK_TOKEN),
  };
}

export function applicationBaseUrl(requestUrl: string) {
  const env = getServerEnv();
  if (env.NEXT_PUBLIC_APP_URL) return new URL(env.NEXT_PUBLIC_APP_URL).origin;
  if (isDeployedAppEnv(env.APP_ENV)) {
    throw new Error(`NEXT_PUBLIC_APP_URL is required in ${env.APP_ENV}.`);
  }
  return new URL(requestUrl).origin;
}
