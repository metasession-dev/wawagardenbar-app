/**
 * @requirement REQ-SETTINGS-008 (REQ-131 AC5) — admin lookups read `roles`, or the legacy `role` (#976 review)
 */
import { describe, expect, it } from 'vitest';
import { getRoles, holdsAnyRoleFilter } from '@/lib/roles';

/** A tiny evaluator for the filter shape the helper builds. */
function matches(
  filter: Record<string, any>,
  doc: { role?: string; roles?: string[] }
): boolean {
  return Object.entries(filter).every(([key, cond]) => {
    if (key === '$or')
      return (cond as Record<string, any>[]).some((f) => matches(f, doc));
    const value = (doc as Record<string, any>)[key];
    if (cond.$in)
      return Array.isArray(value)
        ? value.some((v) => cond.$in.includes(v))
        : cond.$in.includes(value);
    if ('$exists' in cond) return (value !== undefined) === cond.$exists;
    if ('$size' in cond)
      return Array.isArray(value) && value.length === cond.$size;
    return false;
  });
}

const ADMINS = ['admin', 'super-admin'] as const;

describe('[AC5] holdsAnyRoleFilter', () => {
  it.each([
    [{ roles: ['admin'] }, true],
    [{ roles: ['csr', 'super-admin'] }, true],
    [{ role: 'admin' }, true], // legacy account, never migrated
    [{ role: 'admin', roles: [] }, true],
    [{ role: 'admin', roles: ['csr'] }, false], // `roles` wins, as in getRoles
    [{ roles: ['csr'] }, false],
    [{ role: 'customer' }, false],
  ])('%j → %s, the same answer getRoles gives', (doc, expected) => {
    expect(matches(holdsAnyRoleFilter(ADMINS), doc)).toBe(expected);
    expect(
      getRoles(doc as never).some((r) => ADMINS.includes(r as never))
    ).toBe(expected);
  });
});
