import "server-only";

import { z } from "zod";

import { getActiveShopifyAccessToken, StorefrontApplicationError } from "@/lib/application/storefront";
import { getPersonalizationFee, setPersonalizationFee } from "@/lib/db/storefront-fee-repository";
import {
  PERSONALIZATION_FEE_TAG,
  PERSONALIZATION_REQUIRED_TAG,
  personalizationFeeUpdateSchema,
  type PersonalizationFeeConfig,
} from "@/lib/domain/storefront/personalization-fee";
import { getShopifyFeeVariant, ShopifyProviderError } from "@/lib/integrations/storefronts/shopify";
import { storefrontCatalogAccessErrorResponse } from "@/lib/security/storefront-catalog-access";
import type { StaffActor } from "@/lib/security/staff-access";

export const personalizationFeeHeaders = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};

export class PersonalizationFeeError extends Error {
  constructor(public readonly code:
    | "PERSONALIZATION_FEE_VARIANT_NOT_FOUND"
    | "PERSONALIZATION_FEE_PRODUCT_NOT_ACTIVE"
    | "PERSONALIZATION_FEE_TAG_MISSING"
    | "PERSONALIZATION_FEE_PRODUCT_REQUIRES_PERSONALIZATION"
    | "PERSONALIZATION_FEE_PRICE_INVALID") {
    super(code);
  }
}

function view(config: PersonalizationFeeConfig | null) {
  return {
    fee: config,
    tags: { fee: PERSONALIZATION_FEE_TAG, required: PERSONALIZATION_REQUIRED_TAG },
  };
}

export async function readPersonalizationFeeSettings(actor: Pick<StaffActor, "tenantId">, connectionId: string) {
  const id = z.string().uuid().parse(connectionId);
  return view(await getPersonalizationFee(actor.tenantId, id));
}

/**
 * Sets or clears the fee variant. The price and product come from Shopify,
 * never from the request. The connection is looked up under the actor's tenant.
 */
export async function updatePersonalizationFeeSettings(actor: StaffActor, rawInput: unknown) {
  const input = personalizationFeeUpdateSchema.parse(rawInput);
  const { connection, accessToken } = await getActiveShopifyAccessToken(actor.tenantId, input.connectionId);
  if (input.externalVariantId === null) {
    return view(await setPersonalizationFee({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      connectionId: connection.id,
      config: null,
    }));
  }
  const variant = await getShopifyFeeVariant({
    shopDomain: connection.shopDomain,
    accessToken,
    variantId: input.externalVariantId,
  });
  if (!variant) throw new PersonalizationFeeError("PERSONALIZATION_FEE_VARIANT_NOT_FOUND");
  if (variant.productStatus !== "ACTIVE") throw new PersonalizationFeeError("PERSONALIZATION_FEE_PRODUCT_NOT_ACTIVE");
  const tags = variant.tags.map((tag) => tag.trim().toLowerCase());
  if (!tags.includes(PERSONALIZATION_FEE_TAG)) throw new PersonalizationFeeError("PERSONALIZATION_FEE_TAG_MISSING");
  if (tags.includes(PERSONALIZATION_REQUIRED_TAG)) {
    throw new PersonalizationFeeError("PERSONALIZATION_FEE_PRODUCT_REQUIRES_PERSONALIZATION");
  }
  if (!(Number(variant.priceAmount) > 0)) throw new PersonalizationFeeError("PERSONALIZATION_FEE_PRICE_INVALID");
  return view(await setPersonalizationFee({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    connectionId: connection.id,
    config: {
      schemaVersion: 1,
      connectionId: connection.id,
      externalProductId: variant.externalProductId,
      externalVariantId: variant.externalVariantId,
      productTitle: variant.productTitle.slice(0, 255),
      variantTitle: variant.variantTitle.slice(0, 255),
      priceAmount: variant.priceAmount,
      currency: variant.currency,
    },
  }));
}

export function personalizationFeeErrorResponse(error: unknown) {
  const accessError = storefrontCatalogAccessErrorResponse(error, personalizationFeeHeaders);
  if (accessError) return accessError;
  if (error instanceof z.ZodError) {
    return Response.json(
      { error: { code: "INVALID_PERSONALIZATION_FEE", fields: error.flatten().fieldErrors } },
      { status: 400, headers: personalizationFeeHeaders },
    );
  }
  if (error instanceof PersonalizationFeeError) {
    return Response.json(
      { error: { code: error.code } },
      { status: error.code === "PERSONALIZATION_FEE_VARIANT_NOT_FOUND" ? 404 : 422, headers: personalizationFeeHeaders },
    );
  }
  if (error instanceof StorefrontApplicationError) {
    return Response.json(
      { error: { code: error.code } },
      { status: error.code === "STOREFRONT_CONNECTION_NOT_FOUND" ? 404 : 409, headers: personalizationFeeHeaders },
    );
  }
  if (error instanceof ShopifyProviderError) {
    return Response.json({ error: { code: error.code } }, { status: 502, headers: personalizationFeeHeaders });
  }
  console.error("personalization_fee.failed", { error: error instanceof Error ? error.name : "UnknownError" });
  return Response.json(
    { error: { code: "PERSONALIZATION_FEE_UNAVAILABLE" } },
    { status: 503, headers: personalizationFeeHeaders },
  );
}
