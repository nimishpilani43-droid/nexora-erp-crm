import type { ModuleKey, PermissionAction, Role } from "./types";

type RolePermissions = Partial<Record<ModuleKey, PermissionAction[]>>;

const ALL: PermissionAction[] = ["read", "create", "update", "delete", "approve", "export"];
const RW: PermissionAction[] = ["read", "create", "update", "export"];
const RWA: PermissionAction[] = ["read", "create", "update", "approve", "export"];
const R: PermissionAction[] = ["read"];
const RE: PermissionAction[] = ["read", "export"];

export const ROLE_MATRIX: Record<Role, RolePermissions> = {
  ADMIN: {
    dashboard: ALL,
    contacts: ALL,
    pipeline: ALL,
    quotes: ALL,
    support: ALL,
    marketing: ALL,
    finance: ALL,
    inventory: ALL,
    procurement: ALL,
    operations: ALL,
    hr: ALL,
    audit: RE,
    users: ALL,
    integrations: ALL,
  },
  SALES: {
    dashboard: R,
    contacts: ALL,
    pipeline: ALL,
    quotes: RWA,
    support: R,
    marketing: RW,
    finance: R,
    inventory: R,
    operations: R,
  },
  FINANCE: {
    dashboard: R,
    contacts: R,
    pipeline: R,
    quotes: RWA,
    finance: ALL,
    inventory: RE,
    procurement: RWA,
    operations: R,
    hr: RE,
    audit: RE,
  },
  WAREHOUSE: {
    dashboard: R,
    inventory: ALL,
    procurement: RW,
    operations: RW,
    quotes: R,
  },
  SUPPORT: {
    dashboard: R,
    contacts: RW,
    support: ALL,
    operations: R,
    inventory: R,
  },
  HR: {
    dashboard: R,
    hr: ALL,
    audit: R,
  },
  READ_ONLY: {
    dashboard: R,
    contacts: RE,
    pipeline: RE,
    quotes: RE,
    support: RE,
    marketing: RE,
    finance: RE,
    inventory: RE,
    procurement: RE,
    operations: RE,
    hr: RE,
  },
};

export function hasPermission(role: Role, module: ModuleKey, action: PermissionAction): boolean {
  const perms = ROLE_MATRIX[role]?.[module];
  if (!perms) return false;
  return perms.includes(action);
}

export function canAccessModule(role: Role, module: ModuleKey): boolean {
  return hasPermission(role, module, "read");
}

export const MODULE_ENTITY_MAP: Record<string, ModuleKey> = {
  contacts: "contacts",
  companies: "contacts",
  leads: "contacts",
  opportunities: "pipeline",
  quotes: "quotes",
  tickets: "support",
  kbArticles: "support",
  campaigns: "marketing",
  segments: "marketing",
  templates: "marketing",
  automationRules: "marketing",
  accounts: "finance",
  journalEntries: "finance",
  invoices: "finance",
  payments: "finance",
  bankTransactions: "finance",
  warehouses: "inventory",
  products: "inventory",
  stockLevels: "inventory",
  stockMovements: "inventory",
  cycleCounts: "inventory",
  vendors: "procurement",
  requisitions: "procurement",
  rfqs: "procurement",
  purchaseOrders: "procurement",
  goodsReceipts: "procurement",
  salesOrders: "operations",
  workOrders: "operations",
  boms: "operations",
  tasks: "operations",
  timeLogs: "operations",
  employees: "hr",
  leaveRequests: "hr",
  shifts: "hr",
  expenseClaims: "hr",
  payrollRuns: "hr",
  notifications: "dashboard",
  webhooks: "integrations",
  webhookDeliveries: "integrations",
};

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  SALES: "Sales Manager",
  FINANCE: "Finance Controller",
  WAREHOUSE: "Warehouse Lead",
  SUPPORT: "Support Agent",
  HR: "HR Specialist",
  READ_ONLY: "Read-Only Auditor",
};
