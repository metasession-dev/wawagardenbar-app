/**
 * @requirement REQ-134 — Free-delivery message matches the fee charged (#1052, #976 review)
 * @srs REQ-CHECKOUT-021
 *
 * Above the threshold the delivery fee is the REDUCED fee, which may not be 0.
 * "Free Delivery!" is shown only when that fee really is 0; otherwise the
 * message says the fee is reduced. A threshold of 0 (or none) means there is
 * no threshold to reach, so nothing is shown. Pure: no I/O.
 */
export type FreeDeliveryMessage =
  | { kind: 'free' }
  | { kind: 'reduced' }
  | { kind: 'add-for-free'; amount: number }
  | { kind: 'add-for-reduced'; amount: number };

export function freeDeliveryMessage(input: {
  orderType: string;
  subtotal: number;
  threshold: number | null;
  reducedFee: number | null;
}): FreeDeliveryMessage | null {
  const { orderType, subtotal, threshold, reducedFee } = input;
  if (orderType !== 'delivery') return null;
  if (threshold === null || !(threshold > 0) || reducedFee === null)
    return null;
  const free = reducedFee <= 0;
  if (subtotal >= threshold)
    return free ? { kind: 'free' } : { kind: 'reduced' };
  const amount = threshold - subtotal;
  return free
    ? { kind: 'add-for-free', amount }
    : { kind: 'add-for-reduced', amount };
}
