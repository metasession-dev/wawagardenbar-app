/**
 * @requirement REQ-139 — UAT fixtures for the item-level partial-payment and
 * Daily Report UAT steps that need data an admin cannot create in the UI
 * (steps 6, 9, 10, 11, 12, 14 of compliance/evidence/REQ-139/uat-test-procedure.md).
 *
 * Idempotent: removes its own records (order numbers `UAT139-…`, tab numbers
 * `UAT139-TAB-…`) and inserts them again, so it is safe to re-run. Dates are
 * relative to the moment it runs, so run it on the day of the UAT.
 *
 * Only the UAT database is ever touched: the script refuses unless the
 * database name ends in `_uat` and `--confirm-uat` is passed. Nothing is
 * copied from production; the 30 Oct 2026 tabs are synthetic stand-ins.
 *
 *   npx tsx scripts/seed-uat-req139.ts --confirm-uat           seed
 *   npx tsx scripts/seed-uat-req139.ts --confirm-uat --reset   remove only
 *   npx tsx scripts/seed-uat-req139.ts --confirm-uat --check   preflight (exit 1 if absent)
 *
 * Connection (never printed): UAT139_MONGODB_URI, else the app's own UAT user
 * in MONGODB_WAWAGARDENBAR_APP_URI from .env.uat.local with the host replaced
 * by localhost:$UAT_MONGO_PORT (default 27020), reached through
 * scripts/seed-uat-req139.sh's `kubectl port-forward svc/shared-mongo`.
 */
import { MongoClient, ObjectId } from 'mongodb';
import dotenv from 'dotenv';
import path from 'path';
import { deriveBusinessDate } from '../lib/business-date';

dotenv.config({ path: path.resolve(__dirname, '../.env.uat.local') });

const PREFIX = 'UAT139-';
const TAB_PREFIX = 'UAT139-TAB-';
const DAY_MS = 24 * 60 * 60 * 1000;
const EXPECTED_ORDERS = 7;
const EXPECTED_TABS = 5;

function resolveUri(): { uri: string; dbName: string } {
  let uri = process.env.UAT139_MONGODB_URI;
  if (!uri) {
    const app = process.env.MONGODB_WAWAGARDENBAR_APP_URI;
    if (!app)
      throw new Error(
        'Set UAT139_MONGODB_URI or MONGODB_WAWAGARDENBAR_APP_URI'
      );
    const u = new URL(app);
    u.host = `localhost:${process.env.UAT_MONGO_PORT ?? '27020'}`;
    uri = u.toString();
  }
  const dbName = new URL(uri).pathname.replace(/^\//, '');
  if (!/_uat$/.test(dbName)) {
    throw new Error(`Refusing: database "${dbName}" is not a *_uat database`);
  }
  return { uri, dbName };
}

interface Line {
  name: string;
  quantity: number;
  unit: number;
  cat: 'food' | 'drinks';
  paid?: { at: Date; paymentId: ObjectId };
}

function itemDoc(l: Line) {
  const subtotal = l.quantity * l.unit;
  const cost = Math.round(l.unit / 2);
  return {
    menuItemId: new ObjectId(),
    name: l.name,
    quantity: l.quantity,
    price: l.unit,
    subtotal,
    portionSize: 'full',
    mainCategoryAtSale: l.cat,
    costPerUnit: cost,
    costBasis: 'portion',
    totalCost: cost * l.quantity,
    grossProfit: subtotal - cost * l.quantity,
    profitMargin: 50,
    ...(l.paid
      ? { paidAt: l.paid.at, paidViaPaymentId: l.paid.paymentId }
      : {}),
  };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (!args.has('--confirm-uat'))
    throw new Error('Pass --confirm-uat to run against UAT');
  const { uri, dbName } = resolveUri();
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  await client.connect();
  const db = client.db(dbName);
  const orders = db.collection('orders');
  const tabs = db.collection('tabs');
  // The app stamps every tab, and every payment row, with its business date
  // (cutoff in force when taken); the seed does the same with UAT's cutoff.
  const cutoffDoc = await db
    .collection('systemsettings')
    .findOne({ key: 'business-day-cutoff' });
  const cutoff = (cutoffDoc?.value as string | undefined) ?? '15:00';
  const bd = (d: Date) => deriveBusinessDate(d, cutoff);

  if (args.has('--check')) {
    const o = await orders.countDocuments({
      orderNumber: { $regex: `^${PREFIX}` },
    });
    const t = await tabs.countDocuments({
      tabNumber: { $regex: `^${TAB_PREFIX}` },
    });
    await client.close();
    if (o < EXPECTED_ORDERS || t < EXPECTED_TABS) {
      console.error(
        `UAT139 fixtures absent: ${o}/${EXPECTED_ORDERS} orders, ${t}/${EXPECTED_TABS} tabs`
      );
      process.exit(1);
    }
    console.log(`UAT139 fixtures present: ${o} orders, ${t} tabs`);
    return;
  }

  const delO = await orders.deleteMany({
    orderNumber: { $regex: `^${PREFIX}` },
  });
  const delT = await tabs.deleteMany({
    tabNumber: { $regex: `^${TAB_PREFIX}` },
  });
  console.log(
    `removed ${delO.deletedCount} orders, ${delT.deletedCount} tabs (prefix ${PREFIX})`
  );
  if (args.has('--reset')) {
    await client.close();
    return;
  }

  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * DAY_MS);
  // 30 Oct 2026, 20:00 West Africa Time (UTC+1): inside the 30 Oct business day whatever the cutoff hour.
  const oct30 = new Date('2026-10-30T19:00:00.000Z');

  async function order(
    key: string,
    lines: Line[],
    opts: { tabId?: ObjectId; createdAt?: Date } = {}
  ) {
    const items = lines.map(itemDoc);
    const total = items.reduce((s, i) => s + i.subtotal, 0);
    const createdAt = opts.createdAt ?? now;
    const r = await orders.insertOne({
      orderNumber: `${PREFIX}${key}`,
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
      partialPayments: [],
      estimatedWaitTime: 20,
      inventoryDeducted: false,
      statusHistory: [
        {
          status: 'confirmed',
          timestamp: createdAt,
          note: 'UAT fixture (REQ-139)',
        },
      ],
      guestName: 'UAT REQ-139 fixture',
      guestEmail: 'uat-req139@test.invalid',
      createdAt,
      updatedAt: createdAt,
    });
    return { id: r.insertedId as ObjectId, total };
  }

  async function tab(
    key: string,
    tabId: ObjectId,
    orderIds: ObjectId[],
    total: number,
    openedAt: Date,
    partialPayments: unknown[] = []
  ) {
    const rows = (partialPayments as Array<{ paidAt: Date }>).map((r) => ({
      ...r,
      businessDate: bd(r.paidAt),
    }));
    await tabs.insertOne({
      _id: tabId,
      tabNumber: `${TAB_PREFIX}${key}`,
      tableNumber: `U139-${key}`,
      status: 'open',
      paymentStatus: 'pending',
      orders: orderIds,
      total,
      subtotal: total,
      serviceFee: 0,
      tax: 0,
      deliveryFee: 0,
      discountTotal: 0,
      tipAmount: 0,
      openedAt,
      businessDate: bd(rows[0]?.paidAt ?? openedAt),
      customerEmail: 'uat-req139@test.invalid',
      partialPayments: rows,
    });
  }

  // Step 6: a single (not on a tab) order, two items, unpaid.
  await order('SOLO', [
    { name: 'UAT139 Wine', quantity: 1, unit: 4000, cat: 'drinks' },
    { name: 'UAT139 Fish', quantity: 1, unit: 2500, cat: 'food' },
  ]);

  // Steps 9-10: tab sold yesterday, one line paid today by a partial payment.
  {
    const tabId = new ObjectId();
    const payId = new ObjectId();
    const o = await order(
      'PRIOR-YDAY',
      [
        {
          name: 'UAT139 Stout',
          quantity: 2,
          unit: 1500,
          cat: 'drinks',
          paid: { at: now, paymentId: payId },
        },
        { name: 'UAT139 Suya', quantity: 1, unit: 3000, cat: 'food' },
      ],
      { tabId, createdAt: daysAgo(1) }
    );
    await tab('PRIOR-YDAY', tabId, [o.id], o.total, daysAgo(1), [
      {
        _id: payId,
        amount: 3000,
        note: 'UAT139 prior-day payment',
        paymentType: 'cash',
        paidAt: now,
        allocation: [
          { orderId: String(o.id), lineIndex: 0, quantity: 2, amount: 3000 },
        ],
      },
    ]);
  }

  // Step 11: tab with items sold on two days; earlier-day and today's lines paid today.
  {
    const tabId = new ObjectId();
    const payId = new ObjectId();
    const early = await order(
      'MIXED-EARLY',
      [
        {
          name: 'UAT139 Lager',
          quantity: 1,
          unit: 1200,
          cat: 'drinks',
          paid: { at: now, paymentId: payId },
        },
      ],
      { tabId, createdAt: daysAgo(2) }
    );
    const today = await order(
      'MIXED-TODAY',
      [
        {
          name: 'UAT139 Gin',
          quantity: 1,
          unit: 2000,
          cat: 'drinks',
          paid: { at: now, paymentId: payId },
        },
        { name: 'UAT139 Rice', quantity: 1, unit: 2500, cat: 'food' },
      ],
      { tabId }
    );
    await tab(
      'MIXED',
      tabId,
      [early.id, today.id],
      early.total + today.total,
      daysAgo(2),
      [
        {
          _id: payId,
          amount: 3200,
          note: 'UAT139 mixed-day payment',
          paymentType: 'cash',
          paidAt: now,
          allocation: [
            {
              orderId: String(early.id),
              lineIndex: 0,
              quantity: 1,
              amount: 1200,
            },
            {
              orderId: String(today.id),
              lineIndex: 0,
              quantity: 1,
              amount: 2000,
            },
          ],
        },
      ]
    );
  }

  // Step 12: tab with a payment taken before this release (no item allocation), today.
  {
    const tabId = new ObjectId();
    const o = await order(
      'LEGACY',
      [{ name: 'UAT139 Brandy', quantity: 1, unit: 3000, cat: 'drinks' }],
      { tabId }
    );
    await tab('LEGACY', tabId, [o.id], o.total, now, [
      {
        amount: 1200,
        note: 'UAT139 legacy payment (no allocation)',
        paymentType: 'cash',
        paidAt: now,
      },
    ]);
  }

  // Step 14: synthetic 30 Oct 2026 tabs standing in for production tabs
  // WGB06682196 (26 lines, payments with no allocation) and WGB36010092 (one unpaid ₦500 drink).
  {
    const tabId = new ObjectId();
    const lines: Line[] = Array.from({ length: 26 }, (_, i) => ({
      name: `UAT139 Oct30 item ${String(i + 1).padStart(2, '0')}`,
      quantity: 1,
      unit: 500,
      cat: i % 2 ? ('food' as const) : ('drinks' as const),
    }));
    const o = await order('OCT30-A', lines, { tabId, createdAt: oct30 });
    await tab('OCT30-A', tabId, [o.id], o.total, oct30, [
      {
        amount: 5000,
        note: 'UAT139 30 Oct payment 1 (no allocation)',
        paymentType: 'cash',
        paidAt: oct30,
      },
      {
        amount: 3000,
        note: 'UAT139 30 Oct payment 2 (no allocation)',
        paymentType: 'cash',
        paidAt: new Date(oct30.getTime() + 3600000),
      },
    ]);
    const tabB = new ObjectId();
    const ob = await order(
      'OCT30-B',
      [{ name: 'UAT139 Oct30 drink', quantity: 1, unit: 500, cat: 'drinks' }],
      { tabId: tabB, createdAt: oct30 }
    );
    await tab('OCT30-B', tabB, [ob.id], ob.total, oct30);
  }

  const o = await orders.countDocuments({
    orderNumber: { $regex: `^${PREFIX}` },
  });
  const t = await tabs.countDocuments({
    tabNumber: { $regex: `^${TAB_PREFIX}` },
  });
  console.log(`seeded ${o} orders, ${t} tabs in ${dbName}`);
  await client.close();
}

main().catch((e) => {
  console.error(
    String(e?.message ?? e).replace(
      /mongodb(\+srv)?:\/\/[^@\s]*@/g,
      'mongodb://***@'
    )
  );
  process.exit(1);
});
