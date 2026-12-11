import "server-only";

import { withPrismaRead } from "@/lib/db/client";

const activeShopifyConnection = (shopDomain: string) => ({
  shopDomain,
  provider: "SHOPIFY" as const,
  status: "ACTIVE" as const,
  disconnectedAt: null,
});

/**
 * Buyer surfaces (Thank-you / Order status). The shop comes only from a verified
 * session token; references are opaque 256-bit bearer values the buyer already
 * holds in their own line properties. Unknown, foreign, or unapproved references
 * are silently omitted so the response never confirms another shop's designs.
 */
export async function findBuyerDesignProofs(input: { shopDomain: string; references: string[] }) {
  return withPrismaRead(async (prisma) => {
    const rows = await prisma.storefrontDesignSession.findMany({
      where: {
        designReference: { in: [...new Set(input.references)] },
        status: "APPROVED",
        connection: activeShopifyConnection(input.shopDomain),
        designProjectId: { not: null },
      },
      select: {
        tenantId: true,
        designReference: true,
        connection: { select: { tenantId: true } },
        product: { select: { name: true } },
        designProject: { select: { tenantId: true, approvedSnapshot: true } },
      },
      take: 20,
    });
    return rows
      .filter((row) => row.designReference && row.connection.tenantId === row.tenantId)
      .map((row) => ({
        reference: row.designReference as string,
        productName: row.product.name,
        snapshot: row.designProject?.tenantId === row.tenantId ? row.designProject.approvedSnapshot : null,
      }));
  });
}

/** Loads the immutable approved snapshot for a signed proof link. */
export async function loadDesignProofSnapshot(reference: string) {
  return withPrismaRead(async (prisma) => {
    const row = await prisma.storefrontDesignSession.findUnique({
      where: { designReference: reference },
      select: {
        tenantId: true,
        status: true,
        connection: { select: { tenantId: true, status: true, disconnectedAt: true } },
        product: { select: { name: true } },
        designProject: { select: { tenantId: true, approvedSnapshot: true } },
      },
    });
    if (
      !row
      || row.status !== "APPROVED"
      || row.connection.status !== "ACTIVE"
      || row.connection.disconnectedAt
      || row.connection.tenantId !== row.tenantId
      || !row.designProject
      || row.designProject.tenantId !== row.tenantId
      || row.designProject.approvedSnapshot === null
    ) {
      return null;
    }
    return { snapshot: row.designProject.approvedSnapshot, productName: row.product.name };
  });
}

/**
 * Staff surface (Admin order details block). Tenant comes from the verified
 * staff actor; the shop must match that tenant's active connection.
 */
export async function findAdminOrderDesignProofs(input: {
  tenantId: string;
  shopDomain: string;
  externalOrderId: string;
}) {
  return withPrismaRead(async (prisma) => {
    const order = await prisma.order.findFirst({
      where: {
        tenantId: input.tenantId,
        externalOrderId: input.externalOrderId,
        retentionPurgedAt: null,
        storefrontConnection: { ...activeShopifyConnection(input.shopDomain), tenantId: input.tenantId },
      },
      select: {
        id: true,
        number: true,
        items: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            productName: true,
            quantity: true,
            designReference: true,
            productionJob: { select: { id: true, status: true } },
          },
        },
        storefrontIssues: {
          where: { status: "OPEN" },
          select: { code: true, externalLineItemId: true },
        },
      },
    });
    return order;
  });
}
