import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase session before Server Components and route handlers
 * read it. Authorization still happens in server-side security modules.
 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const embeddedShopify = pathname === "/shopify" || pathname.startsWith("/shopify/");
  const designProof = pathname.startsWith("/api/v1/storefront/design-proofs/");
  const requestHeaders = new Headers(request.headers);
  if (embeddedShopify) requestHeaders.set("x-coordinate-shopify-embedded", "1");

  const skipSupabaseAuth = embeddedShopify
    || designProof
    || pathname === "/api/health"
    || pathname.startsWith("/api/shopify/")
    || pathname.startsWith("/api/webhooks/");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (skipSupabaseAuth || !url || !key) {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    return secureResponse(response, embeddedShopify, designProof);
  }

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, responseHeaders) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(responseHeaders).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  // getClaims validates the access token and refreshes cookie state when needed.
  await supabase.auth.getClaims();
  return secureResponse(response, embeddedShopify, false);
}

function secureResponse(response: NextResponse, embeddedShopify: boolean, designProof: boolean) {
  response.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=(), browsing-topics=()");
  if (embeddedShopify) {
    response.headers.set(
      "content-security-policy",
      "frame-ancestors https://admin.shopify.com https://*.myshopify.com",
    );
    response.headers.set("cache-control", "private, no-store");
    response.headers.delete("x-frame-options");
  } else if (designProof) {
    // Proof SVGs are images: never scriptable, even when opened directly.
    response.headers.set(
      "content-security-policy",
      "default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'",
    );
    response.headers.set("x-frame-options", "DENY");
  } else {
    response.headers.set("content-security-policy", "frame-ancestors 'none'");
    response.headers.set("x-frame-options", "DENY");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
