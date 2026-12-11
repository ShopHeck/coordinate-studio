import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getServerEnv, requireEnv } from "@/lib/config/env";
import { sha256Hex } from "@/lib/domain/production/checksum";

export const STOREFRONT_MEDIA_BUCKET = "storefront-products";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const allowedTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);

export class StorefrontMediaError extends Error {
  constructor(public readonly code:
    | "STOREFRONT_MEDIA_NOT_CONFIGURED"
    | "STOREFRONT_MEDIA_INVALID_SOURCE"
    | "STOREFRONT_MEDIA_UNSUPPORTED_TYPE"
    | "STOREFRONT_MEDIA_TOO_LARGE"
    | "STOREFRONT_MEDIA_UNAVAILABLE") {
    super(code);
  }
}

export async function removeStorefrontMedia(paths: string[]) {
  if (!storefrontMediaConfigured()) throw new StorefrontMediaError("STOREFRONT_MEDIA_NOT_CONFIGURED");
  const supabase = serviceClient();
  for (let offset = 0; offset < paths.length; offset += 1_000) {
    const { error } = await supabase.storage
      .from(STOREFRONT_MEDIA_BUCKET)
      .remove(paths.slice(offset, offset + 1_000));
    if (error) throw new StorefrontMediaError("STOREFRONT_MEDIA_UNAVAILABLE");
  }
}

function serviceClient() {
  return createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-application-name": "coordinate-studio-storefront-import" } },
  });
}

function allowedSource(url: URL) {
  return url.protocol === "https:" && (url.hostname === "cdn.shopify.com" || url.hostname.endsWith(".shopifycdn.net"));
}

async function fetchAllowedSource(initialUrl: URL) {
  let current = initialUrl;
  for (let redirectCount = 0; redirectCount <= 3; redirectCount += 1) {
    if (!allowedSource(current)) throw new StorefrontMediaError("STOREFRONT_MEDIA_INVALID_SOURCE");
    const response = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (!response) throw new StorefrontMediaError("STOREFRONT_MEDIA_UNAVAILABLE");
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirectCount === 3) throw new StorefrontMediaError("STOREFRONT_MEDIA_INVALID_SOURCE");
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) throw new StorefrontMediaError("STOREFRONT_MEDIA_UNAVAILABLE");
    return response;
  }
  throw new StorefrontMediaError("STOREFRONT_MEDIA_INVALID_SOURCE");
}

function detectedImageType(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "image/png";
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.slice(start, start + length));
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "image/webp";
  if (ascii(4, 4) === "ftyp" && ["avif", "avis"].includes(ascii(8, 4))) return "image/avif";
  return null;
}

export function storefrontMediaConfigured() {
  const env = getServerEnv();
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

let bucketReady = false;

async function ensureBucket(supabase: ReturnType<typeof serviceClient>) {
  const { error } = await supabase.storage.createBucket(STOREFRONT_MEDIA_BUCKET, {
    public: true,
    fileSizeLimit: MAX_IMAGE_BYTES,
    allowedMimeTypes: [...allowedTypes.keys()],
  });
  if (error && !error.message.toLowerCase().includes("already exists")) {
    throw new StorefrontMediaError("STOREFRONT_MEDIA_UNAVAILABLE");
  }
  bucketReady = true;
}

function safeSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-").slice(-96);
}

async function uploadVerifiedStorefrontImage(input: {
  tenantId: string;
  connectionId: string;
  externalMediaId: string;
  bytes: Uint8Array;
  contentType: string;
  extension: string;
}) {
  const checksum = await sha256Hex(input.bytes);
  const storagePath = `${input.tenantId}/${input.connectionId}/${safeSegment(input.externalMediaId)}/${checksum}.${input.extension}`;
  const supabase = serviceClient();
  const upload = () => supabase.storage.from(STOREFRONT_MEDIA_BUCKET).upload(storagePath, input.bytes, {
    cacheControl: "31536000, immutable",
    contentType: input.contentType,
    upsert: false,
  });
  let { error } = await upload();
  if (error && !bucketReady && error.message.toLowerCase().includes("not found")) {
    await ensureBucket(supabase);
    ({ error } = await upload());
  }
  if (error && !error.message.toLowerCase().includes("already exists")) {
    throw new StorefrontMediaError("STOREFRONT_MEDIA_UNAVAILABLE");
  }
  bucketReady = true;
  const { data } = supabase.storage.from(STOREFRONT_MEDIA_BUCKET).getPublicUrl(storagePath);
  return {
    storagePath,
    publicUrl: data.publicUrl,
    checksum,
    contentType: input.contentType,
    byteSize: input.bytes.byteLength,
  };
}

export async function mirrorShopifyProductImage(input: {
  tenantId: string;
  connectionId: string;
  externalMediaId: string;
  sourceUrl: string;
}) {
  if (!storefrontMediaConfigured()) throw new StorefrontMediaError("STOREFRONT_MEDIA_NOT_CONFIGURED");
  const source = new URL(input.sourceUrl);
  if (!allowedSource(source)) throw new StorefrontMediaError("STOREFRONT_MEDIA_INVALID_SOURCE");
  const response = await fetchAllowedSource(source);
  const contentType = (response.headers.get("content-type") ?? "").split(";")[0].toLowerCase();
  const extension = allowedTypes.get(contentType);
  if (!extension) throw new StorefrontMediaError("STOREFRONT_MEDIA_UNSUPPORTED_TYPE");
  const announcedSize = Number(response.headers.get("content-length") ?? 0);
  if (announcedSize > MAX_IMAGE_BYTES) throw new StorefrontMediaError("STOREFRONT_MEDIA_TOO_LARGE");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw new StorefrontMediaError("STOREFRONT_MEDIA_TOO_LARGE");
  if (detectedImageType(bytes) !== contentType) throw new StorefrontMediaError("STOREFRONT_MEDIA_UNSUPPORTED_TYPE");
  return uploadVerifiedStorefrontImage({
    tenantId: input.tenantId,
    connectionId: input.connectionId,
    externalMediaId: input.externalMediaId,
    bytes,
    contentType,
    extension,
  });
}

export async function uploadCustomStorefrontImage(input: {
  tenantId: string;
  connectionId: string;
  externalMediaId: string;
  bytes: Uint8Array;
}) {
  if (!storefrontMediaConfigured()) throw new StorefrontMediaError("STOREFRONT_MEDIA_NOT_CONFIGURED");
  if (input.bytes.byteLength === 0) throw new StorefrontMediaError("STOREFRONT_MEDIA_UNSUPPORTED_TYPE");
  if (input.bytes.byteLength > MAX_IMAGE_BYTES) throw new StorefrontMediaError("STOREFRONT_MEDIA_TOO_LARGE");
  const contentType = detectedImageType(input.bytes);
  const extension = contentType ? allowedTypes.get(contentType) : undefined;
  if (!contentType || !extension) throw new StorefrontMediaError("STOREFRONT_MEDIA_UNSUPPORTED_TYPE");
  return uploadVerifiedStorefrontImage({
    tenantId: input.tenantId,
    connectionId: input.connectionId,
    externalMediaId: input.externalMediaId,
    bytes: input.bytes,
    contentType,
    extension,
  });
}
