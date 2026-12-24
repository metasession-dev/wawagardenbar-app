/**
 * @requirement REQ-KITCHEN-010, REQ-KITCHEN-011 (REQ-124 AC4, AC5)
 * Renders the kitchen card to static markup (client hooks mocked).
 */
import { describe, it, expect, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/app/actions/kitchen/order-status-actions', () => ({
  markOutForDeliveryAction: vi.fn(),
  completeDeliveredOrderAction: vi.fn(),
}));
vi.mock('@/app/actions/kitchen/order-item-actions', () => ({
  updateOrderItemsKitchenStatusAction: vi.fn(),
}));

import { KitchenOrderCard } from '@/components/features/kitchen/kitchen-order-card';
import { toKitchenOrder } from '@/lib/serving-label';

const base = {
  _id: 'o1',
  orderNumber: 'WG1',
  orderType: 'dine-in',
  status: 'preparing',
  paymentStatus: 'paid',
  createdAt: new Date().toISOString(),
  items: [{ name: 'Goat Stew', quantity: 1, customizations: [] }],
};
const render = (order: Record<string, unknown>) =>
  renderToStaticMarkup(
    createElement(KitchenOrderCard, { order: toKitchenOrder(order as never) })
  );

describe('KitchenOrderCard serving check', () => {
  it('[US-B1.5] header reads "Table 7 · Ada" and shows no phone, email or full name', () => {
    const html = render({
      ...base,
      tableNumber: '7',
      servingName: 'Ada Obi',
      customer: {
        name: 'Ada Obi',
        email: 'ada@example.com',
        phone: '2348012345678',
      },
    });
    expect(html).toContain('data-testid="serving-header"');
    expect(html).toContain('Table 7 · Ada');
    expect(html).not.toMatch(/Obi|ada@example\.com|2348012345678/);
  });

  it('[US-B1.6] a tab order reads "Table 3 · Tunde"; with no name, "No name"', () => {
    expect(
      render({
        ...base,
        tableNumber: '3',
        servingName: 'Tunde',
        customer: { name: 'Guest' },
      })
    ).toContain('Table 3 · Tunde');
    expect(
      render({ ...base, tableNumber: '3', customer: { name: 'Guest' } })
    ).toContain('Table 3 · No name');
  });

  it('[US-B1.7] a delivery order shows the address and instructions', () => {
    const html = render({
      ...base,
      orderType: 'delivery',
      servingName: 'Ada Obi',
      customer: { name: 'Ada Obi' },
      deliveryAddress: {
        street: '12 Bode St',
        city: 'Ikeja',
        state: 'Lagos',
        country: 'NG',
      },
      deliveryInstructions: 'Call at the gate',
    });
    expect(html).toContain('Delivery · Ada');
    expect(html).toContain('data-testid="kitchen-delivery-details"');
    expect(html).toContain('12 Bode St, Ikeja, Lagos');
    expect(html).toContain('Call at the gate');
  });

  it('a non-delivery order shows no delivery block', () => {
    expect(render({ ...base, customer: { name: 'Ada' } })).not.toContain(
      'kitchen-delivery-details'
    );
  });
});

describe('REQ-144 / REQ-148: item selection on the card', () => {
  const two = [
    { name: 'Goat Stew', quantity: 1, customizations: [] },
    { name: 'Jollof', quantity: 2, customizations: [] },
  ];
  const orderButtons = /Start Preparing|Mark Ready|Complete Order/;

  it('[REQ-148][AC5] shows a checkbox and status badge per item and the three item buttons, with no order-level button', () => {
    const html = render({ ...base, status: 'confirmed', items: two });
    expect(html).toContain('data-testid="kitchen-item-select-0"');
    expect(html).toContain('data-testid="kitchen-item-select-1"');
    expect(html).toContain('Not started');
    expect(html).toContain('Start selected (0)');
    expect(html).toContain('Ready selected (0)');
    expect(html).toContain('Complete selected (0)');
    expect(html).toContain('data-testid="kitchen-items-complete"');
    expect(html).not.toMatch(orderButtons);
  });

  it('[REQ-148][AC5] no order-level button on a preparing or ready order either', () => {
    for (const status of ['preparing', 'ready']) {
      expect(render({ ...base, status, items: two })).not.toMatch(orderButtons);
    }
  });

  it('[REQ-148] item mode shows each item its own status and disables a completed item', () => {
    const html = render({
      ...base,
      status: 'preparing',
      items: [
        { ...two[0], kitchenStatus: 'completed' },
        { ...two[1], kitchenStatus: 'preparing' },
      ],
    });
    expect(html).toMatch(/kitchen-item-status-0[^>]*>Completed</);
    expect(html).toMatch(/kitchen-item-status-1[^>]*>Preparing</);
    expect(html).toMatch(/<input[^>]*kitchen-item-select-0[^>]*disabled/);
  });

  it('[REQ-148][AC6] a ready order still shows its items and the Complete selected button', () => {
    const html = render({ ...base, status: 'ready', items: two });
    expect(html).toContain('kitchen-item-select-0');
    expect(html).toContain('kitchen-items-complete');
    expect(html).toMatch(/kitchen-item-status-0[^>]*>Ready</);
  });

  it('shows no item controls on a completed order', () => {
    const html = render({ ...base, status: 'completed', items: two });
    expect(html).not.toContain('kitchen-item-select-0');
    expect(html).not.toContain('kitchen-items-start');
  });

  it('[REQ-148][AC8] a ready delivery order offers Out for delivery; a ready pickup order does not', () => {
    const delivery = render({
      ...base,
      status: 'ready',
      orderType: 'delivery',
      items: two,
    });
    expect(delivery).toContain('data-testid="order-out-for-delivery"');
    const pickup = render({
      ...base,
      status: 'ready',
      orderType: 'pickup',
      items: two,
    });
    expect(pickup).not.toContain('order-out-for-delivery');
  });

  it('[REQ-148][AC8] a delivery order with an item still preparing offers no Out for delivery', () => {
    const html = render({
      ...base,
      status: 'preparing',
      orderType: 'delivery',
      items: [
        { ...two[0], kitchenStatus: 'ready' },
        { ...two[1], kitchenStatus: 'preparing' },
      ],
    });
    expect(html).not.toContain('order-out-for-delivery');
  });

  it('[REQ-148][AC10] an order left in delivered shows one Complete button', () => {
    const html = render({
      ...base,
      status: 'delivered',
      orderType: 'delivery',
      items: two,
    });
    expect(html).toContain('data-testid="order-complete-delivered"');
  });
});
