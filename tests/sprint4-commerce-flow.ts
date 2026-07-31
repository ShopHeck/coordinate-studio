import assert from "node:assert/strict";

import { config } from "dotenv";

import type { CreateCheckoutGatewayInput, PaymentGateway } from "@/lib/integrations/payments/gateway";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const baseUrl = process.env.TEST_BASE_URL ?? "http://localhost:3010";
const runId = crypto.randomUUID().replaceAll("-", "");
const providerSessionId = `cs_test_${runId}`;
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
if (!webhookSecret) throw new Error("STRIPE_WEBHOOK_SECRET is required");
const verifiedWebhookSecret: string = webhookSecret;

const [{ default: Stripe }, checkoutModule, cartRepository, guestRepository, tokenModule, gatewayModule] = await Promise.all([
  import("stripe"),
  import("@/lib/application/checkout"),
  import("@/lib/db/cart-repository"),
  import("@/lib/db/guest-session-repository"),
  import("@/lib/security/guest-token"),
  import("@/lib/integrations/payments/gateway"),
]);

const catalogResponse = await fetch(`${baseUrl}/api/v1/catalog/products`);
assert.equal(catalogResponse.status, 200);
const catalog = await catalogResponse.json() as {
  meta: { persistent: boolean };
  data: Array<{ variants: Array<{ id: string }> }>;
  included: { templates: Array<{ id: string; slug: string }> };
};
assert.equal(catalog.meta.persistent, true, "Sprint 4 flow requires PostgreSQL");
const variantId = catalog.data[0]?.variants[0]?.id;
const template = catalog.included.templates.find((candidate) => candidate.slug === "coordinates-with-names");
assert.ok(variantId && template);
const templateId = template.id;

function cookies(...values: Array<string | undefined>) {
  return values.filter(Boolean).join("; ");
}

function cookieFrom(response: Response, name: string) {
  return response.headers.getSetCookie().map((value) => value.split(";", 1)[0]).find((value) => value.startsWith(`${name}=`));
}

async function createApprovedDesign(guestCookie?: string) {
  const create = await fetch(`${baseUrl}/api/v1/design-projects`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(guestCookie ? { cookie: guestCookie } : {}) },
    body: JSON.stringify({
      productVariantId: variantId,
      name: "Sprint 4 checkout design",
      latitude: 40.7128,
      longitude: -74.006,
      coordinateFormat: "cardinal",
      placeLabel: "New York City",
      placeAddress: "New York, NY",
    }),
  });
  assert.equal(create.status, 201);
  const project = (await create.json() as { data: { id: string; version: number } }).data;
  const nextGuestCookie = guestCookie ?? cookieFrom(create, "cs_guest_session");
  assert.ok(nextGuestCookie);
  const personalization = {
    templateId,
    primaryText: "M + A",
    secondaryText: "",
    dateText: "OCT 12 · 2022",
    message: "Where our story began",
    fontFamily: "serif",
    alignment: "center",
    fontScale: 1,
    letterSpacingMm: 0.04,
  };
  const design = await fetch(`${baseUrl}/api/v1/design-projects/${project.id}/design`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: nextGuestCookie },
    body: JSON.stringify({ ...personalization, expectedVersion: project.version }),
  });
  assert.equal(design.status, 200);
  const designed = (await design.json() as { data: { version: number } }).data;
  const approve = await fetch(`${baseUrl}/api/v1/design-projects/${project.id}/approve`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: nextGuestCookie },
    body: JSON.stringify({ expectedVersion: designed.version, confirmSpelling: true, confirmLocation: true, confirmProduction: true }),
  });
  assert.equal(approve.status, 200);
  return { projectId: project.id, guestCookie: nextGuestCookie };
}

const first = await createApprovedDesign();

const tamperedAdd = await fetch(`${baseUrl}/api/v1/cart/items`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: first.guestCookie },
  body: JSON.stringify({ designProjectId: first.projectId, unitPriceCents: 1, tenantId: "00000000-0000-4000-8000-000000000999" }),
});
assert.equal(tamperedAdd.status, 400, "client price and tenant fields must be rejected");

const add = await fetch(`${baseUrl}/api/v1/cart/items`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: first.guestCookie },
  body: JSON.stringify({ designProjectId: first.projectId }),
});
assert.equal(add.status, 201);
const cartCookie = cookieFrom(add, "cs_cart_session");
assert.ok(cartCookie);
let cart = (await add.json() as { data: { id: string; version: number; totalCents: number; items: Array<{ id: string }> } }).data;
assert.equal(cart.totalCents, 6400);

const update = await fetch(`${baseUrl}/api/v1/cart/items/${cart.items[0].id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json", cookie: cookies(first.guestCookie, cartCookie) },
  body: JSON.stringify({ quantity: 2, expectedVersion: cart.version }),
});
assert.equal(update.status, 200);
cart = (await update.json() as { data: typeof cart }).data;
assert.equal(cart.totalCents, 12_800);

const staleUpdate = await fetch(`${baseUrl}/api/v1/cart/items/${cart.items[0].id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json", cookie: cookies(first.guestCookie, cartCookie) },
  body: JSON.stringify({ quantity: 3, expectedVersion: cart.version - 1 }),
});
assert.equal(staleUpdate.status, 409);

const tamperedCheckout = await fetch(`${baseUrl}/api/v1/checkout-sessions`, {
  method: "POST",
  headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID(), cookie: cookies(first.guestCookie, cartCookie) },
  body: JSON.stringify({ email: "buyer@example.com", fulfillmentMethod: "SHIPPING", totalCents: 1 }),
});
assert.equal(tamperedCheckout.status, 400, "client totals must be rejected");

const rawGuestToken = first.guestCookie.split("=", 2)[1];
const rawCartToken = cartCookie.split("=", 2)[1];
const rawOrderToken = tokenModule.createGuestToken();
const secret = process.env.SESSION_HASH_SECRET;
assert.ok(secret);
const { getPublicCatalog } = await import("@/lib/db/catalog-repository");
const persistentCatalog = await getPublicCatalog();
const resolvedGuestSession = await guestRepository.findGuestSession(persistentCatalog.tenant.id, rawGuestToken);
assert.ok(resolvedGuestSession);
const actor = {
  guestSessionId: resolvedGuestSession.id,
  cartTokenHash: await tokenModule.hashGuestToken(rawCartToken, secret),
  orderTokenHash: await tokenModule.hashGuestToken(rawOrderToken, secret),
};

let gatewayCalls = 0;
let capturedGatewayInput: CreateCheckoutGatewayInput | null = null;
const gateway: PaymentGateway = {
  async createCheckoutSession(input) {
    gatewayCalls += 1;
    capturedGatewayInput = input;
    return { id: providerSessionId, url: `https://checkout.stripe.test/session/${runId}`, expiresAt: new Date(Date.now() + 30 * 60 * 1000) };
  },
  async expireCheckoutSession() {},
};
const idempotencyKey = crypto.randomUUID();
const checkout = await checkoutModule.createOwnedCheckout({
  tenantId: persistentCatalog.tenant.id,
  actor,
  email: "buyer@example.com",
  fulfillmentMethod: "SHIPPING",
  idempotencyKey,
  baseUrl,
  gateway,
});
assert.equal(checkout.providerSessionId, providerSessionId);
const repeatedCheckout = await checkoutModule.createOwnedCheckout({
  tenantId: persistentCatalog.tenant.id,
  actor,
  email: "buyer@example.com",
  fulfillmentMethod: "SHIPPING",
  idempotencyKey,
  baseUrl,
  gateway,
});
assert.equal(repeatedCheckout.checkoutUrl, checkout.checkoutUrl);
assert.equal(gatewayCalls, 1, "same idempotency key must not create a second provider session");
assert.ok(capturedGatewayInput);

const pendingMutation = await fetch(`${baseUrl}/api/v1/cart/items/${cart.items[0].id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json", cookie: cookies(first.guestCookie, cartCookie) },
  body: JSON.stringify({ quantity: 3, expectedVersion: cart.version }),
});
assert.equal(pendingMutation.status, 409, "pending cart items cannot be mutated");

function stripeEvent(id: string, type: string, paymentStatus: "paid" | "unpaid", amountTotal = 12_800) {
  const gatewayInput = capturedGatewayInput as CreateCheckoutGatewayInput;
  return JSON.stringify({
    id,
    object: "event",
    api_version: "2025-06-30.basil",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    type,
    data: {
      object: {
        id: providerSessionId,
        object: "checkout.session",
        amount_total: amountTotal,
        currency: "usd",
        customer_email: "buyer@example.com",
        customer_details: { email: "buyer@example.com", name: "Test Buyer", phone: null, address: { line1: "1 Test Way", line2: null, city: "New York", state: "NY", postal_code: "10001", country: "US" } },
        metadata: { commerceSource: "DIRECT", tenantId: gatewayInput.tenantId, cartId: gatewayInput.cartId, orderId: gatewayInput.orderId, paymentId: gatewayInput.paymentId },
        payment_intent: `pi_test_${runId}`,
        payment_status: paymentStatus,
        status: type === "checkout.session.expired" ? "expired" : "complete",
      },
    },
  });
}

async function sendWebhook(payload: string) {
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: verifiedWebhookSecret });
  return fetch(`${baseUrl}/api/webhooks/stripe`, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": signature }, body: payload });
}

const amountMismatch = await sendWebhook(stripeEvent(`evt_test_${runId}_amount_mismatch`, "checkout.session.completed", "paid", 1));
assert.equal(amountMismatch.status, 200);
assert.equal((await amountMismatch.json() as { data: { disposition: string; code: string } }).data.code, "PAYMENT_AMOUNT_MISMATCH");

const paidPayload = stripeEvent(`evt_test_${runId}_paid`, "checkout.session.completed", "paid");
const paidWebhook = await sendWebhook(paidPayload);
assert.equal(paidWebhook.status, 200);
assert.equal((await paidWebhook.json() as { data: { disposition: string } }).data.disposition, "processed");
const duplicateWebhook = await sendWebhook(paidPayload);
assert.equal(duplicateWebhook.status, 200);
assert.equal((await duplicateWebhook.json() as { data: { disposition: string } }).data.disposition, "duplicate");
const lateFailure = await sendWebhook(stripeEvent(`evt_test_${runId}_late_failure`, "checkout.session.async_payment_failed", "unpaid"));
assert.equal(lateFailure.status, 200);

const orderCookie = `cs_order_access=${rawOrderToken}`;
const orderResponse = await fetch(`${baseUrl}/api/v1/orders/${checkout.orderId}`, { headers: { cookie: orderCookie } });
assert.equal(orderResponse.status, 200);
const order = (await orderResponse.json() as { data: { status: string; paymentStatus: string; totalCents: number } }).data;
assert.equal(order.status, "READY_FOR_PRODUCTION");
assert.equal(order.paymentStatus, "SUCCEEDED", "late failure cannot regress success");
assert.equal(order.totalCents, 12_800);
assert.equal((await fetch(`${baseUrl}/api/v1/orders/${checkout.orderId}`)).status, 404, "order access must be owner-scoped");

const second = await createApprovedDesign(first.guestCookie);
const addSecond = await fetch(`${baseUrl}/api/v1/cart/items`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: cookies(first.guestCookie, cartCookie) },
  body: JSON.stringify({ designProjectId: second.projectId }),
});
assert.equal(addSecond.status, 201);
const failedActor = { ...actor, orderTokenHash: await tokenModule.hashGuestToken(rawOrderToken, secret) };
const failingGateway: PaymentGateway = {
  async createCheckoutSession() { throw new gatewayModule.PaymentGatewayError("TEST_PROVIDER_REJECTION", false); },
  async expireCheckoutSession() {},
};
await assert.rejects(
  checkoutModule.createOwnedCheckout({ tenantId: persistentCatalog.tenant.id, actor: failedActor, email: "buyer@example.com", fulfillmentMethod: "SHIPPING", idempotencyKey: crypto.randomUUID(), baseUrl, gateway: failingGateway }),
  (error: unknown) => error instanceof checkoutModule.CheckoutServiceError && error.code === "PAYMENT_PROVIDER_UNAVAILABLE",
);
const recoverableCart = await cartRepository.getOwnedCart(persistentCatalog.tenant.id, actor);
assert.equal(recoverableCart?.status, "ACTIVE");
assert.equal(recoverableCart?.items.length, 1);

console.log(`Sprint 4 commerce flow passed. Paid order: ${checkout.orderId}`);
