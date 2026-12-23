/**
 * @requirement REQ-143 - AC14: staff without an email can process orders
 * @srs REQ-AUDIT-001
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
vi.mock('../../lib/mongodb', () => ({ connectDB: vi.fn() }));
const create = vi.hoisted(() => vi.fn());
vi.mock('../../models/audit-log-model', () => ({ default: { create } }));

import { AuditLogService } from '@/services/audit-log-service';

const USER = 'b'.repeat(24);
const base = {
  userId: USER,
  userRole: 'kitchen',
  action: 'order.update' as const,
  resource: 'order',
};

beforeEach(() => {
  vi.clearAllMocks();
  create.mockImplementation(async (doc) => ({ toObject: () => doc }));
});

describe('[REQ-143][AC14] createLog with no email', () => {
  it.each([
    ['an empty string', ''],
    ['whitespace', '   '],
    ['undefined', undefined],
  ])('stores a non-empty identity for %s', async (_n, email) => {
    await AuditLogService.createLog({ ...base, userEmail: email as string });
    expect(create.mock.calls[0][0].userEmail).toBe(`user:${USER}`);
  });
  it('keeps a real email unchanged', async () => {
    await AuditLogService.createLog({ ...base, userEmail: 'k@x.io' });
    expect(create.mock.calls[0][0].userEmail).toBe('k@x.io');
  });
});
