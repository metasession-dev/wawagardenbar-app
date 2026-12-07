/**
 * @requirement REQ-139 — the business day a partial-payment row counts on.
 *
 * Money is reported on the day it was received. The day a row carries is, in
 * order of preference:
 *   1. its own stamped `businessDate` (set when the payment was taken, using
 *      the cutoff in force then, so later cutoff changes never move it);
 *   2. for the closing row of a legacy tab, the tab's business date (the
 *      closing day, which staff may have set by hand);
 *   3. the row's time run through today's cutoff;
 *   4. the tab's business date, when the row has no usable time.
 */
import {
  businessDateLabelForInstant,
  watCalendarDateKey,
} from './business-date';

export const CLOSING_ROW_NOTE = 'Final payment (closing tab)';

export interface PaymentRowDayInput {
  businessDate?: Date | string | null;
  paidAt?: Date | string | null;
  note?: string;
}

export function partialPaymentBusinessLabel(
  row: PaymentRowDayInput,
  tabBusinessDate: Date | string | null | undefined,
  cutoff: string
): string | null {
  if (row.businessDate) return watCalendarDateKey(new Date(row.businessDate));
  if (row.note === CLOSING_ROW_NOTE && tabBusinessDate) {
    return watCalendarDateKey(new Date(tabBusinessDate));
  }
  if (row.paidAt)
    return businessDateLabelForInstant(new Date(row.paidAt), cutoff);
  if (tabBusinessDate) return watCalendarDateKey(new Date(tabBusinessDate));
  return null;
}
