import "server-only";

import { StorefrontConnectionStatus, StorefrontSyncStatus } from "@prisma/client";
import { z } from "zod";

import { getServerEnv } from "@/lib/config/env";
import {
  claimStorefrontSync,
  completeStorefrontSync,
  getShopifyConnection,
  getShopifyConnectionByDomain,
  getStorefrontSync,
  findLinkedShopifyProduct,
  markShopifyConnectionReauthRequired,
  markStorefrontMediaFailed,
  markStorefrontMediaReady,
  rotateShopifyTokens,
  startStorefrontSync,
  upsertImportedShopifyProduct,
} from "@/lib/db/storefront-repository";
import { storefrontImportSchema } from "@/lib/domain/storefront/product";
import { decryptCredential, encryptCredential } from "@/lib/security/credential-envelope";
import {
  getShopifyProducts,
  listShopifyProducts,
  refreshShopifyAccessToken,
  ShopifyProviderError,
} from "@/lib/integrations/storefronts/shopify";
import { mirrorShopifyProductImage } from "@/lib/integrations/storage/storefront-media";
import type { StaffActor } from "@/lib/security/staff-access";

export class StorefrontApplicationError extends Error {
  constructor(public readonly code:
    | "STOREFRONT_CONNECTION_NOT_FOUND"
    | "STOREFRONT_REAUTH_REQUIRED"
    | "STOREFRONT_SYNC_CONFLICT"
    | "STOREFRONT_IMPORT_INCOMPLETE") {
    super(code);
  }
}

function credentialContext(tenantId: string, shopDomain: string) {
  return `${tenantId}:SHOPIFY:${shopDomain}`;
}

export async function getActiveShopifyAccessToken(tenantId: string, connectionId: string) {
  let connection = await getShopifyConnection(tenantId, connectionId);
  if (!connection) throw new StorefrontApplicationError("STOREFRONT_CONNECTION_NOT_FOUND");
  if (connection.status !== StorefrontConnectionStatus.ACTIVE) {
    throw new StorefrontApplicationError("STOREFRONT_REAUTH_REQUIRED");
  }
  const context = credentialContext(tenantId, connection.shopDomain);
  if (connection.tokenExpiresAt && connection.tokenExpiresAt.getTime() <= Date.now() + 5 * 60_000) {
    const refreshVersion = connection.version;
    if (!connection.refreshTokenCiphertext || !connection.refreshTokenExpiresAt || connection.refreshTokenExpiresAt <= new Date()) {
      await markShopifyConnectionReauthRequired(tenantId, connectionId);
      throw new StorefrontApplicationError("STOREFRONT_REAUTH_REQUIRED");
    }
    try {
      const refreshed = await refreshShopifyAccessToken(
        connection.shopDomain,
        await decryptCredential(connection.refreshTokenCiphertext, context),
      );
      const updated = await rotateShopifyTokens({
        tenantId,
        connectionId,
        expectedVersion: connection.version,
        accessTokenCiphertext: await encryptCredential(refreshed.accessToken, context),
        refreshTokenCiphertext: await encryptCredential(refreshed.refreshToken, context),
        tokenExpiresAt: refreshed.expiresAt,
        refreshTokenExpiresAt: refreshed.refreshTokenExpiresAt,
        scopes: refreshed.scopes,
      });
      if (!updated) {
        connection = await getShopifyConnection(tenantId, connectionId);
        if (!connection) throw new StorefrontApplicationError("STOREFRONT_CONNECTION_NOT_FOUND");
      } else {
        connection = await getShopifyConnection(tenantId, connectionId);
        if (!connection) throw new StorefrontApplicationError("STOREFRONT_CONNECTION_NOT_FOUND");
      }
    } catch (error) {
      if (error instanceof StorefrontApplicationError) throw error;
      const latest = await getShopifyConnection(tenantId, connectionId);
      if (
        latest
        && latest.status === StorefrontConnectionStatus.ACTIVE
        && latest.version !== refreshVersion
        && latest.tokenExpiresAt
        && latest.tokenExpiresAt.getTime() > Date.now() + 60_000
      ) {
        connection = latest;
      } else {
      await markShopifyConnectionReauthRequired(tenantId, connectionId);
      throw new StorefrontApplicationError("STOREFRONT_REAUTH_REQUIRED");
      }
    }
  }
  return {
    connection,
    accessToken: await decryptCredential(connection.accessTokenCiphertext, context),
  };
}

export async function browseShopifyCatalog(actor: StaffActor, input: { connectionId: string; after?: string | null; search?: string }) {
  const { connection, accessToken } = await getActiveShopifyAccessToken(actor.tenantId, input.connectionId);
  return listShopifyProducts({
    shopDomain: connection.shopDomain,
    accessToken,
    after: input.after,
    search: input.search,
  });
}

function errorCode(error: unknown) {
  if (error instanceof ShopifyProviderError || error instanceof StorefrontApplicationError) return error.code;
  if (error instanceof Error && /^[A-Z0-9_]+$/.test(error.message)) return error.message;
  return "STOREFRONT_IMPORT_FAILED";
}

export async function importSelectedShopifyProducts(actor: StaffActor, rawInput: unknown) {
  const parsedInput = storefrontImportSchema.parse(rawInput);
  const input = { ...parsedInput, productIds: [...parsedInput.productIds].sort() };
  const run = await startStorefrontSync({ tenantId: actor.tenantId, ...input });
  const persistedSelection = z.object({ schemaVersion: z.literal(1), productIds: z.array(z.string()) }).safeParse(run.selection);
  if (run.connectionId !== input.connectionId || !persistedSelection.success || persistedSelection.data.productIds.join("|") !== input.productIds.join("|")) {
    throw new StorefrontApplicationError("STOREFRONT_SYNC_CONFLICT");
  }
  if (run.status === StorefrontSyncStatus.SUCCEEDED || run.status === StorefrontSyncStatus.PARTIAL || run.status === StorefrontSyncStatus.FAILED) {
    return getStorefrontSync(actor.tenantId, run.id);
  }
  const claim = await claimStorefrontSync(actor.tenantId, input.connectionId, run.id);
  if (claim.count !== 1) return getStorefrontSync(actor.tenantId, run.id);

  let importedCount = 0;
  let failedCount = 0;
  const errors: Array<{ externalProductId: string; code: string }> = [];
  try {
    const { connection, accessToken } = await getActiveShopifyAccessToken(actor.tenantId, input.connectionId);
    const response = await getShopifyProducts({ shopDomain: connection.shopDomain, accessToken, productIds: input.productIds });
    const returnedIds = new Set(response.products.map((product) => product.id));
    for (const missingId of input.productIds.filter((id) => !returnedIds.has(id))) {
      failedCount += 1;
      errors.push({ externalProductId: missingId, code: "SHOPIFY_PRODUCT_NOT_FOUND" });
    }
    for (const product of response.products) {
      try {
        const imported = await upsertImportedShopifyProduct({
          tenantId: actor.tenantId,
          connectionId: input.connectionId,
          actorUserId: actor.userId,
          currency: response.shop.currencyCode,
          product,
        });
        await mirrorPendingMedia(actor.tenantId, imported.pendingMedia);
        importedCount += 1;
      } catch (error) {
        failedCount += 1;
        errors.push({ externalProductId: product.id, code: errorCode(error) });
      }
    }
  } catch (error) {
    failedCount = Math.max(failedCount, input.productIds.length - importedCount);
    errors.push({ externalProductId: "batch", code: errorCode(error) });
  }
  const skippedCount = Math.max(0, input.productIds.length - importedCount - failedCount);
  await completeStorefrontSync({
    tenantId: actor.tenantId,
    connectionId: input.connectionId,
    syncRunId: run.id,
    importedCount,
    skippedCount,
    failedCount,
    errors,
  });
  const completed = await getStorefrontSync(actor.tenantId, run.id);
  if (!completed) throw new StorefrontApplicationError("STOREFRONT_IMPORT_INCOMPLETE");
  return completed;
}

async function mirrorPendingMedia(
  tenantId: string,
  pendingMedia: Array<{ id: string; tenantId: string; connectionId: string; externalMediaId: string; sourceUrl: string }>,
) {
  for (const media of pendingMedia) {
    try {
      const mirrored = await mirrorShopifyProductImage(media);
      await markStorefrontMediaReady({ tenantId, assetId: media.id, ...mirrored });
    } catch (error) {
      const code = errorCode(error);
      console.error("storefront_media.mirror_failed", { code });
      await markStorefrontMediaFailed(tenantId, media.id, code);
      throw error;
    }
  }
}

export async function refreshLinkedShopifyProduct(shopDomain: string, numericProductId: string) {
  const connection = await getShopifyConnectionByDomain(shopDomain);
  if (!connection) return { disposition: "ignored" as const, code: "SHOPIFY_CONNECTION_NOT_FOUND" };
  const externalProductId = `gid://shopify/Product/${numericProductId}`;
  const link = await findLinkedShopifyProduct(connection.tenantId, connection.id, externalProductId);
  if (!link) return { disposition: "ignored" as const, code: "SHOPIFY_PRODUCT_NOT_SELECTED", connection };
  const auth = await getActiveShopifyAccessToken(connection.tenantId, connection.id);
  const response = await getShopifyProducts({
    shopDomain: connection.shopDomain,
    accessToken: auth.accessToken,
    productIds: [externalProductId],
  });
  const product = response.products[0];
  if (!product) return { disposition: "ignored" as const, code: "SHOPIFY_PRODUCT_NOT_FOUND", connection };
  const imported = await upsertImportedShopifyProduct({
    tenantId: connection.tenantId,
    connectionId: connection.id,
    actorUserId: null,
    currency: response.shop.currencyCode,
    product,
  });
  await mirrorPendingMedia(connection.tenantId, imported.pendingMedia);
  return { disposition: "updated" as const, productId: imported.productId, connection };
}

export function storefrontApiVersion() {
  return getServerEnv().SHOPIFY_API_VERSION;
}

export function storefrontCredentialContext(tenantId: string, shopDomain: string) {
  return credentialContext(tenantId, shopDomain);
}
