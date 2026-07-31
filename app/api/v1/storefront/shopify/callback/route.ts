import { NextResponse } from "next/server";

import { applicationBaseUrl } from "@/lib/config/env";

export const dynamic = "force-dynamic";

/**
 * Old bookmarks can still land here after the standalone OAuth flow was
 * retired. Send them to the non-authoritative App Home shell; Shopify session
 * authentication remains mandatory before merchant data can load.
 */
export function GET(request: Request) {
  const response = NextResponse.redirect(new URL("/shopify", applicationBaseUrl(request.url)), 303);
  response.headers.set("cache-control", "private, no-store");
  response.headers.set("x-content-type-options", "nosniff");
  return response;
}
