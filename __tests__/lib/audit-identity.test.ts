/**
 * @requirement REQ-143 - AC14: staff without an email can process orders
 * @srs REQ-AUDIT-001
 */
import { describe, it, expect } from 'vitest';
import { auditIdentity } from '@/lib/audit-identity';

describe('[REQ-143][AC14] auditIdentity', () => {
  it('uses the email when there is one', () => {
    expect(
      auditIdentity({ email: 'a@b.c', name: 'Ann', phone: '1', userId: 'u1' })
    ).toBe('a@b.c');
  });
  it.each([
    ['undefined email', { name: 'Ann', userId: 'u1' }, 'Ann'],
    ['empty email', { email: '', name: 'Ann', userId: 'u1' }, 'Ann'],
    ['blank email', { email: '   ', name: ' Ann ', userId: 'u1' }, 'Ann'],
    ['no email or name', { phone: '+234', userId: 'u1' }, '+234'],
    ['only a user id', { userId: 'u1' }, 'user:u1'],
    [
      'null values',
      { email: null, name: null, phone: null, userId: 'u1' },
      'user:u1',
    ],
  ] as const)('falls back for %s', (_n, source, expected) => {
    expect(auditIdentity(source)).toBe(expected);
  });
  it('is never empty', () => {
    expect(auditIdentity({})).toBe('unknown');
    expect(auditIdentity({ email: ' ', userId: ' ' })).toBe('unknown');
  });
});
