/**
 * @requirement REQ-128 — helpers for the refund specs (WA-11).
 *
 * Paid Paystack customer orders, the refund rows the app wrote, and the
 * `refund.processed` / `refund.failed` webhooks. The Paystack call itself is
 * simulated by the app when the e2e secret (`sk_test_e2e_…`, installed with
 * `installPaystackSecret`) is configured, so no money and no network is used.
 */
import { ObjectId } from 'mongodb';
import { withMongo } from './db-assertions';
import {
  seedPaystackOrder,
  postPaystackWebhook,
  type PaystackOrder,
} from './paystack-lifecycle';

/** A customer order that is already paid through Paystack, at the given status. */
export async function seedPaidPaystackOrder(opts: {
  userId: string;
  itemId: string;
  status?: 'pending' | 'confirmed' | 'preparing' | 'ready' | 'out-for-delivery';
  total?: number;
}): Promise<PaystackOrder> {
  const order = await seedPaystackOrder({
    userId: opts.userId,
    itemId: opts.itemId,
    total: opts.total ?? 5000,
  });
  await withMongo((db) =>
    db.collection('orders').updateOne(
      { _id: order._id },
      {
        $set: {
          status: opts.status ?? 'confirmed',
          paymentStatus: 'paid',
          paymentProvider: 'paystack',
          paidAt: new Date(),
          refundReservedKobo: 0,
        },
      }
    )
  );
  return order;
}

export async function refundsFor(orderId: ObjectId): Promise<any[]> {
  return withMongo((db) =>
    db.collection('refunds').find({ orderId }).sort({ createdAt: 1 }).toArray()
  );
}

/** Poll until `count` refund rows exist for the order. */
export async function waitForRefunds(
  orderId: ObjectId,
  count: number,
  timeoutMs = 15_000,
  opts: { withRefundId?: boolean } = {}
): Promise<any[]> {
  const deadline = Date.now() + timeoutMs;
  let rows: any[] = [];
  while (Date.now() < deadline) {
    rows = await refundsFor(orderId);
    // withRefundId: the row is inserted before Paystack's refund id is saved
    // on it; a webhook built from the earlier read has no id and answers 404.
    const ready =
      !opts.withRefundId ||
      rows.slice(0, count).every((r) => r.paystackRefundId);
    if (rows.length >= count && ready) return rows;
    await new Promise((r) => setTimeout(r, 300));
  }
  return rows;
}

export function refundWebhookBody(
  event: 'refund.processed' | 'refund.failed',
  refund: {
    paystackRefundId?: string;
    transactionReference?: string;
    amountKobo: number;
  }
): string {
  return JSON.stringify({
    event,
    data: {
      id: refund.paystackRefundId,
      transaction_reference: refund.transactionReference,
      amount: refund.amountKobo,
      status: event === 'refund.processed' ? 'processed' : 'failed',
    },
  });
}

export async function sendRefundWebhook(
  event: 'refund.processed' | 'refund.failed',
  refund: {
    paystackRefundId?: string;
    transactionReference?: string;
    amountKobo: number;
  }
) {
  return postPaystackWebhook(refundWebhookBody(event, refund));
}

export async function readTicket(
  ticketId: string | ObjectId
): Promise<any | null> {
  return withMongo((db) =>
    db
      .collection('supporttickets')
      .findOne({ _id: new ObjectId(String(ticketId)) })
  );
}

export async function refundTicketsFor(orderId: ObjectId): Promise<any[]> {
  return withMongo((db) =>
    db
      .collection('supporttickets')
      .find({ category: 'refund', orderId: orderId.toString() })
      .toArray()
  );
}

export async function cleanupRefundData(
  orderIds: ObjectId[],
  ticketIds: string[] = []
): Promise<void> {
  await withMongo(async (db) => {
    // Refund alerts are keyed by the refund id, so read the ids before the
    // rows go (#1111).
    const refunds = await db
      .collection('refunds')
      .find({ orderId: { $in: orderIds } })
      .project({ _id: 1 })
      .toArray();
    await db.collection('refunds').deleteMany({ orderId: { $in: orderIds } });
    const refs = [
      ...orderIds.map(String),
      ...ticketIds,
      ...refunds.map((r: { _id: ObjectId }) => String(r._id)),
    ];
    await db
      .collection('staffnotifications')
      .deleteMany({ refId: { $in: refs } });
    await db.collection('supporttickets').deleteMany({
      category: 'refund',
      orderId: { $in: orderIds.map(String) },
    });
    await db.collection('processedwebhookevents').deleteMany({
      eventType: { $in: ['refund.processed', 'refund.failed'] },
    });
  });
}
