import { cookies } from "next/headers";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { createGuestDesignProject, DesignProjectRepositoryError } from "@/lib/db/design-project-repository";
import {
  GUEST_SESSION_COOKIE,
  getOrCreateGuestSession,
  guestSessionCookieOptions,
} from "@/lib/db/guest-session-repository";
import { locationProjectSchema } from "@/lib/domain/design/project";
import { tenantActorRateLimitSubject } from "@/lib/domain/security/request-rate-limit";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";

const privateResponseHeaders = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};

export async function POST(request: Request) {
  const body = locationProjectSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json(
      {
        error: {
          code: "INVALID_DESIGN_PROJECT",
          message: "The location design contains invalid fields.",
          fields: body.error.flatten().fieldErrors,
        },
      },
      { status: 400, headers: privateResponseHeaders },
    );
  }

  try {
    const catalog = await getPublicCatalog();
    if (!catalog.persistent) {
      return Response.json(
        { error: { code: "DATABASE_NOT_CONFIGURED", message: "Connect PostgreSQL to save this design." } },
        { status: 503, headers: privateResponseHeaders },
      );
    }

    const cookieStore = await cookies();
    const { session, tokenToSet } = await getOrCreateGuestSession(
      catalog.tenant.id,
      cookieStore.get(GUEST_SESSION_COOKIE)?.value,
    );
    if (tokenToSet) cookieStore.set(GUEST_SESSION_COOKIE, tokenToSet, guestSessionCookieOptions());
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.designCreate,
      subject: tenantActorRateLimitSubject({
        tenantId: catalog.tenant.id,
        guestSessionId: session.id,
      }),
    });

    const project = await createGuestDesignProject({
      tenantId: catalog.tenant.id,
      guestSessionId: session.id,
      project: body.data,
    });
    return Response.json(
      { data: project },
      {
        status: 201,
        headers: { ...privateResponseHeaders, location: `/design/${project.id}` },
      },
    );
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, privateResponseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof DesignProjectRepositoryError && error.code === "PRODUCT_VARIANT_NOT_FOUND") {
      return Response.json(
        { error: { code: error.code, message: "That product option is not available." } },
        { status: 404, headers: privateResponseHeaders },
      );
    }
    console.error("design_project.create_failed", error);
    return Response.json(
      { error: { code: "PROJECT_CREATE_FAILED", message: "The design could not be saved." } },
      { status: 503, headers: privateResponseHeaders },
    );
  }
}
