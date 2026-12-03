/**
 * @requirement REQ-132 — Completing an order must not rewrite its payment record (#1118)
 * @srs REQ-ORDMGT-017
 *
 * When a non-tab order is marked completed, an order with NO payment yet is
 * recorded as paid in cash (walk-in counter orders). An order that already
 * carries a payment fact keeps it: a partial refund, a refund, a write-off, a
 * payment mismatch or a payment already received are never overwritten by a
 * fulfilment action (ADR-015: a refunded order's payment status changes only
 * when Paystack confirms). Pure: no I/O, so each status is unit-tested.
 */

/** The only payment statuses that mean "no money has been received". */
export const CASH_MARKABLE_PAYMENT_STATUSES = ['pending', 'failed'] as const;

/**
 * Should completing this order mark it paid in cash?
 * A missing status (a legacy order) counts as unpaid, as it did before.
 */
export function shouldAutoMarkCash(
  paymentStatus: string | null | undefined,
  isTabOrder: boolean
): boolean {
  if (isTabOrder) return false;
  if (paymentStatus === null || paymentStatus === undefined) return true;
  return (CASH_MARKABLE_PAYMENT_STATUSES as readonly string[]).includes(
    paymentStatus
  );
}
