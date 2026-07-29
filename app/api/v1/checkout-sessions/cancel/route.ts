import { cancelOwnedCheckout, CheckoutServiceError } from "@/lib/application/checkout";
import { CartRepositoryError } from "@/lib/db/cart-repository";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { cancelCheckoutSchema } from "@/lib/domain/commerce/cart";
import { StripePaymentGateway } from "@/lib/integrations/payments/stripe";
import { resolveCommerceActor } from "@/lib/security/commerce-access";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function POST(request: Request) {
  const body = cancelCheckoutSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: { code: "INVALID_CANCEL_REQUEST" } }, { status: 400, headers });
  try {
    const catalog = await getPublicCatalog();
    if (!catalog.persistent) return Response.json({ error: { code: "DATABASE_NOT_CONFIGURED" } }, { status: 503, headers });
    const actor = await resolveCommerceActor(catalog.tenant.id);
    await cancelOwnedCheckout({
      tenantId: catalog.tenant.id,
      orderId: body.data.orderId,
      actor,
      gateway: new StripePaymentGateway(),
    });
    return Response.json({ data: { cancelled: true } }, { headers });
  } catch (error) {
    if (error instanceof CartRepositoryError) {
      const status = error.code === "PAYMENT_ALREADY_SUCCEEDED" ? 409 : 404;
      return Response.json({ error: { code: error.code } }, { status, headers });
    }
    if (error instanceof CheckoutServiceError) {
      return Response.json({ error: { code: error.code } }, { status: 409, headers });
    }
    console.error("checkout.cancel_failed", error);
    return Response.json({ error: { code: "CHECKOUT_CANCEL_FAILED" } }, { status: 503, headers });
  }
}
