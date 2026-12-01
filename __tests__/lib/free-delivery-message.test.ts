/**
 * @requirement REQ-134 — Free-delivery message matches the fee charged (#1052, #976 review)
 * @srs REQ-CHECKOUT-021
 */
import { describe, expect, it } from 'vitest';
import { freeDeliveryMessage } from '@/lib/free-delivery-message';

const base = { orderType: 'delivery', threshold: 50000, reducedFee: 0 };

describe('[REQ-134][AC3] freeDeliveryMessage', () => {
  it('says Free Delivery only when the fee above the threshold is 0', () => {
    expect(freeDeliveryMessage({ ...base, subtotal: 51000 })).toEqual({
      kind: 'free',
    });
    expect(freeDeliveryMessage({ ...base, subtotal: 1500 })).toEqual({
      kind: 'add-for-free',
      amount: 48500,
    });
  });

  // #976 review: UAT showed "Free Delivery!" next to a ₦500 fee.
  it('says the fee is reduced when the reduced fee is not 0', () => {
    const reduced = { ...base, reducedFee: 500 };
    expect(freeDeliveryMessage({ ...reduced, subtotal: 51000 })).toEqual({
      kind: 'reduced',
    });
    expect(freeDeliveryMessage({ ...reduced, subtotal: 1500 })).toEqual({
      kind: 'add-for-reduced',
      amount: 48500,
    });
  });

  it('shows nothing with no threshold (0 or not loaded) or another order type', () => {
    expect(
      freeDeliveryMessage({ ...base, threshold: 0, subtotal: 1500 })
    ).toBeNull();
    expect(
      freeDeliveryMessage({ ...base, threshold: null, subtotal: 1500 })
    ).toBeNull();
    expect(
      freeDeliveryMessage({ ...base, reducedFee: null, subtotal: 1500 })
    ).toBeNull();
    expect(
      freeDeliveryMessage({ ...base, orderType: 'pickup', subtotal: 51000 })
    ).toBeNull();
  });

  it('treats a subtotal equal to the threshold as reaching it', () => {
    expect(freeDeliveryMessage({ ...base, subtotal: 50000 })).toEqual({
      kind: 'free',
    });
  });
});
