/**
 * @requirement REQ-136 - Public API checks the session role's scopes (#1022)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const session = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock('next/headers', () => ({ cookies: vi.fn().mockResolvedValue({}) }));
vi.mock('iron-session', () => ({
  getIronSession: vi.fn(async () => session.current),
}));
vi.mock('@/services/api-key-service', () => ({
  ApiKeyService: { validateKey: vi.fn() },
}));

import {
  authenticateRequest,
  scopesForSessionRole,
  scopesForSessionRoles,
} from '@/lib/api-key-validator';

const req = { headers: new Headers() } as unknown as NextRequest;
const as = (role: string) => {
  session.current = { isLoggedIn: true, userId: 'u1', role, roles: [role] };
};

describe('[REQ-136][AC1] customer session on write scopes', () => {
  beforeEach(() => as('customer'));

  it.each([
    'settings:write',
    'menu:write',
    'inventory:write',
    'customers:write',
    'tabs:write',
  ] as const)('is refused on %s (403, not 401)', async (scope) => {
    const r = await authenticateRequest(req, [scope]);
    expect(r.authenticated).toBe(false);
    expect(r.source).toBe('session');
  });

  it('still reaches its own scopes (orders:read, payments:write)', async () => {
    expect(
      (await authenticateRequest(req, ['orders:read'])).authenticated
    ).toBe(true);
    expect(
      (await authenticateRequest(req, ['payments:write'])).authenticated
    ).toBe(true);
  });
});

describe('[REQ-136][AC2] staff sessions hold their role scopes', () => {
  it('super-admin may write settings; admin may not', async () => {
    as('super-admin');
    expect(
      (await authenticateRequest(req, ['settings:write'])).authenticated
    ).toBe(true);
    as('admin');
    expect(
      (await authenticateRequest(req, ['settings:write'])).authenticated
    ).toBe(false);
  });

  it('csr may write tabs but not menu', async () => {
    as('csr');
    expect((await authenticateRequest(req, ['tabs:write'])).authenticated).toBe(
      true
    );
    expect((await authenticateRequest(req, ['menu:write'])).authenticated).toBe(
      false
    );
  });

  it('a role with no scope table (kitchen) is refused on a scoped route; no scopes required still passes', async () => {
    as('kitchen');
    expect((await authenticateRequest(req, ['menu:read'])).authenticated).toBe(
      false
    );
    expect((await authenticateRequest(req)).authenticated).toBe(true);
    expect(scopesForSessionRole('kitchen')).toEqual([]);
    expect(scopesForSessionRole(undefined)).toEqual([]);
  });
});

describe('[REQ-136][AC2] manager sessions and multi-role sessions (#976 review)', () => {
  it('a manager reads inventory and analytics and writes tabs, but cannot write menu or settings', async () => {
    as('manager');
    for (const scope of [
      'inventory:read',
      'analytics:read',
      'tabs:write',
    ] as const) {
      expect((await authenticateRequest(req, [scope])).authenticated).toBe(
        true
      );
    }
    for (const scope of [
      'menu:write',
      'settings:write',
      'inventory:write',
    ] as const) {
      expect((await authenticateRequest(req, [scope])).authenticated).toBe(
        false
      );
    }
  });

  it('a session with several roles holds the union of their scopes', async () => {
    session.current = {
      isLoggedIn: true,
      userId: 'u1',
      role: 'manager',
      roles: ['csr', 'manager'],
    };
    expect(
      (await authenticateRequest(req, ['customers:write'])).authenticated
    ).toBe(true);
    expect(scopesForSessionRoles(['kitchen', 'csr'])).toEqual(
      scopesForSessionRole('csr')
    );
    // The union holds every scope of each role, without duplicates.
    const union = scopesForSessionRoles(['customer', 'manager']);
    expect(new Set(union).size).toBe(union.length);
    for (const s of [
      ...scopesForSessionRole('customer'),
      ...scopesForSessionRole('manager'),
    ]) {
      expect(union).toContain(s);
    }
  });
});
