import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { getStorefrontSync } from "@/lib/db/storefront-repository";
import { resolveStaffActor, StaffAccessError, staffAccessHttpStatus } from "@/lib/security/staff-access";

export const dynamic = "force-dynamic";
const paramsSchema = z.object({ syncRunId: z.string().uuid() }).strict();
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(_request: Request, context: { params: Promise<{ syncRunId: string }> }) {
  try {
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "catalog:manage");
    const { syncRunId } = paramsSchema.parse(await context.params);
    const result = await getStorefrontSync(actor.tenantId, syncRunId);
    if (!result) return Response.json({ error: { code: "STOREFRONT_SYNC_NOT_FOUND" } }, { status: 404, headers });
    return Response.json({ data: result }, { headers });
  } catch (error) {
    if (error instanceof StaffAccessError) return Response.json({ error: { code: error.code } }, { status: staffAccessHttpStatus(error), headers });
    if (error instanceof z.ZodError) return Response.json({ error: { code: "INVALID_STOREFRONT_SYNC" } }, { status: 400, headers });
    return Response.json({ error: { code: "STOREFRONT_SYNC_READ_FAILED" } }, { status: 503, headers });
  }
}
