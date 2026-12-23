/**
 * @requirement REQ-144 - Process individual items on the Kitchen Display
 * @srs REQ-KITCHEN-012
 */
import { describe, it, expect } from 'vitest';
import {
  carryOverKitchenStatus,
  derivedOrderSteps,
  effectiveItemStatuses,
  itemActionError,
  statusesAfterAction,
} from '@/lib/order-item-status';

const none = [{}, {}, {}];

describe('effectiveItemStatuses', () => {
  it.each([
    ['pending', 'pending'],
    ['confirmed', 'pending'],
    ['preparing', 'preparing'],
    ['ready', 'ready'],
    ['out-for-delivery', 'ready'],
    ['delivered', 'ready'],
    ['completed', 'ready'],
  ])('order mode: %s order -> every item %s', (order, item) => {
    expect(effectiveItemStatuses(order, none)).toEqual([item, item, item]);
  });

  it('item mode: an unstarted item stays not started on a preparing order', () => {
    expect(
      effectiveItemStatuses('preparing', [
        { kitchenStatus: 'preparing' },
        { kitchenStatus: 'pending' },
        {},
      ])
    ).toEqual(['preparing', 'pending', 'pending']);
  });

  it('item mode: lifted to ready once the order is ready or later, never lowered', () => {
    const items = [
      { kitchenStatus: 'preparing' as const },
      { kitchenStatus: 'pending' as const },
    ];
    for (const s of ['ready', 'out-for-delivery', 'delivered', 'completed']) {
      expect(effectiveItemStatuses(s, items)).toEqual(['ready', 'ready']);
    }
    expect(
      effectiveItemStatuses('preparing', [{ kitchenStatus: 'ready' }, {}])
    ).toEqual(['ready', 'pending']);
  });

  it('a cancelled order returns explicit values unchanged', () => {
    expect(
      effectiveItemStatuses('cancelled', [{ kitchenStatus: 'preparing' }, {}])
    ).toEqual(['preparing', 'pending']);
  });

  it('no items gives no statuses', () => {
    expect(effectiveItemStatuses('preparing', [])).toEqual([]);
  });
});

describe('itemActionError', () => {
  const eff = ['pending', 'preparing', 'ready'] as const;
  it('allows start for pending items and ready for preparing items', () => {
    expect(itemActionError('pending', eff, [0], 'preparing')).toBeNull();
    expect(itemActionError('preparing', eff, [1], 'ready')).toBeNull();
  });
  it('rejects the wrong source status, whole request', () => {
    expect(itemActionError('preparing', eff, [0, 1], 'preparing')).toMatch(
      /not started/
    );
    expect(itemActionError('preparing', eff, [0], 'ready')).toMatch(
      /preparing/
    );
    expect(itemActionError('preparing', eff, [2], 'ready')).toMatch(
      /preparing/
    );
  });
  it('rejects non-actionable order statuses', () => {
    for (const s of [
      'ready',
      'completed',
      'cancelled',
      'out-for-delivery',
      'delivered',
    ]) {
      expect(itemActionError(s, eff, [0], 'preparing')).toMatch(
        /pending, confirmed or preparing/
      );
    }
  });
  it('rejects an empty selection and out-of-range or non-integer indices', () => {
    expect(itemActionError('pending', eff, [], 'preparing')).toMatch(
      /at least one/i
    );
    expect(itemActionError('pending', eff, [3], 'preparing')).toMatch(
      /no longer exists/
    );
    expect(itemActionError('pending', eff, [-1], 'preparing')).toMatch(
      /no longer exists/
    );
    expect(itemActionError('pending', eff, [0.5], 'preparing')).toMatch(
      /no longer exists/
    );
  });
});

describe('statusesAfterAction', () => {
  it('materialises every item and applies the target to the selection', () => {
    expect(
      statusesAfterAction(
        ['pending', 'pending', 'pending'],
        [0, 2],
        'preparing'
      )
    ).toEqual(['preparing', 'pending', 'preparing']);
  });
});

describe('derivedOrderSteps', () => {
  it('pending/confirmed order moves to preparing once any item starts', () => {
    expect(derivedOrderSteps('pending', ['preparing', 'pending'])).toEqual([
      'preparing',
    ]);
    expect(derivedOrderSteps('confirmed', ['preparing'])).toEqual(
      ['preparing', 'ready'].slice(0, 1)
    );
  });
  it('a preparing order becomes ready when every item is ready', () => {
    expect(derivedOrderSteps('preparing', ['ready', 'ready'])).toEqual([
      'ready',
    ]);
  });
  it('steps through preparing then ready from pending if all are ready', () => {
    expect(derivedOrderSteps('pending', ['ready', 'ready'])).toEqual([
      'preparing',
      'ready',
    ]);
  });
  it('no change otherwise', () => {
    expect(derivedOrderSteps('preparing', ['ready', 'preparing'])).toEqual([]);
    expect(derivedOrderSteps('preparing', ['pending', 'pending'])).toEqual([]);
    expect(derivedOrderSteps('pending', ['pending'])).toEqual([]);
    expect(derivedOrderSteps('ready', ['ready'])).toEqual([]);
    expect(derivedOrderSteps('preparing', [])).toEqual([]);
  });
});

describe('carryOverKitchenStatus (edit order)', () => {
  const old = [
    { menuItemId: 'a', portionSize: 'full', kitchenStatus: 'ready' as const },
    { menuItemId: 'a', portionSize: 'full', kitchenStatus: 'pending' as const },
    {
      menuItemId: 'b',
      portionSize: 'half',
      kitchenStatus: 'preparing' as const,
    },
  ];
  it('matches each old item at most once, by menu item and portion', () => {
    expect(
      carryOverKitchenStatus(old, [
        { menuItemId: 'a', portionSize: 'full' },
        { menuItemId: 'a', portionSize: 'full' },
        { menuItemId: 'a', portionSize: 'full' },
        { menuItemId: 'b', portionSize: 'half' },
        { menuItemId: 'b', portionSize: 'full' },
      ])
    ).toEqual(['ready', 'pending', 'pending', 'preparing', 'pending']);
  });
  it('sets nothing for an order in order mode', () => {
    expect(
      carryOverKitchenStatus([{ menuItemId: 'a' }], [{ menuItemId: 'a' }])
    ).toEqual([undefined]);
  });
});
