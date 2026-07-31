import "server-only";

import { getActiveStaffMembership } from "@/lib/db/staff-repository";
import { syncSupabaseUser } from "@/lib/db/user-repository";
import { getSupabaseIdentity, isSupabaseConfigured } from "@/lib/integrations/supabase/server";
import { roleCan, type TenantRole } from "@/lib/security/tenant-access";

export type StaffCapability =
  | "dashboard:read"
  | "order:read"
  | "order:manage"
  | "catalog:manage"
  | "production:read"
  | "production:manage"
  | "export:generate"
  | "privacy:manage"
  | "operations:read";

export type StaffActor = {
  tenantId: string;
  tenantName: string;
  userId: string;
  email: string | null;
  displayName: string | null;
  role: TenantRole;
};

export class StaffAccessError extends Error {
  constructor(public readonly code:
    | "STAFF_AUTH_NOT_CONFIGURED"
    | "STAFF_AUTH_REQUIRED"
    | "STAFF_MEMBERSHIP_REQUIRED"
    | "STAFF_CAPABILITY_REQUIRED") {
    super(code);
  }
}

export async function resolveStaffActor(tenantId: string, capability: StaffCapability): Promise<StaffActor> {
  if (!isSupabaseConfigured()) throw new StaffAccessError("STAFF_AUTH_NOT_CONFIGURED");
  const identity = await getSupabaseIdentity();
  if (!identity) throw new StaffAccessError("STAFF_AUTH_REQUIRED");
  const user = await syncSupabaseUser(identity);
  const membership = await getActiveStaffMembership(tenantId, user.id);
  if (!membership || membership.role === "CUSTOMER" || membership.role === "KIOSK_DEVICE") {
    throw new StaffAccessError("STAFF_MEMBERSHIP_REQUIRED");
  }
  if (!roleCan(membership.role, capability)) {
    throw new StaffAccessError("STAFF_CAPABILITY_REQUIRED");
  }
  return {
    tenantId: membership.tenantId,
    tenantName: membership.tenantName,
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    role: membership.role,
  };
}

export function staffAccessHttpStatus(error: StaffAccessError) {
  if (error.code === "STAFF_AUTH_NOT_CONFIGURED") return 503;
  if (error.code === "STAFF_AUTH_REQUIRED") return 401;
  return 403;
}
