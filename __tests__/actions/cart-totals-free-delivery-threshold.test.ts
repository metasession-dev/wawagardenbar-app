/**
 * @requirement REQ-134 — Checkout shows the configured free-delivery threshold (#1052)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const calculateOrderTotals = vi.fn();
const getSettings = vi.fn();

vi.mock('@/services', () => ({
  SettingsService: { calculateOrderTotals, getSettings },
}));

import { calculateCartTotals } from '@/app/actions/cart/cart-actions';

describe('[REQ-134][AC3] calculateCartTotals returns the configured threshold', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calculateOrderTotals.mockResolvedValue({
      subtotal: 1300,
      serviceFee: 0,
      deliveryFee: 500,
      tax: 0,
      total: 1800,
    });
  });

  it('includes the threshold stored in settings, not a fixed number', async () => {
    getSettings.mockResolvedValue({
      freeDeliveryThreshold: 5000,
      deliveryFeeReduced: 500,
    });
    const result = await calculateCartTotals(1300, 'delivery');
    expect(result.success).toBe(true);
    expect(result.data?.freeDeliveryThreshold).toBe(5000);
    // #976 review: the reduced fee is returned so the message can match it.
    expect(result.data?.deliveryFeeReduced).toBe(500);
    expect(result.data?.deliveryFee).toBe(500);
  });

  it('passes through a threshold of 0 (free delivery for all)', async () => {
    getSettings.mockResolvedValue({ freeDeliveryThreshold: 0 });
    const result = await calculateCartTotals(1300, 'delivery');
    expect(result.data?.freeDeliveryThreshold).toBe(0);
  });

  it('fails cleanly when settings cannot be read', async () => {
    getSettings.mockRejectedValue(new Error('db down'));
    const result = await calculateCartTotals(1300, 'delivery');
    expect(result.success).toBe(false);
  });
});
