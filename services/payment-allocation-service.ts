/**
 * @requirement REQ-139 — atomic item-level paid marking (ADR-017).
 */
import { Types } from 'mongoose';
import OrderModel from '@/models/order-model';
import type { LineRef } from '@/lib/payment-allocation';

/**
 * Mark each referenced order line paid, but only if it is still unpaid
 * (conditional update), so two staff or a double submit can never pay the same
 * line twice. If any line is already paid, the lines already marked in this
 * call are rolled back and an error is thrown.
 */
export async function markLinesPaid(
  refs: LineRef[],
  paymentId: Types.ObjectId,
  paidAt: Date
): Promise<void> {
  const done: LineRef[] = [];
  try {
    for (const ref of refs) {
      const res = await OrderModel.updateOne(
        {
          _id: new Types.ObjectId(ref.orderId),
          [`items.${ref.lineIndex}.paidAt`]: { $exists: false },
          [`items.${ref.lineIndex}`]: { $exists: true },
        },
        {
          $set: {
            [`items.${ref.lineIndex}.paidAt`]: paidAt,
            [`items.${ref.lineIndex}.paidViaPaymentId`]: paymentId,
          },
        }
      );
      if (res.modifiedCount !== 1) {
        throw new Error(
          'A selected item was just paid by another payment. Reload and try again.'
        );
      }
      done.push(ref);
    }
  } catch (err) {
    await unmarkLinesPaid(done, paymentId);
    throw err;
  }
}

/** Undo `markLinesPaid` for lines this payment marked (used on failure). */
export async function unmarkLinesPaid(
  refs: LineRef[],
  paymentId: Types.ObjectId
): Promise<void> {
  for (const ref of refs) {
    await OrderModel.updateOne(
      {
        _id: new Types.ObjectId(ref.orderId),
        [`items.${ref.lineIndex}.paidViaPaymentId`]: paymentId,
      },
      {
        $unset: {
          [`items.${ref.lineIndex}.paidAt`]: '',
          [`items.${ref.lineIndex}.paidViaPaymentId`]: '',
        },
      }
    );
  }
}
