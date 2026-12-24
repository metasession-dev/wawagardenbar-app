/**
 * @requirement REQ-132 — Completing an order keeps an existing payment record (#1118)
 * @srs REQ-ORDMGT-017
 *
 * "Complete Order" used to mark any order that was not `paid` as a new cash
 * payment, which overwrote the payment status, method, reference, paid time
 * and business date of a partially refunded (or refunded, or written-off)
 * order. AC1/AC4: the payment fields and the original business date stay as
 * they were. AC2: an order with no payment (pending) is still marked cash.
 *
 * US-B6.1, US-B6.2. The orders are seeded straight into Mongo as tiny,
 * non-tab pickup orders so no report moves, and everything created is removed
 * in afterAll (orders, refunds, audit rows, alerts).
 */
import { expect, test, type Page } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { pressKitchenStep, kitchenCard } from '../helpers/kitchen-steps';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo, pollForDoc } from '../helpers/db-assertions';
import { superAdminTest, isAuthenticated } from '../kitchen/helpers';

const PAID_AT = new Date('2026-10-01T10:00:00.000Z');
const PAID_DAY = new Date('2026-10-01T00:00:00.000Z');
const created: { orders: ObjectId[]; refunds: ObjectId[] } = {
  orders: [],
  refunds: [],
};
let seq = 0;

async function seedOrder(opts: {
  paymentStatus: string;
  withPayment: boolean;
}): Promise<{ id: ObjectId; orderNumber: string }> {
  seq += 1;
  const now = new Date();
  const orderNumber = `E2E132-${Date.now().toString(36)}${seq}`.toUpperCase();
  const id = await withMongo(async (db) => {
    const r = await db.collection('orders').insertOne({
      orderNumber,
      orderType: 'pickup',
      // REQ-148: completion happens on the Kitchen Display, whose queue lists
      // staff orders whatever their payment status (REQ-123 gate).
      origin: 'staff',
      status: 'ready',
      paymentStatus: opts.paymentStatus,
      ...(opts.withPayment
        ? {
            paymentMethod: 'card',
            paymentReference: `PAYSTACK-E2E132-${seq}`,
            paidAt: PAID_AT,
            businessDate: PAID_DAY,
          }
        : {}),
      items: [
        {
          menuItemId: new ObjectId(),
          name: 'E2E132 Item',
          quantity: 1,
          price: 1,
          subtotal: 1,
          customizations: [],
        },
      ],
      subtotal: 1,
      total: 1,
      estimatedWaitTime: 15,
      inventoryDeducted: true,
      createdAt: now,
      updatedAt: now,
    });
    return r.insertedId as ObjectId;
  });
  created.orders.push(id);
  return { id, orderNumber };
}

async function seedProcessedRefund(order: {
  id: ObjectId;
  orderNumber: string;
}): Promise<ObjectId> {
  const now = new Date();
  const id = await withMongo(async (db) => {
    const r = await db.collection('refunds').insertOne({
      orderId: order.id,
      orderNumber: order.orderNumber,
      amountKobo: 50,
      type: 'partial',
      status: 'processed',
      source: 'staff',
      requestedBy: null,
      approvedBy: null,
      reason: 'e2e132 refund',
      processedAt: PAID_AT,
      supportTicketId: null,
      createdAt: now,
      updatedAt: now,
    });
    return r.insertedId as ObjectId;
  });
  created.refunds.push(id);
  return id;
}

async function readOrder(id: ObjectId): Promise<any> {
  return withMongo((db) => db.collection('orders').findOne({ _id: id }));
}

async function requireSuperAdmin(
  page: Page,
  testInfo: { skip: (condition: boolean, reason: string) => void }
): Promise<void> {
  if (!(await isAuthenticated(page))) {
    if (process.env.CI) throw new Error('Expected a super-admin session');
    testInfo.skip(true, 'super-admin auth missing (local only)');
  }
}

/** Complete a seeded order that carries a payment fact; assert nothing about it changed. */
async function completeAndCheck(page: Page, status: string): Promise<void> {
  const order = await seedOrder({ paymentStatus: status, withPayment: true });
  const refundId = await seedProcessedRefund(order);

  // REQ-148: the order is completed on the Kitchen Display (Select all +
  // Complete selected); the order page no longer has a Complete Order button.
  await page.goto('/dashboard/kitchen-display');
  const kc = kitchenCard(page, order.orderNumber);
  await expect(kc).toBeVisible({ timeout: 30_000 });
  if (status === 'partially_refunded') {
    await evidenceShot(page, 'REQ-132', 1, 'partially-refunded-before');
  }
  await pressKitchenStep(kc, 'Complete Order');

  await pollForDoc(
    'orders',
    { _id: order.id, status: 'completed' },
    { timeoutMs: 20_000 }
  );
  const after = await readOrder(order.id);
  expect(after.status).toBe('completed');
  expect(after.paymentStatus).toBe(status);
  expect(after.paymentMethod).toBe('card');
  expect(after.paymentReference).toMatch(/^PAYSTACK-E2E132-/);
  expect(after.paidAt).toEqual(PAID_AT);
  // The sale stays on its original business day (AC4).
  expect(after.businessDate).toEqual(PAID_DAY);

  // The refund ledger row is untouched.
  const refund: any = await withMongo((db) =>
    db.collection('refunds').findOne({ _id: refundId })
  );
  expect(refund.status).toBe('processed');
  expect(refund.amountKobo).toBe(50);

  if (status === 'partially_refunded') {
    await page.goto(`/dashboard/orders/${order.id}`);
    // The page shows the kitchen status completed and the payment status
    // still partially_refunded.
    await expect(
      page.getByText('completed', { exact: true }).first()
    ).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(status, { exact: true }).first()).toBeVisible();
    await evidenceShot(page, 'REQ-132', 1, 'partially-refunded-after');
  }
}

test.describe('[REQ-132] completing an order keeps its payment record', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  test.afterAll(async () => {
    await withMongo(async (db) => {
      const ids = created.orders;
      const idStrings = ids.map((i) => String(i));
      await db.collection('refunds').deleteMany({
        $or: [{ _id: { $in: created.refunds } }, { orderId: { $in: ids } }],
      });
      await db.collection('orders').deleteMany({ _id: { $in: ids } });
      await db
        .collection('auditlogs')
        .deleteMany({ resourceId: { $in: idStrings } });
      await db
        .collection('staffnotifications')
        .deleteMany({ refId: { $in: idStrings } });
    });
  });

  superAdminTest(
    '[REQ-132][AC1][AC4] US-B6.1: completing a partially refunded order keeps its payment status, method, reference, paid time and business date',
    async ({ page }, testInfo) => {
      tagTest('REQ-132', [1, 4]);
      await requireSuperAdmin(page, testInfo);
      await completeAndCheck(page, 'partially_refunded');
    }
  );

  superAdminTest(
    '[REQ-132][AC1][AC4] US-B6.1: completing a refunded order keeps its payment status, method, reference, paid time and business date',
    async ({ page }, testInfo) => {
      tagTest('REQ-132', [1, 4]);
      await requireSuperAdmin(page, testInfo);
      await completeAndCheck(page, 'refunded');
    }
  );

  superAdminTest(
    '[REQ-132][AC1][AC4] US-B6.1: completing a written-off order keeps its payment status, method, reference, paid time and business date',
    async ({ page }, testInfo) => {
      tagTest('REQ-132', [1, 4]);
      await requireSuperAdmin(page, testInfo);
      await completeAndCheck(page, 'written-off');
    }
  );

  superAdminTest(
    '[REQ-132][AC2] US-B6.2: completing a pending order with no payment still marks it paid in cash',
    async ({ page }, testInfo) => {
      tagTest('REQ-132', 2);
      await requireSuperAdmin(page, testInfo);
      const order = await seedOrder({
        paymentStatus: 'pending',
        withPayment: false,
      });

      await page.goto('/dashboard/kitchen-display');
      const kc = kitchenCard(page, order.orderNumber);
      await expect(kc).toBeVisible({ timeout: 30_000 });
      await pressKitchenStep(kc, 'Complete Order');

      await pollForDoc(
        'orders',
        { _id: order.id, status: 'completed' },
        { timeoutMs: 20_000 }
      );
      const after = await readOrder(order.id);
      expect(after.paymentStatus).toBe('paid');
      expect(after.paymentMethod).toBe('cash');
      expect(after.paymentReference).toMatch(/^CASH-\d+$/);
      expect(after.paidAt).toBeTruthy();
      expect(after.businessDate).toBeTruthy();
      await page.reload();
      await evidenceShot(page, 'REQ-132', 2, 'pending-marked-cash');
    }
  );
});
