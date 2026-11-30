/**
 * @requirement REQ-PRIVACY-004, REQ-PRIVACY-005 (REQ-131 AC1) — customer data scope
 */
import { describe, expect, it } from 'vitest';
import {
  DELETION_TREATMENT,
  customerFilters,
  customerIdentity,
} from '@/lib/customer-data-scope';

const oid = (v: string) => ({ oid: v });

describe('[AC1] customerIdentity', () => {
  it('uses the phone only when it is verified', () => {
    expect(
      customerIdentity({
        _id: 'u1',
        phone: '+2348011111111',
        phoneVerified: true,
      }).verifiedPhone
    ).toBe('+2348011111111');
    expect(
      customerIdentity({
        _id: 'u1',
        phone: '+2348011111111',
        whatsappVerifiedAt: new Date(),
      }).verifiedPhone
    ).toBe('+2348011111111');
    expect(
      customerIdentity({
        _id: 'u1',
        phone: '+2348011111111',
        phoneVerified: false,
      }).verifiedPhone
    ).toBeNull();
  });

  it('never invents a phone', () => {
    expect(
      customerIdentity({ _id: 'u1', phoneVerified: true }).verifiedPhone
    ).toBeNull();
    expect(
      customerIdentity({ _id: 'u1', phone: '  ', phoneVerified: true })
        .verifiedPhone
    ).toBeNull();
  });
});

describe('[AC1] customerFilters', () => {
  const verified = { userId: 'u1', verifiedPhone: '+2348011111111' };
  const unverified = { userId: 'u1', verifiedPhone: null };

  it('matches phone-only rows by the verified phone as well as the id', () => {
    const f = customerFilters(verified, oid);
    expect(f.incomingMessages).toEqual({
      $or: [{ userId: 'u1' }, { from: '+2348011111111' }],
    });
    expect(f.supportTickets).toEqual({
      $or: [{ userId: 'u1' }, { customerPhone: '+2348011111111' }],
    });
    expect(f.bookings).toEqual({
      $or: [{ userId: 'u1' }, { phone: '+2348011111111' }],
    });
    expect(f.orders).toEqual({
      $or: [{ userId: oid('u1') }, { guestPhone: '+2348011111111' }],
    });
  });

  it('falls back to the id alone without a verified phone', () => {
    const f = customerFilters(unverified, oid);
    expect(f.incomingMessages).toEqual({ userId: 'u1' });
    expect(f.supportTickets).toEqual({ userId: 'u1' });
    expect(f.bookings).toEqual({ userId: 'u1' });
    expect(f.orders).toEqual({ userId: oid('u1') });
  });

  it('never builds a filter from anyone else', () => {
    const f = customerFilters(verified, oid);
    expect(JSON.stringify(f)).not.toContain('u2');
    expect(f.notificationLogs).toEqual({ userId: 'u1' });
    expect(f.rewards).toEqual({ userId: oid('u1') });
  });
});

describe('[AC1] deletion treatment (ADR-016)', () => {
  it('deletes content and anonymises the records that carry money', () => {
    expect(DELETION_TREATMENT.incomingMessages).toBe('delete');
    expect(DELETION_TREATMENT.notificationLogs).toBe('delete');
    expect(DELETION_TREATMENT.supportTickets).toBe('delete');
    expect(DELETION_TREATMENT.bookings).toBe('delete');
    expect(DELETION_TREATMENT.orders).toBe('anonymise');
    expect(DELETION_TREATMENT.payments).toBe('anonymise');
    expect(DELETION_TREATMENT.tabs).toBe('anonymise');
    expect(DELETION_TREATMENT.refunds).toBe('anonymise');
  });
});
