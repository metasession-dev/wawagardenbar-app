/**
 * @requirement REQ-139 — seed + cleanup for item-level partial-payment and
 * Daily Report bucket specs. Documents are inserted straight into Mongo with
 * run-unique numbers and item names, so specs assert on their own content and
 * never on shop-wide totals.
 */
import { ObjectId } from 'mongodb';
import { withMongo } from './db-assertions';

export const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e3)}`;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SeedLine {
  name: string;
  quantity: number;
  unit: number;
  cat: 'food' | 'drinks';
  paid?: { at: Date; paymentId: ObjectId };
}

function itemDoc(l: SeedLine) {
  const subtotal = l.quantity * l.unit;
  return {
    menuItemId: new ObjectId(),
    name: l.name,
    quantity: l.quantity,
    price: l.unit,
    subtotal,
    portionSize: 'full',
    mainCategoryAtSale: l.cat,
    costPerUnit: Math.round(l.unit / 2),
    costBasis: 'portion',
    totalCost: Math.round(l.unit / 2) * l.quantity,
    grossProfit: subtotal - Math.round(l.unit / 2) * l.quantity,
    profitMargin: 50,
    ...(l.paid
      ? { paidAt: l.paid.at, paidViaPaymentId: l.paid.paymentId }
      : {}),
  };
}

export async function seedOrder(opts: {
  suffix: string;
  lines: SeedLine[];
  tabId?: ObjectId;
  createdAt?: Date;
  partialPayments?: unknown[];
}): Promise<{ orderId: ObjectId; orderNumber: string }> {
  const orderNumber = `E2E139-${RUN}-${opts.suffix}`;
  const items = opts.lines.map(itemDoc);
  const total = items.reduce((s, i) => s + i.subtotal, 0);
  const createdAt = opts.createdAt ?? new Date();
  const orderId = await withMongo(async (db) => {
    const r = await db.collection('orders').insertOne({
      orderNumber,
      status: 'confirmed',
      paymentStatus: 'pending',
      orderType: 'dine-in',
      ...(opts.tabId ? { tabId: opts.tabId } : {}),
      total,
      subtotal: total,
      serviceFee: 0,
      tax: 0,
      deliveryFee: 0,
      discount: 0,
      tipAmount: 0,
      totalCost: 0,
      grossProfit: 0,
      profitMargin: 0,
      operationalCosts: { delivery: 0, packaging: 0, processing: 0 },
      items,
      partialPayments: opts.partialPayments ?? [],
      estimatedWaitTime: 20,
      inventoryDeducted: false,
      statusHistory: [
        { status: 'confirmed', timestamp: createdAt, note: 'E2E test setup' },
      ],
      guestName: 'E2E REQ-139',
      guestEmail: 'e2e-req139@test.com',
      createdAt,
      updatedAt: createdAt,
    });
    return r.insertedId as ObjectId;
  });
  return { orderId, orderNumber };
}

export async function seedTab(opts: {
  suffix: string;
  total: number;
  orderIds?: ObjectId[];
  partialPayments?: unknown[];
  openedAt?: Date;
  _id?: ObjectId;
}): Promise<{ tabId: ObjectId; tabNumber: string }> {
  const tabNumber = `E2E139-TAB-${RUN}-${opts.suffix}`;
  const tabId = await withMongo(async (db) => {
    const r = await db.collection('tabs').insertOne({
      ...(opts._id ? { _id: opts._id } : {}),
      tabNumber,
      tableNumber: `E139-${opts.suffix}`,
      status: 'open',
      paymentStatus: 'pending',
      orders: opts.orderIds ?? [],
      total: opts.total,
      subtotal: opts.total,
      serviceFee: 0,
      tax: 0,
      deliveryFee: 0,
      discountTotal: 0,
      tipAmount: 0,
      openedAt: opts.openedAt ?? new Date(),
      customerEmail: 'e2e-req139@test.com',
      partialPayments: opts.partialPayments ?? [],
    });
    return r.insertedId as ObjectId;
  });
  return { tabId, tabNumber };
}

/** Removes everything this run seeded (matched by the run-unique prefix). */
export async function cleanupSeed(): Promise<void> {
  await withMongo(async (db) => {
    await db
      .collection('orders')
      .deleteMany({ orderNumber: { $regex: `^E2E139-${RUN}-` } });
    await db
      .collection('tabs')
      .deleteMany({ tabNumber: { $regex: `^E2E139-TAB-${RUN}-` } });
  });
}

export const daysAgo = (n: number): Date => new Date(Date.now() - n * DAY_MS);
