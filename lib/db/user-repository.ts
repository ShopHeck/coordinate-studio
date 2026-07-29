import "server-only";

import { withPrisma } from "@/lib/db/client";
import type { SupabaseIdentity } from "@/lib/integrations/supabase/server";

export class UserRepositoryError extends Error {
  constructor(public readonly code: "IDENTITY_EMAIL_CONFLICT") {
    super(code);
  }
}

export async function syncSupabaseUser(identity: SupabaseIdentity) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const emailOwner = await transaction.user.findUnique({ where: { email: identity.email } });
    if (emailOwner && emailOwner.id !== identity.id) {
      throw new UserRepositoryError("IDENTITY_EMAIL_CONFLICT");
    }
    return transaction.user.upsert({
      where: { id: identity.id },
      update: { email: identity.email, displayName: identity.displayName, deletedAt: null },
      create: { id: identity.id, email: identity.email, displayName: identity.displayName },
    });
  }));
}
