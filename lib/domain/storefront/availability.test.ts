import { describe, expect, it } from "vitest";

import {
  SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG,
  storefrontAvailabilityUpdateSchema,
} from "@/lib/domain/storefront/availability";

describe("Shopify storefront availability", () => {
  it("accepts only the explicit customer availability switch", () => {
    expect(storefrontAvailabilityUpdateSchema.parse({ enabled: false })).toEqual({ enabled: false });
    expect(storefrontAvailabilityUpdateSchema.safeParse({ enabled: true, tenantId: "untrusted" }).success).toBe(false);
    expect(SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG).toBe("shopify-storefront-personalization");
  });
});
