import { createHmac, randomUUID } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

import { getShopifyConnection } from "@/lib/db/storefront-repository";
import { resolveShopifyEmbeddedActor } from "@/lib/security/shopify-embedded-access";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const shops = [
  "coordinate-studio-dev.myshopify.com",
  "coordinate-studio-isolation.myshopify.com",
] as const;

function requireValue(value: string | undefined, message: string) {
  if (!value) throw new Error(message);
  return value;
}

const connectionString = requireValue(
  process.env.DATABASE_URL,
  "DATABASE_URL is required for the Shopify isolation smoke test.",
);
const clientId = requireValue(
  process.env.SHOPIFY_CLIENT_ID,
  "Shopify application credentials are required for the Shopify isolation smoke test.",
);
const clientSecret = requireValue(
  process.env.SHOPIFY_CLIENT_SECRET,
  "Shopify application credentials are required for the Shopify isolation smoke test.",
);

function encodeJson(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function createSessionToken(shopDomain: string, externalUserId: string) {
  const now = Math.floor(Date.now() / 1000);
  const encodedHeader = encodeJson({ alg: "HS256", typ: "JWT" });
  const encodedPayload = encodeJson({
    iss: `https://${shopDomain}/admin`,
    dest: `https://${shopDomain}`,
    aud: clientId,
    sub: externalUserId,
    iat: now,
    nbf: now - 1,
    exp: now + 60,
    jti: randomUUID(),
    sid: randomUUID(),
  });
  const unsigned = `${encodedHeader}.${encodedPayload}`;
  const signature = createHmac("sha256", clientSecret).update(unsigned).digest("base64url");
  return `${unsigned}.${signature}`;
}

function sessionRequest(token: string) {
  return new Request("https://coordinate-studio.test/api/v1/shopify/isolation-smoke", {
    headers: { authorization: `Bearer ${token}` },
  });
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

try {
  const records = await Promise.all(shops.map(async (shopDomain) => {
    const identities = await prisma.storefrontMerchantIdentity.findMany({
      where: { shopDomain },
      select: { tenantId: true, externalUserId: true },
    });
    const connections = await prisma.storefrontConnection.findMany({
      where: { shopDomain },
      select: {
        id: true,
        tenantId: true,
        status: true,
        scopes: true,
        accessTokenCiphertext: true,
      },
    });
    if (identities.length !== 1 || connections.length !== 1) {
      throw new Error(`SHOPIFY_ISOLATION_CARDINALITY_FAILED:${shopDomain}`);
    }
    return { shopDomain, identity: identities[0], connection: connections[0] };
  }));

  const [primary, isolation] = records;
  const primaryActor = await resolveShopifyEmbeddedActor(
    sessionRequest(createSessionToken(primary.shopDomain, primary.identity.externalUserId)),
    "dashboard:read",
  );
  const isolationActor = await resolveShopifyEmbeddedActor(
    sessionRequest(createSessionToken(isolation.shopDomain, isolation.identity.externalUserId)),
    "dashboard:read",
  );

  const [primaryOwn, isolationOwn, primaryCross, isolationCross] = await Promise.all([
    getShopifyConnection(primaryActor.tenantId, primary.connection.id),
    getShopifyConnection(isolationActor.tenantId, isolation.connection.id),
    getShopifyConnection(primaryActor.tenantId, isolation.connection.id),
    getShopifyConnection(isolationActor.tenantId, primary.connection.id),
  ]);

  const checks = {
    distinctTenants: primaryActor.tenantId !== isolationActor.tenantId,
    sessionActorsMatchStoredTenants:
      primaryActor.tenantId === primary.identity.tenantId
      && isolationActor.tenantId === isolation.identity.tenantId,
    bothConnectionsActive:
      primary.connection.status === "ACTIVE"
      && isolation.connection.status === "ACTIVE",
    bothCredentialsPresent:
      Boolean(primary.connection.accessTokenCiphertext)
      && Boolean(isolation.connection.accessTokenCiphertext),
    minimumScopesOnly:
      primary.connection.scopes.length === 1
      && primary.connection.scopes[0] === "read_products"
      && isolation.connection.scopes.length === 1
      && isolation.connection.scopes[0] === "read_products",
    ownConnectionsReadable: Boolean(primaryOwn) && Boolean(isolationOwn),
    crossConnectionsDenied: primaryCross === null && isolationCross === null,
  };

  if (Object.values(checks).some((passed) => !passed)) {
    throw new Error(`SHOPIFY_ISOLATION_SMOKE_FAILED:${JSON.stringify(checks)}`);
  }
  console.log(JSON.stringify(checks));
} finally {
  await prisma.$disconnect();
}
