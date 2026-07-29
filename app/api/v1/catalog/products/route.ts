import { getPublicCatalog } from "@/lib/db/catalog-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalog = await getPublicCatalog();
    return Response.json({
      data: catalog.products,
      included: { templates: catalog.templates },
      meta: {
        tenant: { slug: catalog.tenant.slug, name: catalog.tenant.name },
        source: catalog.source,
        persistent: catalog.persistent,
      },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "CATALOG_UNAVAILABLE";
    return Response.json(
      { error: { code, message: "The product catalog is temporarily unavailable." } },
      { status: code === "PUBLIC_TENANT_NOT_FOUND" ? 404 : 503 },
    );
  }
}
