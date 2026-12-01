import { ApiKeyScope, ApiKeyRole } from '@/interfaces/api-key.interface';

export const API_KEY_SCOPE_LABELS: Record<ApiKeyScope, string> = {
  'menu:read': 'Menu — Read',
  'menu:write': 'Menu — Write',
  'orders:read': 'Orders — Read',
  'orders:write': 'Orders — Write',
  'inventory:read': 'Inventory — Read',
  'inventory:write': 'Inventory — Write',
  'customers:read': 'Customers — Read',
  'customers:write': 'Customers — Write',
  'payments:read': 'Payments — Read',
  'payments:write': 'Payments — Write',
  'tabs:read': 'Tabs — Read',
  'tabs:write': 'Tabs — Write',
  'rewards:read': 'Rewards — Read',
  'settings:read': 'Settings — Read',
  'settings:write': 'Settings — Write',
  'analytics:read': 'Analytics — Read',
  'audit:read': 'Audit Logs — Read',
};

export const API_KEY_ROLE_SCOPES: Record<ApiKeyRole, ApiKeyScope[]> = {
  customer: [
    'menu:read',
    'orders:read',
    'orders:write',
    'payments:read',
    'payments:write',
    'rewards:read',
  ],
  csr: [
    'menu:read',
    'orders:read',
    'orders:write',
    'customers:read',
    'customers:write',
    'payments:read',
    'payments:write',
    'rewards:read',
    'tabs:read',
    'tabs:write',
  ],
  admin: [
    'menu:read',
    'menu:write',
    'orders:read',
    'orders:write',
    'customers:read',
    'customers:write',
    'payments:read',
    'payments:write',
    'rewards:read',
    'tabs:read',
    'tabs:write',
    'inventory:read',
    'analytics:read',
    'audit:read',
  ],
  'super-admin': [
    'menu:read',
    'menu:write',
    'orders:read',
    'orders:write',
    'inventory:read',
    'inventory:write',
    'customers:read',
    'customers:write',
    'payments:read',
    'payments:write',
    'tabs:read',
    'tabs:write',
    'rewards:read',
    'settings:read',
    'settings:write',
    'analytics:read',
    'audit:read',
  ],
};

export const API_KEY_ROLE_LABELS: Record<ApiKeyRole, string> = {
  customer: 'Customer',
  csr: 'Customer Service',
  admin: 'Admin',
  'super-admin': 'Super Admin',
};

export const API_KEY_ROLE_DESCRIPTIONS: Record<ApiKeyRole, string> = {
  customer: 'Menu browsing, ordering, payments, and rewards',
  csr: 'Orders, customers, payments, rewards, and tab management',
  admin:
    'CSR scopes plus menu writes, inventory reads, analytics, and audit logs',
  'super-admin': 'Full access to all API scopes',
};

/**
 * #976 review (REQ-136) — scopes a signed-in staff SESSION holds for roles
 * that API keys do not have. A manager ranks between csr and admin: the csr
 * scopes plus the read-only inventory and analytics scopes, no writes beyond
 * the csr's. Kitchen holds none (no public-API use).
 */
export const SESSION_ONLY_ROLE_SCOPES: Record<string, ApiKeyScope[]> = {
  manager: [...API_KEY_ROLE_SCOPES.csr, 'inventory:read', 'analytics:read'],
};
