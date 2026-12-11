import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

import { prismaPgConfig } from "@/lib/db/connection";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
if (!connectionString || !clientSecret) {
  throw new Error("Database and Shopify configuration are required for the privacy flow.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg(prismaPgConfig(connectionString)) });
const runId = crypto.randomUUID();
const webhookId = `privacy-flow-${runId}`;
const customerRedactWebhookId = `${webhookId}-customer-redact`;
const shopRedactWebhookId = `${webhookId}-shop-redact`;
const { POST } = await import("@/app/api/webhooks/storefront/shopify/compliance/route");

function signature(body: string) {
  return createHmac("sha256", clientSecret!).update(body).digest("base64");
}

function privacyRequest(input: {
  body: string;
  shopDomain: string;
  topic?: string;
  webhookExternalId?: string;
  hmac?: string;
}) {
  return new Request("https://studio.ourcoordinates.com/api/webhooks/storefront/shopify/compliance", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-shopify-hmac-sha256": input.hmac ?? signature(input.body),
      "x-shopify-shop-domain": input.shopDomain,
      "x-shopify-topic": input.topic ?? "customers/data_request",
      "x-shopify-webhook-id": input.webhookExternalId ?? webhookId,
    },
    body: input.body,
  });
}

let tenantId: string | undefined;
try {
  const shopNumericId = `7${Date.now()}`;
  const tenant = await prisma.tenant.create({
    data: {
      slug: `privacy-flow-${runId}`,
      name: "Privacy flow fixture",
      storefrontConnections: {
        create: {
          provider: "SHOPIFY",
          shopDomain: `privacy-${runId.slice(0, 12)}.myshopify.com`,
          externalShopId: `gid://shopify/Shop/${shopNumericId}`,
          displayName: "Privacy flow fixture",
          status: "ACTIVE",
          accessTokenCiphertext: "test-only-ciphertext",
          scopes: ["read_products", "read_orders", "write_app_proxy"],
          apiVersion: "2026-07",
          syncPolicy: { schemaVersion: 1, mode: "test" },
        },
      },
    },
    include: { storefrontConnections: true },
  });
  tenantId = tenant.id;
  const connection = tenant.storefrontConnections[0];
  assert.ok(connection);

  const body = JSON.stringify({
    shop_id: shopNumericId,
    shop_domain: connection.shopDomain,
    orders_requested: [],
    customer: { id: `8${Date.now()}` },
    data_request: { id: `9${Date.now()}` },
  });

  const accepted = await POST(privacyRequest({ body, shopDomain: connection.shopDomain }));
  const acceptedBody = await accepted.json() as {
    data?: { requestStatus?: string; disposition?: string };
  };
  assert.equal(accepted.status, 200);
  assert.equal(acceptedBody.data?.requestStatus, "COMPLETED");
  assert.equal(acceptedBody.data?.disposition, "no_matching_data");

  const cliSampleBody = JSON.stringify({
    shop_id: shopNumericId,
    shop_domain: "{shop}.myshopify.com",
    orders_requested: [],
    customer: { id: `8${Date.now() + 2}` },
    data_request: { id: `9${Date.now() + 2}` },
  });
  const cliSample = await POST(privacyRequest({
    body: cliSampleBody,
    shopDomain: connection.shopDomain,
    webhookExternalId: `${webhookId}-cli-sample`,
  }));
  assert.equal(cliSample.status, 200);

  const stored = await prisma.webhookEvent.findUnique({
    where: { provider_externalId: { provider: "shopify", externalId: webhookId } },
    include: { privacyRequest: true },
  });
  assert.ok(stored?.privacyRequest);
  assert.equal(stored.tenantId, tenant.id);
  assert.equal(stored.privacyRequest.subjectReferenceHash.length, 64);
  assert.deepEqual(stored.privacyRequest.resourceReferenceHashes, []);
  assert.equal(stored.privacyRequest.status, "COMPLETED");
  assert.equal(stored.privacyRequest.matchedOrderCount, 0);
  assert.equal(JSON.stringify(stored.payload).includes("customer"), false);
  assert.equal(JSON.stringify(stored.payload).includes("orders_requested"), false);

  const duplicate = await POST(privacyRequest({ body, shopDomain: connection.shopDomain }));
  const duplicateBody = await duplicate.json() as {
    data?: { disposition?: string };
  };
  assert.equal(duplicate.status, 200);
  assert.equal(duplicateBody.data?.disposition, "duplicate");

  const invalid = await POST(privacyRequest({
    body: "{not-json",
    shopDomain: connection.shopDomain,
    webhookExternalId: `${webhookId}-invalid`,
    hmac: "invalid",
  }));
  assert.equal(invalid.status, 401);

  const mismatched = await POST(privacyRequest({
    body,
    shopDomain: "wrong-shop.myshopify.com",
    webhookExternalId: `${webhookId}-mismatch`,
  }));
  assert.equal(mismatched.status, 400);

  const customerRedactBody = JSON.stringify({
    shop_id: shopNumericId,
    shop_domain: connection.shopDomain,
    customer: { id: `8${Date.now() + 1}` },
    orders_to_redact: [],
  });
  const customerRedact = await POST(privacyRequest({
    body: customerRedactBody,
    shopDomain: connection.shopDomain,
    topic: "customers/redact",
    webhookExternalId: customerRedactWebhookId,
  }));
  const customerRedactResult = await customerRedact.json() as {
    data?: { requestStatus?: string; disposition?: string };
  };
  assert.equal(customerRedact.status, 200);
  assert.equal(customerRedactResult.data?.requestStatus, "COMPLETED");
  assert.equal(customerRedactResult.data?.disposition, "no_matching_data");

  const shopRedactBody = JSON.stringify({
    shop_id: shopNumericId,
    shop_domain: connection.shopDomain,
  });
  const shopRedact = await POST(privacyRequest({
    body: shopRedactBody,
    shopDomain: connection.shopDomain,
    topic: "shop/redact",
    webhookExternalId: shopRedactWebhookId,
  }));
  const shopRedactResult = await shopRedact.json() as {
    data?: { requestStatus?: string; disposition?: string };
  };
  assert.equal(shopRedact.status, 200);
  assert.equal(shopRedactResult.data?.requestStatus, "COMPLETED");
  assert.equal(shopRedactResult.data?.disposition, "shop_redacted");
  const redactedConnection = await prisma.storefrontConnection.findUnique({
    where: { id: connection.id },
  });
  assert.equal(redactedConnection?.accessTokenCiphertext, "");
  assert.equal(redactedConnection?.externalShopId, null);
  assert.equal(redactedConnection?.displayName, null);
  assert.equal(redactedConnection?.status, "DISCONNECTED");
  assert.match(redactedConnection?.shopDomain ?? "", /^redacted-[a-f0-9]{20}[.]myshopify[.]com$/);

  console.log(JSON.stringify({
    validAccepted: true,
    duplicateIdempotent: true,
    invalidHmacRejected: true,
    crossShopRejected: true,
    rawCustomerPayloadNotStored: true,
    customerRedactionAccepted: true,
    shopCredentialsAndIdentityRedacted: true,
    shopifyCliSampleAccepted: true,
  }));
} finally {
  if (tenantId) {
    await prisma.$transaction([
      prisma.auditLog.deleteMany({ where: { tenantId } }),
      prisma.privacyRequest.deleteMany({ where: { tenantId } }),
      prisma.webhookEvent.deleteMany({ where: { tenantId } }),
      prisma.storefrontConnection.deleteMany({ where: { tenantId } }),
      prisma.tenant.deleteMany({ where: { id: tenantId } }),
    ]);
  }
  await prisma.$disconnect();
}
