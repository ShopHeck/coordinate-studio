import "server-only";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import {
  resolveStaffActor,
  StaffAccessError,
  type StaffActor,
  type StaffCapability,
} from "@/lib/security/staff-access";

export type StaffPageAccess =
  | { granted: true; actor: StaffActor }
  | { granted: false; code: StaffAccessError["code"] };

export async function resolveStaffPage(capability: StaffCapability): Promise<StaffPageAccess> {
  const catalog = await getPublicCatalog();
  if (!catalog.persistent) return { granted: false, code: "STAFF_AUTH_NOT_CONFIGURED" };
  try {
    return { granted: true, actor: await resolveStaffActor(catalog.tenant.id, capability) };
  } catch (error) {
    if (error instanceof StaffAccessError) return { granted: false, code: error.code };
    throw error;
  }
}

