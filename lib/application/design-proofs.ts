import "server-only";

import { requireEnv, applicationBaseUrl } from "@/lib/config/env";
import {
  findAdminOrderDesignProofs,
  findBuyerDesignProofs,
  loadDesignProofSnapshot,
} from "@/lib/db/design-proof-repository";
import {
  buyerDesignProofRequestSchema,
  customerProofAspectRatio,
  generateCustomerProofSvg,
  signDesignProofPath,
  verifyDesignProofSignature,
} from "@/lib/domain/storefront/design-proof";

/**
 * Extension requests come from Shopify-hosted workers on another origin and
 * authenticate with a bearer session token (never cookies), so a wildcard
 * origin is safe and required.
 */
export const extensionCorsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-max-age": "600",
};

export const extensionJsonHeaders = {
  ...extensionCorsHeaders,
  "cache-control": "private, no-store",
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function proofSecret() {
  return requireEnv("SESSION_HASH_SECRET");
}

function absoluteProofUrl(requestUrl: string, reference: string) {
  const { path, expiresAt } = signDesignProofPath({ reference, secret: proofSecret() });
  return { url: `${applicationBaseUrl(requestUrl)}${path}`, expiresAt: expiresAt.toISOString() };
}

export async function buyerDesignProofs(input: { requestUrl: string; shopDomain: string; body: unknown }) {
  const { references } = buyerDesignProofRequestSchema.parse(input.body);
  const found = await findBuyerDesignProofs({ shopDomain: input.shopDomain, references });
  return found.map((proof) => ({
    reference: proof.reference,
    altText: `Approved engraving proof for ${proof.productName}`.slice(0, 200),
    aspectRatio: customerProofAspectRatio(proof.snapshot),
    ...absoluteProofUrl(input.requestUrl, proof.reference),
  }));
}

export async function adminOrderDesignProofs(input: {
  requestUrl: string;
  tenantId: string;
  shopDomain: string;
  orderId: string;
}) {
  if (!/^\d{1,20}$/.test(input.orderId)) return null;
  const order = await findAdminOrderDesignProofs({
    tenantId: input.tenantId,
    shopDomain: input.shopDomain,
    externalOrderId: `gid://shopify/Order/${input.orderId}`,
  });
  if (!order) return null;
  return {
    orderNumber: order.number,
    openIssues: order.storefrontIssues.map((issue) => issue.code),
    items: order.items.map((item) => ({
      productName: item.productName,
      quantity: item.quantity,
      productionStatus: item.productionJob?.status ?? null,
      proof: item.designReference ? absoluteProofUrl(input.requestUrl, item.designReference) : null,
    })),
  };
}

export class DesignProofNotFoundError extends Error {
  constructor() {
    super("DESIGN_PROOF_NOT_FOUND");
  }
}

export async function renderSignedDesignProof(input: {
  reference: string;
  exp: string | null;
  sig: string | null;
}) {
  if (!verifyDesignProofSignature({ ...input, secret: proofSecret() })) throw new DesignProofNotFoundError();
  const loaded = await loadDesignProofSnapshot(input.reference);
  if (!loaded) throw new DesignProofNotFoundError();
  return generateCustomerProofSvg(loaded.snapshot, `Approved proof: ${loaded.productName}`);
}
