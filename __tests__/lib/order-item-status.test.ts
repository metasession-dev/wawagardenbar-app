/**
 * @requirement REQ-144 - Process individual items on the Kitchen Display
 * @requirement REQ-148 - Completed item step, same-status selection
 * @srs REQ-KITCHEN-012, REQ-KITCHEN-013
 */
import { describe, it, expect } from 'vitest';
import {
  carryOverKitchenStatus,
  derivedOrderSteps,
  effectiveItemStatuses,
  itemActionError,
  nextItemAction,
  selectableIndices,
  selectAllIndices,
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
    ['delivered', 'completed'],
    ['completed', 'completed'],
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
    for (const s of ['ready', 'out-for-delivery']) {
      expect(effectiveItemStatuses(s, items)).toEqual(['ready', 'ready']);
    }
    // REQ-148: a completed item stays completed on a ready order; a delivered
    // or completed order shows every item completed.
    expect(
      effectiveItemStatuses('ready', [{ kitchenStatus: 'completed' }, {}])
    ).toEqual(['completed', 'ready']);
    for (const s of ['delivered', 'completed']) {
      expect(effectiveItemStatuses(s, items)).toEqual([
        'completed',
        'completed',
      ]);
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
    expect(itemActionError('preparing', eff, [1], 'preparing')).toMatch(
      /not started/
    );
    expect(itemActionError('preparing', eff, [0], 'ready')).toMatch(
      /preparing/
    );
    expect(itemActionError('preparing', eff, [2], 'ready')).toMatch(
      /preparing/
    );
  });
  it('[REQ-148][AC4] refuses a selection that mixes statuses, whole request', () => {
    expect(itemActionError('preparing', eff, [0, 1], 'preparing')).toMatch(
      /same status/
    );
    expect(itemActionError('preparing', eff, [1, 2], 'completed')).toMatch(
      /same status/
    );
  });
  it('[REQ-148][AC4] refuses skipped steps (not started straight to completed)', () => {
    expect(itemActionError('preparing', eff, [0], 'completed')).toMatch(
      /ready can be completed/
    );
    expect(itemActionError('preparing', eff, [1], 'completed')).toMatch(
      /ready can be completed/
    );
  });
  it('[REQ-148][AC3] allows completing ready items on a ready or preparing order', () => {
    expect(itemActionError('preparing', eff, [2], 'completed')).toBeNull();
    expect(
      itemActionError('ready', ['ready', 'ready'], [0, 1], 'completed')
    ).toBeNull();
    expect(
      itemActionError('out-for-delivery', ['ready'], [0], 'completed')
    ).toBeNull();
  });
  it('rejects non-actionable order statuses', () => {
    for (const s of ['completed', 'cancelled', 'delivered']) {
      expect(itemActionError(s, eff, [0], 'preparing')).toMatch(
        /still being worked/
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

describe('[REQ-148] derivedOrderSteps with the completed step', () => {
  it('[AC6] a ready order completes only when every item is completed', () => {
    expect(derivedOrderSteps('ready', ['completed', 'ready'])).toEqual([]);
    expect(derivedOrderSteps('ready', ['completed', 'completed'])).toEqual([
      'completed',
    ]);
    expect(
      derivedOrderSteps('out-for-delivery', ['completed', 'completed'])
    ).toEqual(['completed']);
  });
  it('[AC6] a preparing order is ready when every item is ready or completed', () => {
    expect(derivedOrderSteps('preparing', ['completed', 'ready'])).toEqual([
      'ready',
    ]);
    expect(derivedOrderSteps('preparing', ['completed', 'preparing'])).toEqual(
      []
    );
  });
  it('[AC6] never moves a completed order', () => {
    expect(derivedOrderSteps('completed', ['completed'])).toEqual([]);
  });
});

describe('[REQ-148] selection rules', () => {
  const eff = ['pending', 'preparing', 'pending', 'completed'] as const;
  it('[AC4] with nothing ticked, every item that is not completed can be ticked', () => {
    expect(selectableIndices(eff, [])).toEqual([0, 1, 2]);
  });
  it('[AC4] once an item is ticked only items in the same status remain', () => {
    expect(selectableIndices(eff, [0])).toEqual([0, 2]);
    expect(selectableIndices(eff, [1])).toEqual([1]);
  });
  it('[AC5] select all takes the status of the first item that is not completed', () => {
    expect(selectAllIndices(eff)).toEqual([0, 2]);
    expect(selectAllIndices(['completed', 'ready', 'ready'])).toEqual([1, 2]);
    expect(selectAllIndices(['completed', 'completed'])).toEqual([]);
  });
  it('maps each status to its next action', () => {
    expect(nextItemAction('pending')).toBe('preparing');
    expect(nextItemAction('preparing')).toBe('ready');
    expect(nextItemAction('ready')).toBe('completed');
    expect(nextItemAction('completed')).toBeNull();
  });
});
