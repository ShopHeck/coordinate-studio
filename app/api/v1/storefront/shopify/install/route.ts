import { NextResponse } from "next/server";

import { applicationBaseUrl } from "@/lib/config/env";

export const dynamic = "force-dynamic";

/**
 * Managed installation no longer uses this legacy entry point. Redirect old
 * links to App Home without accepting a shop domain or creating app authority.
 */
export function GET(request: Request) {
  const response = NextResponse.redirect(new URL("/shopify", applicationBaseUrl(request.url)), 303);
  response.headers.set("cache-control", "private, no-store");
  response.headers.set("x-content-type-options", "nosniff");
  return response;
}
