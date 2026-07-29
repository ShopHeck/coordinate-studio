import { PrivacyRequestStatus } from "@prisma/client";
import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { listPrivacyRequests } from "@/lib/db/privacy-repository";
import { privacyRequestStatusFilterSchema } from "@/lib/domain/privacy/request";
import {
  resolveStaffActor,
  StaffAccessError,
  staffAccessHttpStatus,
} from "@/lib/security/staff-access";

export const dynamic = "force-dynamic";

const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};

export async function GET(request: Request) {
  try {
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "privacy:manage");
    const value = new URL(request.url).searchParams.get("status");
    const status = value
      ? privacyRequestStatusFilterSchema.parse(value) as PrivacyRequestStatus
      : undefined;
    const requests = await listPrivacyRequests(actor.tenantId, status);
    return Response.json({ data: requests }, { headers });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_PRIVACY_REQUEST_FILTER" } },
        { status: 400, headers },
      );
    }
    if (error instanceof StaffAccessError) {
      return Response.json(
        { error: { code: error.code } },
        { status: staffAccessHttpStatus(error), headers },
      );
    }
    console.error("privacy_request_list.failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: { code: "PRIVACY_REQUEST_LIST_FAILED" } },
      { status: 503, headers },
    );
  }
}
