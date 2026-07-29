import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase session before Server Components and route handlers
 * read it. Authorization still happens in server-side security modules.
 */
export async function proxy(request: NextRequest) {
  const embeddedShopify = request.nextUrl.pathname === "/shopify" || request.nextUrl.pathname.startsWith("/shopify/");
  const requestHeaders = new Headers(request.headers);
  if (embeddedShopify) requestHeaders.set("x-coordinate-shopify-embedded", "1");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    return secureEmbeddedResponse(response, embeddedShopify);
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
  return secureEmbeddedResponse(response, embeddedShopify);
}

function secureEmbeddedResponse(response: NextResponse, embeddedShopify: boolean) {
  if (!embeddedShopify) return response;
  response.headers.set(
    "content-security-policy",
    "frame-ancestors https://admin.shopify.com https://*.myshopify.com",
  );
  response.headers.set("cache-control", "private, no-store");
  response.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  response.headers.set("x-content-type-options", "nosniff");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
