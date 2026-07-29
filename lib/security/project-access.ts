import "server-only";

import { cookies } from "next/headers";

import type { ProjectActor } from "@/lib/db/design-project-repository";
import { findGuestSession, GUEST_SESSION_COOKIE } from "@/lib/db/guest-session-repository";
import { syncSupabaseUser } from "@/lib/db/user-repository";
import { getSupabaseIdentity } from "@/lib/integrations/supabase/server";

export type ResolvedProjectActor = {
  actor: ProjectActor;
  identity: Awaited<ReturnType<typeof getSupabaseIdentity>>;
  guestSessionId: string | null;
};

export async function resolveProjectActor(tenantId: string): Promise<ResolvedProjectActor> {
  const cookieStore = await cookies();
  const rawGuestToken = cookieStore.get(GUEST_SESSION_COOKIE)?.value;
  const [guestSession, identity] = await Promise.all([
    findGuestSession(tenantId, rawGuestToken),
    getSupabaseIdentity(),
  ]);
  const user = identity ? await syncSupabaseUser(identity) : null;
  return {
    actor: {
      ownerUserId: user?.id,
      guestSessionId: guestSession?.id,
    },
    identity,
    guestSessionId: guestSession?.id ?? null,
  };
}
