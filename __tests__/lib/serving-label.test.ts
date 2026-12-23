/**
 * @requirement REQ-KITCHEN-010, REQ-KITCHEN-011 (REQ-124 AC4, AC5)
 * @requirement REQ-146 — free-text table labels
 */
import { describe, it, expect } from 'vitest';
import {
  firstNameOf,
  formatTableLabel,
  servingLabel,
  servingNameOf,
  formatDeliveryAddress,
  toKitchenOrder,
} from '@/lib/serving-label';

describe('firstNameOf', () => {
  it('takes the first word and ignores blanks and the Guest placeholder', () => {
    expect(firstNameOf('Ada Obi')).toBe('Ada');
    expect(firstNameOf('  Tunde  ')).toBe('Tunde');
    expect(firstNameOf('')).toBeNull();
    expect(firstNameOf(null)).toBeNull();
    expect(firstNameOf(undefined)).toBeNull();
    expect(firstNameOf('Guest')).toBeNull();
  });
});

describe('servingLabel', () => {
  it('[US-B1.5] dine-in at table 7 for "Ada Obi" reads "Table 7 · Ada"', () => {
    expect(
      servingLabel({ orderType: 'dine-in', tableNumber: '7', name: 'Ada Obi' })
    ).toBe('Table 7 · Ada');
  });
  it('[US-B1.6] a tab customer reads "Table 3 · Tunde" and no name reads "No name"', () => {
    expect(
      servingLabel({ orderType: 'dine-in', tableNumber: 3, name: 'Tunde' })
    ).toBe('Table 3 · Tunde');
    expect(
      servingLabel({ orderType: 'dine-in', tableNumber: '3', name: null })
    ).toBe('Table 3 · No name');
  });
  it('omits the table for pickup and delivery', () => {
    expect(
      servingLabel({ orderType: 'pickup', tableNumber: '9', name: 'Ada Obi' })
    ).toBe('Pickup · Ada');
    expect(servingLabel({ orderType: 'delivery', name: 'Ada' })).toBe(
      'Delivery · Ada'
    );
    expect(servingLabel({ orderType: 'delivery' })).toBe('Delivery · No name');
  });
  it('handles dine-in with no table and pay-now', () => {
    expect(servingLabel({ orderType: 'dine-in', name: 'Ada' })).toBe(
      'Dine-in · Ada'
    );
    expect(servingLabel({ orderType: 'pay-now', name: 'Ada' })).toBe(
      'Counter · Ada'
    );
  });
});

describe('servingNameOf / toKitchenOrder', () => {
  it('prefers servingName over customer.name', () => {
    expect(
      servingNameOf({ servingName: 'Ada Obi', customer: { name: 'Guest' } })
    ).toBe('Ada Obi');
    expect(servingNameOf({ customer: { name: 'Tunde B' } })).toBe('Tunde B');
    expect(servingNameOf({})).toBeNull();
  });
  // #976 review (REQ-138): the order list sets servingName to null when an
  // order has no name, and customer.name then holds the table label.
  it('a null servingName is final: the table label in customer.name is not a name', () => {
    expect(
      servingNameOf({ servingName: null, customer: { name: '5' } })
    ).toBeNull();
    expect(
      servingLabel({
        orderType: 'dine-in',
        tableNumber: '5',
        name: servingNameOf({ servingName: null, customer: { name: '5' } }),
      })
    ).toBe('Table 5 · No name');
  });
  it('[US-B1.5] strips phone, email and the full name for the kitchen', () => {
    const k = toKitchenOrder({
      orderNumber: 'WG1',
      servingName: 'Ada Obi',
      customer: { name: 'Ada Obi', email: 'a@b.c', phone: '2348000000000' },
    });
    expect(k.customer).toEqual({ name: 'Ada' });
    expect(k.servingName).toBe('Ada');
    expect(JSON.stringify(k)).not.toMatch(/Obi|a@b\.c|2348000000000/);
  });
});

describe('formatDeliveryAddress', () => {
  it('joins the parts of an address object and passes strings through', () => {
    expect(
      formatDeliveryAddress({
        street: '12 Bode St',
        street2: 'Flat 2',
        city: 'Ikeja',
        state: 'Lagos',
        country: 'NG',
      })
    ).toBe('12 Bode St, Flat 2, Ikeja, Lagos');
    expect(formatDeliveryAddress(' 5 Road ')).toBe('5 Road');
    expect(formatDeliveryAddress(null)).toBe('');
  });
});

describe('formatTableLabel — REQ-146', () => {
  it('[REQ-146][AC6] a table starting with a digit reads "Table …"', () => {
    expect(formatTableLabel('12')).toBe('Table 12');
    expect(formatTableLabel('4B')).toBe('Table 4B');
    expect(formatTableLabel(7)).toBe('Table 7');
  });

  it('[REQ-146][AC6] a descriptive table reads as written', () => {
    expect(formatTableLabel('Patio 3')).toBe('Patio 3');
    expect(formatTableLabel('Bar stool by window')).toBe('Bar stool by window');
    expect(formatTableLabel('A4')).toBe('A4');
  });

  it('trims the input', () => {
    expect(formatTableLabel('  Patio 3 ')).toBe('Patio 3');
    expect(formatTableLabel(' 12 ')).toBe('Table 12');
  });

  it('[REQ-146][AC6] servingLabel uses it for a dine-in order', () => {
    expect(
      servingLabel({ orderType: 'dine-in', tableNumber: '12', name: 'Ada Obi' })
    ).toBe('Table 12 · Ada');
    expect(
      servingLabel({
        orderType: 'dine-in',
        tableNumber: 'Patio 3',
        name: 'Ada Obi',
      })
    ).toBe('Patio 3 · Ada');
    expect(servingLabel({ orderType: 'dine-in', tableNumber: 'Patio 3' })).toBe(
      'Patio 3 · No name'
    );
  });
});
