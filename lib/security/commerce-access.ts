import "server-only";

import { cookies } from "next/headers";

import { getServerEnv, isDeployedAppEnv, requireEnv } from "@/lib/config/env";
import { findGuestSession, GUEST_SESSION_COOKIE } from "@/lib/db/guest-session-repository";
import { syncSupabaseUser } from "@/lib/db/user-repository";
import { getSupabaseIdentity } from "@/lib/integrations/supabase/server";
import { createGuestToken, hashGuestToken, isGuestToken } from "@/lib/security/guest-token";

export const CART_SESSION_COOKIE = "cs_cart_session";
export const ORDER_ACCESS_COOKIE = "cs_order_access";

export type CommerceActor = {
  userId?: string;
  guestSessionId?: string;
  cartTokenHash?: string;
  orderTokenHash?: string;
  email?: string;
};

function accessCookieOptions() {
  const env = getServerEnv();
  return {
    httpOnly: true,
    secure: isDeployedAppEnv(env.APP_ENV),
    sameSite: "lax" as const,
    path: "/",
    maxAge: env.GUEST_SESSION_DAYS * 24 * 60 * 60,
  };
}

export async function resolveCommerceActor(
  tenantId: string,
  options: { ensureCartSession?: boolean; ensureOrderAccess?: boolean } = {},
): Promise<CommerceActor> {
  const cookieStore = await cookies();
  const [guestSession, identity] = await Promise.all([
    findGuestSession(tenantId, cookieStore.get(GUEST_SESSION_COOKIE)?.value),
    getSupabaseIdentity(),
  ]);
  const user = identity ? await syncSupabaseUser(identity) : null;
  const secret = requireEnv("SESSION_HASH_SECRET");

  let cartToken = cookieStore.get(CART_SESSION_COOKIE)?.value;
  if (!user && options.ensureCartSession && !isGuestToken(cartToken)) {
    cartToken = createGuestToken();
    cookieStore.set(CART_SESSION_COOKIE, cartToken, accessCookieOptions());
  }

  let orderToken = cookieStore.get(ORDER_ACCESS_COOKIE)?.value;
  if (!user && options.ensureOrderAccess && !isGuestToken(orderToken)) {
    orderToken = createGuestToken();
    cookieStore.set(ORDER_ACCESS_COOKIE, orderToken, accessCookieOptions());
  }

  return {
    userId: user?.id,
    email: identity?.email,
    guestSessionId: guestSession?.id,
    cartTokenHash: isGuestToken(cartToken) ? await hashGuestToken(cartToken, secret) : undefined,
    orderTokenHash: isGuestToken(orderToken) ? await hashGuestToken(orderToken, secret) : undefined,
  };
}
