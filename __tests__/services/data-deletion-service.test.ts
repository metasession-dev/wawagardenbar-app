/**
 * @requirement REQ-PRIVACY-005 (REQ-131 AC1) — deletion removes content and anonymises money records
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => [] as string[]);
const make = vi.hoisted(() => (name: string) => ({
  deleteMany: vi.fn(async (f: unknown) => {
    calls.push(`${name}.deleteMany:${JSON.stringify(f)}`);
    return { deletedCount: 2 };
  }),
  updateMany: vi.fn(async (f: unknown, u: unknown) => {
    calls.push(`${name}.updateMany:${JSON.stringify(f)}|${JSON.stringify(u)}`);
    return { modifiedCount: 3 };
  }),
  find: vi.fn((f: unknown) => {
    calls.push(`${name}.find:${JSON.stringify(f)}`);
    return {
      select: () => ({
        lean: async () => [{ _id: '65f0c0ffee65f0c0ffee00aa' }],
      }),
    };
  }),
}));

const user = vi.hoisted(() => ({
  findById: vi.fn(),
  findByIdAndDelete: vi.fn(async (id: string) => {
    calls.push(`user.delete:${id}`);
  }),
}));

const wa = vi.hoisted(() => ({
  sendMessage: vi.fn(async () => ({ success: true, message: 'sent' })),
}));

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
vi.mock('@/lib/whatsapp', () => ({ WhatsAppService: wa }));
vi.mock('@/models', () => ({ UserModel: user }));
vi.mock('@/models/order-model', () => ({ default: make('order') }));
vi.mock('@/models/payment-model', () => ({ default: make('payment') }));
vi.mock('@/models/tab-model', () => ({ default: make('tab') }));
vi.mock('@/models/refund-model', () => ({ default: make('refund') }));
vi.mock('@/models/booking-model', () => ({ default: make('booking') }));
vi.mock('@/models/support-ticket-model', () => ({ default: make('ticket') }));
vi.mock('@/models/notification-log-model', () => ({ default: make('log') }));
vi.mock('@/models/incoming-message-model', () => ({
  default: make('message'),
}));
vi.mock('@/models/reward-model', () => ({ default: make('reward') }));
vi.mock('@/models/points-transaction-model', () => ({
  default: make('points'),
}));
vi.mock('@/models/instagram-post-credit-model', () => ({
  default: make('credit'),
}));
vi.mock('@/models/staff-notification-model', () => ({
  default: make('alert'),
}));

import {
  DELETION_CONFIRMATION_TEXT,
  DataDeletionService,
} from '@/services/data-deletion-service';

const USER_ID = '65f0c0ffee65f0c0ffee0001';
const lean = <T>(v: T) => ({ select: () => ({ lean: async () => v }) });

beforeEach(() => {
  calls.length = 0;
  user.findById.mockReset();
});

describe('[AC1] DataDeletionService.eraseCustomer', () => {
  it('returns null and changes nothing when the user is already gone', async () => {
    user.findById.mockReturnValue(lean(null));
    expect(await DataDeletionService.eraseCustomer(USER_ID)).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('refuses an id that is not an ObjectId', async () => {
    expect(await DataDeletionService.eraseCustomer('not-an-id')).toBeNull();
    expect(user.findById).not.toHaveBeenCalled();
  });

  it('deletes content, anonymises money records and deletes the user last', async () => {
    user.findById.mockReturnValue(
      lean({ _id: USER_ID, phone: '+2348011111111', phoneVerified: true })
    );
    const result = await DataDeletionService.eraseCustomer(USER_ID);

    expect(result).not.toBeNull();
    expect(result!.counts).toMatchObject({
      incomingMessages: 2,
      notificationLogs: 2,
      supportTickets: 2,
      bookings: 2,
      orders: 3,
      payments: 3,
      tabs: 3,
      refunds: 3,
    });

    const deleted = calls.filter((c) => c.includes('.deleteMany'));
    expect(deleted.map((c) => c.split('.')[0]).sort()).toEqual(
      [
        'booking',
        'credit',
        'log',
        'message',
        'points',
        'reward',
        'ticket',
      ].sort()
    );
    // Money records are never deleted.
    for (const name of ['order', 'payment', 'tab', 'refund']) {
      expect(calls.some((c) => c.startsWith(`${name}.deleteMany`))).toBe(false);
      expect(calls.some((c) => c.startsWith(`${name}.updateMany`))).toBe(true);
    }
    // The user goes last.
    expect(calls[calls.length - 1]).toBe(`user.delete:${USER_ID}`);
  });

  it('clears the guest contact details and user reference on orders', async () => {
    user.findById.mockReturnValue(
      lean({ _id: USER_ID, phone: '+2348011111111', phoneVerified: true })
    );
    await DataDeletionService.eraseCustomer(USER_ID);
    const orderUpdate = calls.find((c) => c.startsWith('order.updateMany'))!;
    for (const field of [
      'userId',
      'guestName',
      'guestPhone',
      'guestEmail',
      // #976 review: free text typed by the customer or staff goes too.
      'specialInstructions',
      'review',
      'items.$[].specialInstructions',
    ]) {
      expect(orderUpdate).toContain(`"${field}":""`);
    }
    // A guest order from the verified phone is matched in every stored form.
    const orderFind = calls.find((c) => c.startsWith('order.find'))!;
    expect(orderFind).toContain('+2348011111111');
    expect(orderFind).toContain('"08011111111"');
    // The table label (often a name) is blanked.
    expect(
      calls.some(
        (c) =>
          c.startsWith('order.updateMany') &&
          c.includes('"dineInDetails.tableNumber":"[removed]"')
      )
    ).toBe(true);
  });

  it('removes bank account details from payments and the reason from refunds', async () => {
    user.findById.mockReturnValue(
      lean({ _id: USER_ID, phone: '+2348011111111', phoneVerified: true })
    );
    await DataDeletionService.eraseCustomer(USER_ID);
    const pay = calls.find((c) => c.startsWith('payment.updateMany'))!;
    expect(pay).toContain('"monnifyResponse.accountDetails.accountName":""');
    expect(pay).toContain('"monnifyResponse.accountDetails.accountNumber":""');
    expect(
      calls.some(
        (c) =>
          c.startsWith('refund.updateMany') &&
          c.includes('"reason":"[removed]"') &&
          c.includes('orderId')
      )
    ).toBe(true);
  });

  it('matches a message stored by Meta as 234… (no plus)', async () => {
    user.findById.mockReturnValue(
      lean({ _id: USER_ID, phone: '+2348011111111', phoneVerified: true })
    );
    await DataDeletionService.eraseCustomer(USER_ID);
    const del = calls.find((c) => c.startsWith('message.deleteMany'))!;
    expect(del).toContain('"2348011111111"');
    const tickets = calls.find((c) => c.startsWith('ticket.deleteMany'))!;
    expect(tickets).toContain('"2348011111111"');
  });

  it('unlinks refunds from tickets before the tickets are deleted, so a retry still unlinks them', async () => {
    user.findById.mockReturnValue(
      lean({ _id: USER_ID, phone: '+2348011111111', phoneVerified: true })
    );
    await DataDeletionService.eraseCustomer(USER_ID);
    const unlink = calls.findIndex(
      (c) => c.startsWith('refund.updateMany') && c.includes('supportTicketId')
    );
    const ticketDelete = calls.findIndex((c) =>
      c.startsWith('ticket.deleteMany')
    );
    const orderAnon = calls.findIndex((c) => c.startsWith('order.updateMany'));
    expect(unlink).toBeGreaterThanOrEqual(0);
    expect(unlink).toBeLessThan(ticketDelete);
    expect(unlink).toBeLessThan(orderAnon);
  });

  it('matches messages by the verified phone, and by id alone when unverified', async () => {
    user.findById.mockReturnValue(
      lean({ _id: USER_ID, phone: '+2348011111111', phoneVerified: false })
    );
    await DataDeletionService.eraseCustomer(USER_ID);
    const del = calls.find((c) => c.startsWith('message.deleteMany'))!;
    expect(del).not.toContain('+2348011111111');
    expect(del).toContain(USER_ID);
  });

  it('keeps the user when a step fails, so the request can be retried', async () => {
    user.findById.mockReturnValue(lean({ _id: USER_ID, phoneVerified: false }));
    const failing = (await import('@/models/booking-model'))
      .default as unknown as {
      deleteMany: ReturnType<typeof vi.fn>;
    };
    failing.deleteMany.mockRejectedValueOnce(new Error('db down'));
    await expect(DataDeletionService.eraseCustomer(USER_ID)).rejects.toThrow(
      'db down'
    );
    expect(calls.some((c) => c.startsWith('user.delete'))).toBe(false);
  });
});

describe('[AC1] WhatsApp deletion confirmation (#976 review)', () => {
  beforeEach(() => wa.sendMessage.mockClear());

  it('is sent to the verified phone through the approved support_reply template', async () => {
    const sent = await DataDeletionService.sendWhatsAppConfirmation(
      { phone: '+2348011111111', phoneVerified: true, firstName: 'Ada' },
      'DEL-1'
    );
    expect(sent).toBe(true);
    expect(wa.sendMessage).toHaveBeenCalledWith(
      '+2348011111111',
      'support_reply',
      {
        headerParams: ['DEL-1'],
        bodyParams: [
          'Ada',
          'Data deletion request',
          DELETION_CONFIRMATION_TEXT,
        ],
      }
    );
  });

  it('is not sent to an unverified phone', async () => {
    const sent = await DataDeletionService.sendWhatsAppConfirmation(
      { phone: '+2348011111111', phoneVerified: false },
      'DEL-1'
    );
    expect(sent).toBe(false);
    expect(wa.sendMessage).not.toHaveBeenCalled();
  });

  it('never throws when WhatsApp fails', async () => {
    wa.sendMessage.mockRejectedValueOnce(new Error('meta down'));
    await expect(
      DataDeletionService.sendWhatsAppConfirmation(
        { phone: '+2348011111111', whatsappVerifiedAt: new Date() },
        ''
      )
    ).resolves.toBe(false);
  });
});
