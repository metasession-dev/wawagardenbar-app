/**
 * @requirement REQ-PRIVACY-004 (REQ-131 AC1) — export covers bookings, refunds and phone-matched messages
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/mongodb', () => ({
  default: vi.fn(),
  connectDB: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/lib/session', async () => ({
  ...(await import('@/lib/roles')),
  sessionOptions: {},
  SessionData: {},
}));
const mockSession: { isLoggedIn?: boolean; userId?: string } = {};
vi.mock('iron-session', () => ({
  getIronSession: vi
    .fn()
    .mockImplementation(() => Promise.resolve(mockSession)),
}));
vi.mock('next/headers', () => ({ cookies: vi.fn().mockResolvedValue({}) }));

const filters: Record<string, unknown> = {};
function chain(value: unknown) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(value),
  };
}
function model(label: string, value: unknown) {
  return {
    findById: vi.fn().mockImplementation(() => chain(value)),
    find: vi.fn().mockImplementation((filter: unknown) => {
      filters[label] = filter;
      return chain(value);
    }),
  };
}

const profile = { _id: 'user-1', phone: '+2348011112222', phoneVerified: true };
vi.mock('@/models', () => ({ UserModel: model('User', profile) }));
vi.mock('@/models/order-model', () => ({
  default: model('Order', [{ _id: 'order-1' }, { _id: 'order-2' }]),
}));
vi.mock('@/models/points-transaction-model', () => ({
  default: model('Points', []),
}));
vi.mock('@/models/tab-model', () => ({ default: model('Tab', []) }));
vi.mock('@/models/reward-model', () => ({ default: model('Reward', []) }));
vi.mock('@/models/support-ticket-model', () => ({
  default: model('Ticket', []),
}));
vi.mock('@/models/notification-log-model', () => ({
  default: model('Log', []),
}));
vi.mock('@/models/incoming-message-model', () => ({
  default: model('Message', [{ body: 'hi' }]),
}));
vi.mock('@/models/instagram-post-credit-model', () => ({
  default: model('Credit', []),
}));
vi.mock('@/models/booking-model', () => ({
  default: model('Booking', [{ bookingNumber: 'BK-0001' }]),
}));
vi.mock('@/models/refund-model', () => ({
  default: model('Refund', [{ amountKobo: 500000 }]),
}));

beforeEach(async () => {
  Object.keys(filters).forEach((k) => delete filters[k]);
  mockSession.isLoggedIn = true;
  mockSession.userId = 'user-1';
  const { __resetRateLimitForTests } = await import('@/lib/rate-limit');
  __resetRateLimitForTests();
});

describe('[AC1] export covers the WhatsApp programme data', () => {
  it('includes bookings and refunds in the file', async () => {
    const { GET } = await import('@/app/api/user/export/route');
    const body = await (await GET()).json();
    expect(body.bookings).toEqual([{ bookingNumber: 'BK-0001' }]);
    expect(body.refunds).toEqual([{ amountKobo: 500000 }]);
    expect(body.incomingMessages).toEqual([{ body: 'hi' }]);
  });

  it('matches messages, tickets and bookings by the verified phone as well as the id', async () => {
    const { GET } = await import('@/app/api/user/export/route');
    await GET();
    // #976 review: the phone is matched in every stored form (+234…, Meta's
    // 234…, staff's 0…), not only as typed on the account.
    const anyForm = {
      $in: expect.arrayContaining([
        '+2348011112222',
        '2348011112222',
        '08011112222',
      ]),
    };
    expect(filters.Message).toEqual({
      $or: [{ userId: 'user-1' }, { from: anyForm }],
    });
    expect(filters.Ticket).toEqual({
      $or: [{ userId: 'user-1' }, { customerPhone: anyForm }],
    });
    expect(filters.Booking).toEqual({
      $or: [{ userId: 'user-1' }, { phone: anyForm }],
    });
  });

  it('selects refunds by the customer’s order ids or by who requested them, nothing else', async () => {
    const { GET } = await import('@/app/api/user/export/route');
    await GET();
    expect(filters.Refund).toEqual({
      $or: [
        { orderId: { $in: ['order-1', 'order-2'] } },
        { requestedBy: 'user-1' },
      ],
    });
  });

  it('is refused without a session', async () => {
    mockSession.isLoggedIn = false;
    mockSession.userId = undefined;
    const { GET } = await import('@/app/api/user/export/route');
    expect((await GET()).status).toBe(401);
  });
});
