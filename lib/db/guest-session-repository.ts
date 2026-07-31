import "server-only";

import { getServerEnv, isDeployedAppEnv, requireEnv } from "@/lib/config/env";
import { withPrisma, withPrismaRead } from "@/lib/db/client";
import { createGuestToken, hashGuestToken, isGuestToken } from "@/lib/security/guest-token";

export const GUEST_SESSION_COOKIE = "cs_guest_session";

function sessionExpiry() {
  const expiresAt = new Date();
  expiresAt.setUTCDate(expiresAt.getUTCDate() + getServerEnv().GUEST_SESSION_DAYS);
  return expiresAt;
}

export function guestSessionCookieOptions() {
  const env = getServerEnv();
  return {
    httpOnly: true,
    secure: isDeployedAppEnv(env.APP_ENV),
    sameSite: "lax" as const,
    path: "/",
    maxAge: env.GUEST_SESSION_DAYS * 24 * 60 * 60,
  };
}

export async function findGuestSession(tenantId: string, rawToken: string | undefined) {
  if (!isGuestToken(rawToken)) return null;
  const tokenHash = await hashGuestToken(rawToken, requireEnv("SESSION_HASH_SECRET"));
  return withPrismaRead((prisma) => prisma.guestSession.findFirst({
    where: { tenantId, tokenHash, expiresAt: { gt: new Date() } },
  }));
}

export async function getOrCreateGuestSession(tenantId: string, rawToken: string | undefined) {
  const existing = await findGuestSession(tenantId, rawToken);
  if (existing) {
    await withPrisma((prisma) => prisma.guestSession.update({
      where: { id: existing.id },
      data: { lastSeenAt: new Date() },
    }));
    return { session: existing, tokenToSet: null };
  }

  const tokenToSet = createGuestToken();
  const tokenHash = await hashGuestToken(tokenToSet, requireEnv("SESSION_HASH_SECRET"));
  const session = await withPrisma((prisma) => prisma.guestSession.create({
    data: { tenantId, tokenHash, expiresAt: sessionExpiry() },
  }));
  return { session, tokenToSet };
}
