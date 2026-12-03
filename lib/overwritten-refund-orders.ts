/**
 * @requirement REQ-132 — find orders whose refund was overwritten by a cash mark (AC5, #1118)
 *
 * Before REQ-132, completing a partially refunded order marked it `paid` in
 * cash with a `CASH-` reference. This pure matcher says which orders look
 * damaged, given the order and its refund ledger rows. It changes nothing;
 * `scripts/report-overwritten-refund-orders.ts` prints the result so an
 * operator can restore each order.
 */

export interface OrderForCheck {
  orderNumber: string;
  /** Order total in naira. */
  total: number;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
}

export interface RefundForCheck {
  status?: string | null;
  /** Refund amount in kobo (the ledger's unit). */
  amountKobo?: number | null;
}

export interface OverwrittenOrder {
  orderNumber: string;
  totalNaira: number;
  refundedNaira: number;
  /** What the order should read again, given the ledger. */
  suggestedStatus: 'refunded' | 'partially_refunded';
}

/**
 * An order is a suspect when it reads paid in cash with a generated CASH-
 * reference although the ledger has processed refunds for it.
 */
export function findOverwrittenOrder(
  order: OrderForCheck,
  refunds: RefundForCheck[]
): OverwrittenOrder | null {
  const looksCashMarked =
    order.paymentStatus === 'paid' &&
    order.paymentMethod === 'cash' &&
    typeof order.paymentReference === 'string' &&
    order.paymentReference.startsWith('CASH-');
  if (!looksCashMarked) return null;

  const processedKobo = refunds
    .filter((r) => r.status === 'processed')
    .reduce((sum, r) => sum + (r.amountKobo ?? 0), 0);
  if (processedKobo <= 0) return null;

  const refundedNaira = processedKobo / 100;
  return {
    orderNumber: order.orderNumber,
    totalNaira: order.total,
    refundedNaira,
    suggestedStatus:
      refundedNaira >= order.total ? 'refunded' : 'partially_refunded',
  };
}
