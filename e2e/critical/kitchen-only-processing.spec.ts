/**
 * @requirement REQ-148 - Orders are processed only on the Kitchen Display
 * @srs REQ-ORDMGT-023, REQ-KITCHEN-001, REQ-KITCHEN-010
 *
 * AC1: Dashboard > Orders and the order detail page offer no progress control.
 * AC9: the Kitchen Display keeps creation order while items are processed; a
 *      new order appears last.
 * AC11: a sit-in order's free-text table label shows on the Kitchen Display and
 *      Dashboard > Orders through the flow.
 *
 * AC2 (the server refuses a progress status outside the Kitchen Display) has no
 * UI to drive: it is covered by
 * __tests__/actions/order-status-processing-guard-req148.test.ts, recorded in
 * the test-execution summary.
 */
import { test, expect, type Page } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo } from '../helpers/db-assertions';
import { pressKitchenStep } from '../helpers/kitchen-steps';
import {
  cleanupSeededCustomer,
  seedVerifiedCustomer,
  type SeededCustomerForSession,
} from '../helpers/customer-auth';
import {
  cleanupMenuItem,
  cleanupOrderAndAlerts,
  seedPricedMenuItem,
} from '../helpers/customer-order-seed';
import {
  createStaff,
  deleteStaff,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import { seedKitchenOrder } from '../helpers/staff-alert-seed';
import { seedOrder } from '../helpers/order-tracking-seed';

test.describe.configure({ timeout: 120_000 });

let customer: SeededCustomerForSession;
let itemId: string;
let member: ThrowawayStaff;
const orders: ObjectId[] = [];

test.beforeAll(async () => {
  customer = await seedVerifiedCustomer();
  itemId = await seedPricedMenuItem(4000);
  member = await createStaff('konly', ['kitchen', 'csr', 'admin']);
});
test.afterAll(async () => {
  for (const id of orders) await cleanupOrderAndAlerts(id);
  await deleteStaff(member.id);
  await cleanupMenuItem(itemId);
  await cleanupSeededCustomer(customer);
});

const card = (page: Page, n: string) =>
  page
    .getByRole('heading', { name: n, exact: true })
    .locator('xpath=ancestor::div[contains(@class,"border-2")][1]');
const status = (id: ObjectId) =>
  withMongo<string>(
    async (db) => (await db.collection('orders').findOne({ _id: id }))!.status
  );
const PROGRESS =
  /Start Preparing|Mark Ready|Complete Order|Out for delivery|Mark Delivered|Delivered|Mark as/i;

test.describe('[REQ-148] kitchen-only processing', () => {
  test('[REQ-148][AC1] the Orders page and the order detail page offer no progress control for confirmed, preparing and ready orders', async ({
    browser,
  }) => {
    tagTest('REQ-148', 1);
    const placed: Array<{ _id: ObjectId; orderNumber: string }> = [];
    for (const s of ['confirmed', 'preparing', 'ready']) {
      const o = await seedKitchenOrder({
        userId: customer._id,
        itemId,
        status: s,
      });
      orders.push(o._id);
      placed.push(o);
    }
    const { context, page } = await loginAsStaff(browser, member);
    try {
      await page.goto('/dashboard/orders');
      for (const o of placed) {
        const oc = page.locator(`[data-order-number="${o.orderNumber}"]`);
        await expect(oc).toBeVisible({ timeout: 30_000 });
        await expect(oc.getByRole('button', { name: PROGRESS })).toHaveCount(0);
      }
      await evidenceShot(
        page,
        'REQ-148',
        1,
        'orders-page-no-progress-controls'
      );

      for (const o of placed) {
        await page.goto(`/dashboard/orders/${o._id}`);
        await expect(
          page.getByRole('heading', { name: new RegExp(o.orderNumber) }).first()
        ).toBeVisible({ timeout: 30_000 });
        await expect(page.getByRole('button', { name: PROGRESS })).toHaveCount(
          0
        );
        // Non-processing actions stay (Cancel is for unpaid orders only).
        await expect(
          page.getByRole('button', { name: /Print Receipt/ })
        ).toBeVisible();
      }
      await evidenceShot(
        page,
        'REQ-148',
        1,
        'order-detail-no-progress-controls'
      );
    } finally {
      await context.close();
    }
  });

  test('[REQ-148][AC9] cards keep creation order while items are processed, and a new order appears last', async ({
    browser,
  }) => {
    tagTest('REQ-148', 9);
    const seeded: Array<{ _id: ObjectId; orderNumber: string }> = [];
    for (let i = 0; i < 3; i++) {
      const o = await seedKitchenOrder({
        userId: customer._id,
        itemId,
        itemCount: 1,
      });
      orders.push(o._id);
      seeded.push(o);
      // distinct, increasing creation times
      await withMongo((db) =>
        db.collection('orders').updateOne(
          { _id: o._id },
          {
            $set: {
              createdAt: new Date(Date.now() - (30 - i * 10) * 60_000),
            },
          }
        )
      );
    }
    const mine = new Set(seeded.map((o) => o.orderNumber));
    const order = async (page: Page) =>
      (await page.getByRole('heading').allTextContents())
        .map((t) => t.trim())
        .filter((t) => mine.has(t));
    const { context, page } = await loginAsStaff(browser, member);
    try {
      await page.goto('/dashboard/kitchen-display');
      await expect(card(page, seeded[2].orderNumber)).toBeVisible({
        timeout: 30_000,
      });
      const expected = seeded.map((o) => o.orderNumber);
      expect(await order(page)).toEqual(expected);

      // Start the newest, ready the middle: nobody moves.
      await pressKitchenStep(
        card(page, seeded[2].orderNumber),
        'Start Preparing'
      );
      await expect
        .poll(() => status(seeded[2]._id), { timeout: 20_000 })
        .toBe('preparing');
      await pressKitchenStep(
        card(page, seeded[1].orderNumber),
        'Start Preparing'
      );
      await expect
        .poll(() => status(seeded[1]._id), { timeout: 20_000 })
        .toBe('preparing');
      await pressKitchenStep(card(page, seeded[1].orderNumber), 'Mark Ready');
      await expect
        .poll(() => status(seeded[1]._id), { timeout: 20_000 })
        .toBe('ready');
      expect(await order(page)).toEqual(expected);
      await evidenceShot(page, 'REQ-148', 9, 'creation-order-kept');

      // A brand new order is appended last.
      const fresh = await seedKitchenOrder({
        userId: customer._id,
        itemId,
        itemCount: 1,
      });
      orders.push(fresh._id);
      mine.add(fresh.orderNumber);
      await page.reload();
      await expect(card(page, fresh.orderNumber)).toBeVisible({
        timeout: 30_000,
      });
      expect(await order(page)).toEqual([...expected, fresh.orderNumber]);

      // Completing the last item removes the card; the others stay in place.
      await pressKitchenStep(
        card(page, seeded[1].orderNumber),
        'Complete Order'
      );
      await expect(card(page, seeded[1].orderNumber)).toHaveCount(0, {
        timeout: 20_000,
      });
      expect(await order(page)).toEqual([
        seeded[0].orderNumber,
        seeded[2].orderNumber,
        fresh.orderNumber,
      ]);
    } finally {
      await context.close();
    }
  });

  test('[REQ-148][AC11] a sit-in order with a free-text table keeps its table label on the Kitchen Display and Orders page through processing', async ({
    browser,
  }) => {
    tagTest('REQ-148', 11);
    const o = await seedOrder({
      userId: customer._id,
      itemId,
      orderType: 'dine-in',
      tableNumber: 'Patio 3',
      status: 'confirmed',
    });
    orders.push(o._id);
    const { context, page } = await loginAsStaff(browser, member);
    try {
      await page.goto('/dashboard/kitchen-display');
      const c = card(page, o.orderNumber);
      await expect(c).toBeVisible({ timeout: 30_000 });
      await expect(c).toContainText('Patio 3');
      await pressKitchenStep(c, 'Start Preparing');
      await expect
        .poll(() => status(o._id), { timeout: 20_000 })
        .toBe('preparing');
      await expect(c).toContainText('Patio 3');
      await evidenceShot(page, 'REQ-148', 11, 'table-label-kitchen-display');

      await page.goto('/dashboard/orders');
      const oc = page.locator(`[data-order-number="${o.orderNumber}"]`);
      await expect(oc).toBeVisible({ timeout: 30_000 });
      await expect(oc).toContainText('Patio 3');
    } finally {
      await context.close();
    }
  });
});
