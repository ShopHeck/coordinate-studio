import "server-only";

import { MembershipStatus, type MembershipRole } from "@prisma/client";

import { withPrismaRead } from "@/lib/db/client";

export type ActiveStaffMembership = {
  tenantId: string;
  tenantName: string;
  userId: string;
  role: MembershipRole;
};

export async function getActiveStaffMembership(tenantId: string, userId: string) {
  return withPrismaRead(async (prisma): Promise<ActiveStaffMembership | null> => {
    const membership = await prisma.tenantMembership.findFirst({
      where: {
        tenantId,
        userId,
        status: MembershipStatus.ACTIVE,
        tenant: { deletedAt: null, status: { in: ["TRIAL", "ACTIVE"] } },
        user: { deletedAt: null },
      },
      select: {
        tenantId: true,
        userId: true,
        role: true,
        tenant: { select: { name: true } },
      },
    });
    return membership ? {
      tenantId: membership.tenantId,
      tenantName: membership.tenant.name,
      userId: membership.userId,
      role: membership.role,
    } : null;
  });
}

