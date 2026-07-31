export const tenantRoles = [
  "CUSTOMER",
  "BUSINESS_OWNER",
  "ADMINISTRATOR",
  "DESIGNER",
  "PRODUCTION_OPERATOR",
  "KIOSK_DEVICE",
] as const;

export type TenantRole = (typeof tenantRoles)[number];

const roleCapabilities: Record<TenantRole, ReadonlySet<string>> = {
  CUSTOMER: new Set(["design:own", "order:own"]),
  BUSINESS_OWNER: new Set([
    "dashboard:read",
    "tenant:manage",
    "catalog:manage",
    "production:read",
    "production:manage",
    "order:read",
    "order:manage",
    "export:generate",
    "privacy:manage",
    "operations:read",
  ]),
  ADMINISTRATOR: new Set([
    "dashboard:read",
    "tenant:manage",
    "catalog:manage",
    "production:read",
    "production:manage",
    "order:read",
    "order:manage",
    "export:generate",
    "privacy:manage",
    "operations:read",
  ]),
  DESIGNER: new Set(["dashboard:read", "catalog:read", "template:manage", "design:review", "order:read", "production:read"]),
  PRODUCTION_OPERATOR: new Set(["dashboard:read", "order:read", "production:read", "production:manage", "export:generate"]),
  KIOSK_DEVICE: new Set(["catalog:read", "design:create", "cart:own"]),
};

export function roleCan(role: TenantRole, capability: string) {
  return roleCapabilities[role].has(capability);
}
