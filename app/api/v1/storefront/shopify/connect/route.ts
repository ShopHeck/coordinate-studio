export const dynamic = "force-dynamic";

const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};

/**
 * The legacy standalone OAuth initiator is deliberately retired. Public app
 * installation starts on a Shopify-owned surface and the embedded App Home
 * exchanges Shopify session tokens without asking for a shop domain.
 */
export async function POST() {
  return Response.json(
    {
      error: {
        code: "SHOPIFY_INSTALL_FROM_SHOPIFY_REQUIRED",
        message: "Open Coordinate Studio from Shopify Admin to install or reconnect.",
      },
    },
    { status: 409, headers },
  );
}
