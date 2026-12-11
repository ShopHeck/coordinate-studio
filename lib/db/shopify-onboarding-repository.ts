import "server-only";
import { withPrismaRead } from "@/lib/db/client";

export function countReadyShopifyProductionFiles(tenantId: string, connectionId: string) {
  return withPrismaRead((prisma) => prisma.productionFile.count({
    where: {
      tenantId, status: "READY", format: "SVG",
      productionJob: {
        tenantId,
        order: { tenantId, source: "SHOPIFY", storefrontConnectionId: connectionId, paymentStatus: "SUCCEEDED" },
      },
    },
  }));
}
