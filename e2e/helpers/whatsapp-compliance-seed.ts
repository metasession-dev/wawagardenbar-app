/**
 * @requirement REQ-131 — WhatsApp compliance, retention and messaging health
 *
 * Seed and cleanup helpers for the REQ-131 specs. Rows are inserted straight
 * into Mongo (no Mongoose validation), every row carries an `e2e131` marker so
 * it is found and removed by id, and `cleanupCompliance` removes everything a
 * spec created, including the alerts, incidents, audit rows and state documents
 * the flows under test produce (the refund-alert leak lesson, #1111).
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ObjectId } from 'mongodb';
import { withMongo, mongoConn } from './db-assertions';

let seq = 0;
const stamp = () => `${Date.now().toString(36)}${(seq += 1)}`;

export const daysAgo = (n: number, from: Date = new Date()): Date =>
  new Date(from.getTime() - n * 24 * 60 * 60 * 1000);

/** Calendar months back, as the retention job counts them (UTC). */
export function monthsAgo(n: number, from: Date = new Date()): Date {
  const d = new Date(from.getTime());
  d.setUTCMonth(d.getUTCMonth() - n);
  return d;
}

export interface Created {
  messages: ObjectId[];
  logs: ObjectId[];
  tickets: ObjectId[];
  orders: ObjectId[];
  refunds: ObjectId[];
  audits: ObjectId[];
}

export function newCreated(): Created {
  return {
    messages: [],
    logs: [],
    tickets: [],
    orders: [],
    refunds: [],
    audits: [],
  };
}

export async function seedIncomingMessage(
  created: Created,
  opts: {
    from: string;
    userId?: string | null;
    body?: string;
    receivedAt?: Date;
  }
): Promise<ObjectId> {
  const receivedAt = opts.receivedAt ?? new Date();
  const id = await withMongo(async (db) => {
    const r = await db.collection('incomingmessages').insertOne({
      from: opts.from,
      body: opts.body ?? 'e2e131 hello',
      messageType: 'text',
      messageId: `wamid.e2e131.${stamp()}`,
      classifiedState: 'active',
      classifiedIntent: 'support_text',
      actionTaken: 'e2e131',
      userId: opts.userId ?? null,
      receivedAt,
      contentPurgedAt: null,
      createdAt: receivedAt,
      updatedAt: receivedAt,
    });
    return r.insertedId as ObjectId;
  });
  created.messages.push(id);
  return id;
}

export async function seedNotificationLog(
  created: Created,
  opts: {
    templateKey: string;
    userId?: string | null;
    success?: boolean;
    status?: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
    errorCode?: string | null;
    mode?: 'template' | 'text';
    attemptedAt?: Date;
    channel?: 'whatsapp' | 'email' | 'sms';
    bodyText?: string;
  }
): Promise<ObjectId> {
  const attemptedAt = opts.attemptedAt ?? new Date();
  const success = opts.success ?? true;
  const id = await withMongo(async (db) => {
    const r = await db.collection('notificationlogs').insertOne({
      templateKey: opts.templateKey,
      userId: opts.userId ?? null,
      channel: opts.channel ?? 'whatsapp',
      success,
      messageId: success ? `wamid.e2e131.${stamp()}` : null,
      status: opts.status ?? (success ? 'sent' : 'failed'),
      failureReason: success ? null : 'e2e131 failure',
      errorCode: opts.errorCode ?? null,
      templateParams: {
        header: [],
        body: [opts.bodyText ?? 'e2e131 body'],
        buttons: [],
        mode: opts.mode ?? 'template',
      },
      durationMs: 5,
      attemptedAt,
      contentPurgedAt: null,
      createdAt: attemptedAt,
      updatedAt: attemptedAt,
    });
    return r.insertedId as ObjectId;
  });
  created.logs.push(id);
  return id;
}

export async function seedSupportTicket(
  created: Created,
  opts: { userId?: string | null; customerPhone?: string | null }
): Promise<ObjectId> {
  const now = new Date();
  const id = await withMongo(async (db) => {
    const r = await db.collection('supporttickets').insertOne({
      ticketNumber: `TKT-E2E131-${stamp()}`,
      subject: 'e2e131 ticket',
      status: 'open',
      source: 'whatsapp',
      userId: opts.userId ?? null,
      customerEmail: null,
      customerPhone: opts.customerPhone ?? null,
      replies: [],
      createdAt: now,
      updatedAt: now,
    });
    return r.insertedId as ObjectId;
  });
  created.tickets.push(id);
  return id;
}

/** A cancelled, unpaid order (it must not move any report). */
export async function seedOrderFor(
  created: Created,
  opts: {
    userId?: string;
    guestName?: string;
    guestPhone?: string;
    guestEmail?: string;
    street?: string;
  }
): Promise<{ id: ObjectId; orderNumber: string }> {
  const now = new Date();
  const orderNumber = `E2E131-${stamp()}`.toUpperCase();
  const id = await withMongo(async (db) => {
    const r = await db.collection('orders').insertOne({
      orderNumber,
      ...(opts.userId ? { userId: new ObjectId(opts.userId) } : {}),
      ...(opts.guestName ? { guestName: opts.guestName } : {}),
      ...(opts.guestPhone ? { guestPhone: opts.guestPhone } : {}),
      ...(opts.guestEmail ? { guestEmail: opts.guestEmail } : {}),
      orderType: opts.street ? 'delivery' : 'pickup',
      origin: 'customer',
      status: 'cancelled',
      paymentStatus: 'pending',
      items: [],
      subtotal: 500,
      total: 500,
      ...(opts.street
        ? {
            deliveryDetails: {
              address: {
                street: opts.street,
                street2: 'Flat 2',
                city: 'Lagos',
                state: 'Lagos',
                country: 'Nigeria',
              },
              deliveryInstructions: 'e2e131 call on arrival',
            },
          }
        : {}),
      createdAt: now,
      updatedAt: now,
    });
    return r.insertedId as ObjectId;
  });
  created.orders.push(id);
  return { id, orderNumber };
}

export async function seedRefundFor(
  created: Created,
  order: { id: ObjectId; orderNumber: string }
): Promise<ObjectId> {
  const now = new Date();
  const id = await withMongo(async (db) => {
    const r = await db.collection('refunds').insertOne({
      orderId: order.id,
      orderNumber: order.orderNumber,
      amountKobo: 50000,
      type: 'full',
      status: 'pending',
      source: 'staff',
      requestedBy: null,
      approvedBy: null,
      reason: 'e2e131 refund',
      supportTicketId: null,
      createdAt: now,
      updatedAt: now,
    });
    return r.insertedId as ObjectId;
  });
  created.refunds.push(id);
  return id;
}

/** The audit row the customer's own deletion request leaves (shown on the data-requests page). */
export async function seedDeletionRequest(
  created: Created,
  user: { _id: string; email: string }
): Promise<ObjectId> {
  const now = new Date();
  const id = await withMongo(async (db) => {
    const r = await db.collection('auditlogs').insertOne({
      userId: new ObjectId(user._id),
      userEmail: user.email,
      userRole: 'customer',
      action: 'user.delete_request',
      resource: 'user',
      resourceId: user._id,
      details: { reason: 'e2e131 deletion request', ticketId: 'E2E131' },
      createdAt: now,
    });
    return r.insertedId as ObjectId;
  });
  created.audits.push(id);
  return id;
}

/** Rows by their ids, newest state. */
export async function readByIds(
  collection: string,
  ids: Array<ObjectId | string>
): Promise<any[]> {
  if (ids.length === 0) return [];
  // Some seed helpers return the id as a string, some as an ObjectId.
  const objectIds = ids.map((id) => new ObjectId(String(id)));
  return withMongo((db) =>
    db
      .collection(collection)
      .find({ _id: { $in: objectIds } })
      .toArray()
  );
}

export async function countByIds(
  collection: string,
  ids: Array<ObjectId | string>
): Promise<number> {
  return (await readByIds(collection, ids)).length;
}

/** Remove everything a spec created, and the rows the flows under test wrote. */
export async function cleanupCompliance(
  created: Created,
  extra?: { userIds?: string[] }
): Promise<void> {
  await withMongo(async (db) => {
    const userIds = extra?.userIds ?? [];
    await db.collection('incomingmessages').deleteMany({
      $or: [{ _id: { $in: created.messages } }, { actionTaken: 'e2e131' }],
    });
    await db
      .collection('notificationlogs')
      .deleteMany({ _id: { $in: created.logs } });
    await db
      .collection('supporttickets')
      .deleteMany({ _id: { $in: created.tickets } });
    await db
      .collection('refunds')
      .deleteMany({ _id: { $in: created.refunds } });
    await db.collection('orders').deleteMany({ _id: { $in: created.orders } });
    const auditIds = created.audits;
    await db.collection('auditlogs').deleteMany({
      $or: [
        { _id: { $in: auditIds } },
        // The deletion flow writes `user.delete` against the deleted user.
        { action: 'user.delete', resourceId: { $in: userIds } },
      ],
    });
    await db.collection('bookings').deleteMany({ userId: { $in: userIds } });
    await db
      .collection('staffnotifications')
      .deleteMany({ refId: { $in: userIds } });
  });
}

/**
 * Run the 12-month retention service against the test database. The service
 * is plain Mongo code with no HTTP surface and the Playwright loader cannot
 * import app code, so it runs in a child `tsx` process pointed at the same
 * database the app uses.
 */
export async function runRetentionPurge(): Promise<{
  incomingMessages: number;
  notificationLogs: number;
}> {
  const conn = mongoConn();
  const out = execFileSync(
    'npx',
    ['tsx', path.resolve(__dirname, 'run-retention.ts')],
    {
      cwd: path.resolve(__dirname, '../..'),
      env: {
        ...process.env,
        MONGODB_URI: conn.uri,
        MONGODB_DB_NAME: conn.dbName,
      },
      encoding: 'utf8',
      timeout: 60_000,
    }
  );
  const line = out.trim().split('\n').filter(Boolean).pop() ?? '{}';
  return JSON.parse(line);
}
