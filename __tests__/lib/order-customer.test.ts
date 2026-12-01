/**
 * @requirement REQ-138 - Order detail shows the customer, never the staff member (#677)
 */
import { describe, it, expect } from 'vitest';
import { resolveOrderCustomer } from '@/lib/order-customer';

const staff = {
  _id: 'staff1',
  name: 'Austin sales',
  email: 'staff@example.com',
  phone: '0800000000',
  role: 'admin',
};

describe('[REQ-138][AC1] resolveOrderCustomer', () => {
  it('does not show the staff member who rang up a dine-in order; shows the table label', () => {
    const c = resolveOrderCustomer({
      userId: staff,
      createdBy: 'staff1',
      createdByRole: 'admin',
      dineInDetails: { tableNumber: 'sarah sales' },
    });
    expect(c).toEqual({
      name: 'sarah sales',
      email: undefined,
      phone: undefined,
    });
  });

  it('falls back to Guest with no name, table or customer', () => {
    expect(resolveOrderCustomer({ userId: staff }).name).toBe('Guest');
  });

  it('treats a staff role as staff even when createdBy is missing', () => {
    const c = resolveOrderCustomer({ userId: { ...staff, role: 'csr' } });
    expect(c.email).toBeUndefined();
  });

  it('keeps the guest details when the staff entered them', () => {
    const c = resolveOrderCustomer({
      guestName: 'Ada',
      guestEmail: 'ada@example.com',
      guestPhone: '0801',
      userId: staff,
      createdBy: 'staff1',
      createdByRole: 'admin',
    });
    expect(c).toEqual({ name: 'Ada', email: 'ada@example.com', phone: '0801' });
  });
});

describe('[REQ-138][AC2] a real customer account is still shown', () => {
  it('uses the customer profile when the order has no guest name', () => {
    const c = resolveOrderCustomer({
      userId: {
        _id: 'cust1',
        name: 'Chidi',
        email: 'c@example.com',
        phone: '0802',
        role: 'customer',
      },
      createdBy: 'cust1',
      createdByRole: 'customer',
    });
    expect(c).toEqual({ name: 'Chidi', email: 'c@example.com', phone: '0802' });
  });

  it('shows nothing from an unpopulated user id', () => {
    expect(resolveOrderCustomer({ userId: 'abc123' }).name).toBe('Guest');
  });
});
