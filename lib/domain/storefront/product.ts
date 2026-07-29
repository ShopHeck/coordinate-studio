import { z } from "zod";

export const shopifyShopDomainSchema = z.string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/);

export const shopifyProductIdSchema = z.string().regex(/^gid:\/\/shopify\/Product\/\d+$/);
export const shopifyVariantIdSchema = z.string().regex(/^gid:\/\/shopify\/ProductVariant\/\d+$/);

export const storefrontImageSchema = z.object({
  id: z.string().min(1),
  url: z.string().url(),
  altText: z.string().nullable(),
  width: z.number().int().positive().max(20_000).nullable(),
  height: z.number().int().positive().max(20_000).nullable(),
}).strict();

export const normalizedStorefrontVariantSchema = z.object({
  id: shopifyVariantIdSchema,
  title: z.string().min(1),
  sku: z.string(),
  price: z.string().regex(/^\d+(?:\.\d+)?$/),
  compareAtPrice: z.string().regex(/^\d+(?:\.\d+)?$/).nullable(),
  selectedOptions: z.array(z.object({ name: z.string(), value: z.string() }).strict()),
  image: storefrontImageSchema.nullable(),
  updatedAt: z.coerce.date(),
}).strict();

export const normalizedStorefrontProductSchema = z.object({
  id: shopifyProductIdSchema,
  title: z.string().min(1),
  handle: z.string().min(1),
  description: z.string(),
  status: z.enum(["ACTIVE", "ARCHIVED", "DRAFT"]),
  vendor: z.string(),
  productType: z.string(),
  updatedAt: z.coerce.date(),
  images: z.array(storefrontImageSchema),
  variants: z.array(normalizedStorefrontVariantSchema).min(1),
}).strict();

export type NormalizedStorefrontProduct = z.infer<typeof normalizedStorefrontProductSchema>;

export const storefrontImportSchema = z.object({
  connectionId: z.string().uuid(),
  productIds: z.array(shopifyProductIdSchema).min(1).max(50).refine((ids) => new Set(ids).size === ids.length, "Duplicate products are not allowed."),
  idempotencyKey: z.string().uuid(),
}).strict();

export function normalizeShopifyShopDomain(input: string) {
  const raw = input.trim().toLowerCase();
  let candidate = raw;
  if (/^https?:\/\//.test(raw)) {
    const url = z.url().parse(raw);
    candidate = new URL(url).hostname;
  } else {
    candidate = raw.split("/")[0];
  }
  return shopifyShopDomainSchema.parse(candidate.includes(".") ? candidate : `${candidate}.myshopify.com`);
}

export function isFreshShopifyInstallTimestamp(timestampSeconds: number, nowMs = Date.now()) {
  if (!Number.isSafeInteger(timestampSeconds) || timestampSeconds <= 0) return false;
  const ageMs = nowMs - timestampSeconds * 1000;
  return ageMs >= -60_000 && ageMs <= 5 * 60_000;
}

export function shopifyNumericId(gid: string) {
  const value = gid.split("/").at(-1);
  if (!value || !/^\d+$/.test(value)) throw new Error("INVALID_SHOPIFY_GID");
  return value;
}

const zeroDecimalCurrencies = new Set(["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"]);
const threeDecimalCurrencies = new Set(["BHD", "JOD", "KWD", "OMR", "TND"]);

export function moneyToMinorUnits(value: string, currency: string) {
  const digits = zeroDecimalCurrencies.has(currency) ? 0 : threeDecimalCurrencies.has(currency) ? 3 : 2;
  const [whole, fraction = ""] = value.split(".");
  const normalizedFraction = `${fraction}${"0".repeat(digits)}`.slice(0, digits);
  const units = BigInt(whole) * (BigInt(10) ** BigInt(digits)) + BigInt(normalizedFraction || "0");
  if (units > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("STOREFRONT_PRICE_OUT_OF_RANGE");
  return Number(units);
}
