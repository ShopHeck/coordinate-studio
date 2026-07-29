import { applicationBaseUrl, getServerEnv } from "@/lib/config/env";
import { createOwnedCheckout, CheckoutServiceError } from "@/lib/application/checkout";
import { CartRepositoryError } from "@/lib/db/cart-repository";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { checkoutIdempotencyKeySchema, checkoutRequestSchema } from "@/lib/domain/commerce/cart";
import { StripePaymentGateway } from "@/lib/integrations/payments/stripe";
import { resolveCommerceActor } from "@/lib/security/commerce-access";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

function repositoryError(error: CartRepositoryError) {
  const status = error.code === "CART_CHECKOUT_PENDING" || error.code === "CHECKOUT_ATTEMPT_CLOSED" ? 409
    : error.code === "DESIGN_NOT_APPROVED" ? 422
      : error.code === "CART_NOT_FOUND" ? 404
        : 400;
  return Response.json({ error: { code: error.code } }, { status, headers });
}

export async function POST(request: Request) {
  const [body, idempotencyKey] = await Promise.all([
    request.json().catch(() => null),
    Promise.resolve(request.headers.get("idempotency-key")),
  ]);
  const parsed = checkoutRequestSchema.safeParse(body);
  const parsedKey = checkoutIdempotencyKeySchema.safeParse(idempotencyKey);
  if (!parsed.success || !parsedKey.success) {
    return Response.json({ error: { code: "INVALID_CHECKOUT_REQUEST" } }, { status: 400, headers });
  }
  try {
    const env = getServerEnv();
    if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
      return Response.json({ error: { code: "STRIPE_NOT_CONFIGURED" } }, { status: 503, headers });
    }
    const catalog = await getPublicCatalog();
    if (!catalog.persistent) return Response.json({ error: { code: "DATABASE_NOT_CONFIGURED" } }, { status: 503, headers });
    const actor = await resolveCommerceActor(catalog.tenant.id, { ensureOrderAccess: true });
    const checkout = await createOwnedCheckout({
      tenantId: catalog.tenant.id,
      actor,
      email: parsed.data.email,
      fulfillmentMethod: parsed.data.fulfillmentMethod,
      idempotencyKey: parsedKey.data,
      baseUrl: applicationBaseUrl(request.url),
      gateway: new StripePaymentGateway(),
    });
    return Response.json({ data: checkout }, { status: 201, headers });
  } catch (error) {
    if (error instanceof CartRepositoryError) return repositoryError(error);
    if (error instanceof CheckoutServiceError) {
      return Response.json({ error: { code: error.code } }, { status: 503, headers });
    }
    console.error("checkout.create_failed", error);
    return Response.json({ error: { code: "CHECKOUT_CREATE_FAILED" } }, { status: 503, headers });
  }
}
