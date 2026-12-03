/**
 * @requirement REQ-132 — read-only report of orders whose refund was overwritten (AC5, #1118)
 *
 * Lists orders that read `paid` in cash with a generated `CASH-` reference
 * although the refund ledger shows a processed refund (the damage done by
 * completing a partially refunded order before the fix). It WRITES NOTHING:
 * the operator restores each order from the printed ledger totals.
 *
 * Run with: npx tsx scripts/report-overwritten-refund-orders.ts
 * (uses MONGODB_URI and MONGODB_DB_NAME from the environment or .env.local)
 */
import { config } from 'dotenv';
config({ path: '.env.local' });

import { Types } from 'mongoose';
import { connectDB } from '../lib/mongodb';
import OrderModel from '../models/order-model';
import RefundModel from '../models/refund-model';
import { findOverwrittenOrder } from '../lib/overwritten-refund-orders';

async function main(): Promise<void> {
  await connectDB();

  // Only orders with a processed refund can be affected; start from the ledger.
  const orderIds = (await RefundModel.distinct('orderId', {
    status: 'processed',
  })) as Types.ObjectId[];

  const orders = await OrderModel.find({
    _id: { $in: orderIds },
    paymentStatus: 'paid',
    paymentMethod: 'cash',
  })
    .select('orderNumber total paymentStatus paymentMethod paymentReference')
    .lean();

  let found = 0;
  for (const order of orders) {
    const refunds = await RefundModel.find({ orderId: order._id })
      .select('status amountKobo')
      .lean();
    const hit = findOverwrittenOrder(
      {
        orderNumber: order.orderNumber,
        total: order.total,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        paymentReference: order.paymentReference,
      },
      refunds
    );
    if (!hit) continue;
    found += 1;
    console.log(
      `${hit.orderNumber}  total ₦${hit.totalNaira}  refunded ₦${hit.refundedNaira}  should read: ${hit.suggestedStatus}`
    );
  }

  console.log(
    found === 0
      ? 'No overwritten orders found.'
      : `\n${found} order(s) to restore (this report changed nothing).`
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
