/**
 * @requirement REQ-143 - A staff alert is cleared when its order is processed
 * @srs REQ-DASH-010, REQ-DASH-003, REQ-ORDMGT-001
 *
 * Processing an order from any staff surface acknowledges its alert for every
 * role; a rejected change leaves it open; the escalation job clears alerts of
 * orders moved by routes that are not staff actions; an order already past
 * "confirmed" raises no alert. One worker, in order: alerts are shared.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo } from '../helpers/db-assertions';
import {
  cleanupSeededCustomer,
  seedVerifiedCustomer,
  type SeededCustomerForSession,
} from '../helpers/customer-auth';
import {
  cleanupMenuItem,
  cleanupOrderAndAlerts,
  seedPricedMenuItem,
  seedUnpaidOrder,
} from '../helpers/customer-order-seed';
import {
  createStaff,
  deleteStaff,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import {
  ensurePaystackSecret,
  payViaPaystackWebhook,
} from '../helpers/customer-journey';
import {
  alertsForRef,
  installAudioProbe,
  ringState,
  seedKitchenOrder,
} from '../helpers/staff-alert-seed';

test.describe.configure({ timeout: 240_000, mode: 'serial' });

let customer: SeededCustomerForSession;
let itemId: string;
const staff: ThrowawayStaff[] = [];
const orders: ObjectId[] = [];

test.beforeAll(async () => {
  customer = await seedVerifiedCustomer();
  itemId = await seedPricedMenuItem(5000);
});
test.afterAll(async () => {
  for (const id of orders) await cleanupOrderAndAlerts(id);
  await deleteStaff(...staff.map((s) => s.id));
  await cleanupMenuItem(itemId);
  await cleanupSeededCustomer(customer);
});
test.beforeEach(async () => {
  await withMongo((db) =>
    db
      .collection('staffnotifications')
      .updateMany(
        { acknowledgedAt: null },
        { $set: { acknowledgedAt: new Date(), acknowledgedBy: 'e2e-reset' } }
      )
  );
});

async function member(browser: Browser, roles: ThrowawayStaff['roles']) {
  const m = await createStaff('clear', roles);
  staff.push(m);
  const s = await loginAsStaff(browser, m);
  await installAudioProbe(s.context);
  return { m, ...s };
}

async function order(
  opts: Parameters<typeof seedKitchenOrder>[0] extends infer T
    ? Partial<T>
    : never = {}
) {
  const o = await seedKitchenOrder({
    userId: customer._id,
    itemId,
    alert: true,
    ...opts,
  } as Parameters<typeof seedKitchenOrder>[0]);
  orders.push(o._id);
  return o;
}

const open = async (refId: string) =>
  (await alertsForRef(refId)).filter((a) => a.acknowledgedAt == null).length;

function kdsCard(page: Page, orderNumber: string) {
  return page
    .getByRole('heading', { name: orderNumber, exact: true })
    .locator('xpath=ancestor::div[contains(@class,"border-2")][1]');
}

test.describe('[REQ-143] alert cleared on process', () => {
  test('[REQ-143][AC11] Start Preparing on the Kitchen Display clears the alert for kitchen and csr, acknowledged by the kitchen user', async ({
    browser,
  }) => {
    tagTest('REQ-143', 11);
    const o = await order();
    const k = await member(browser, ['kitchen']);
    const c = await member(browser, ['csr']);
    try {
      await k.page.goto('/dashboard/kitchen-display');
      await c.page.goto('/dashboard/orders');
      await expect
        .poll(() => ringState(k.page), { timeout: 40_000 })
        .toBe('ringing');
      await expect
        .poll(() => ringState(c.page), { timeout: 40_000 })
        .toBe('ringing');
      await evidenceShot(k.page, 'REQ-143', 11, 'ringing-before-start');

      await kdsCard(k.page, o.orderNumber)
        .getByRole('button', { name: 'Start Preparing' })
        .click();
      await expect
        .poll(() => open(o._id.toString()), { timeout: 15_000 })
        .toBe(0);
      const [alert] = await alertsForRef(o._id.toString());
      expect(alert.acknowledgedBy).toBe(k.m.id);
      await expect
        .poll(() => ringState(k.page), { timeout: 20_000 })
        .toBe('idle');
      await expect
        .poll(() => ringState(c.page), { timeout: 20_000 })
        .toBe('idle');
      await evidenceShot(k.page, 'REQ-143', 11, 'idle-after-start');
    } finally {
      await k.context.close();
      await c.context.close();
    }
  });

  test('[REQ-143][AC11][AC13] a csr processing the order from the orders page clears the alert; the order card buttons are unchanged', async ({
    browser,
  }) => {
    tagTest('REQ-143', [11, 13]);
    const o = await order();
    const c = await member(browser, ['csr']);
    try {
      await c.page.goto('/dashboard/orders');
      const card = c.page.locator(`[data-order-number="${o.orderNumber}"]`);
      await card.getByRole('button', { name: 'Start Preparing' }).click();
      await expect
        .poll(() => open(o._id.toString()), { timeout: 15_000 })
        .toBe(0);
      await expect(
        card.getByRole('button', { name: 'Mark Ready' })
      ).toBeVisible({
        timeout: 15_000,
      });
      await evidenceShot(c.page, 'REQ-143', 13, 'orders-page-unchanged');
    } finally {
      await c.context.close();
    }
  });

  test('[REQ-143][AC11] an admin (not an alert recipient) cancelling an unpaid order through the cancel dialog clears its alert', async ({
    browser,
  }) => {
    tagTest('REQ-143', 11);
    const o = await order({ paid: false, status: 'pending' });
    const a = await member(browser, ['admin']);
    try {
      await a.page.goto(`/dashboard/orders/${o._id}`);
      await a.page
        .getByRole('button', { name: 'Cancel Order' })
        .first()
        .click();
      const dialog = a.page.getByRole('dialog');
      await dialog.locator('#reason').fill('E2E cancel');
      await dialog.getByRole('button', { name: 'Cancel Order' }).click();
      await expect
        .poll(() => open(o._id.toString()), { timeout: 20_000 })
        .toBe(0);
      const [alert] = await alertsForRef(o._id.toString());
      expect(alert.acknowledgedBy).toBe(a.m.id);
    } finally {
      await a.context.close();
    }
  });

  test('[REQ-143][AC11] a batch status change clears both alerts, and a batch cancel clears both', async ({
    browser,
  }) => {
    tagTest('REQ-143', 11);
    const one = await order();
    const two = await order();
    const three = await order({
      paid: false,
      status: 'pending',
      origin: 'staff', // customer orders are hidden from the queue until paid
    });
    const four = await order({
      paid: false,
      status: 'pending',
      origin: 'staff', // customer orders are hidden from the queue until paid
    });
    const c = await member(browser, ['csr', 'manager']);
    try {
      await c.page.goto('/dashboard/orders');
      const pick = async (n: string) =>
        c.page
          .locator(`[data-order-number="${n}"]`)
          .getByRole('checkbox')
          .first()
          .click();
      const bar = c.page
        .locator('div.bg-primary')
        .filter({ hasText: 'selected' });

      await pick(one.orderNumber);
      await pick(two.orderNumber);
      await bar.getByRole('button', { name: 'Start Preparing' }).click();
      await expect
        .poll(() => open(one._id.toString()), { timeout: 20_000 })
        .toBe(0);
      await expect
        .poll(() => open(two._id.toString()), { timeout: 20_000 })
        .toBe(0);

      await c.page.reload();
      await pick(three.orderNumber);
      await pick(four.orderNumber);
      await bar.getByRole('button').nth(3).click(); // the "more actions" menu
      await c.page.getByRole('menuitem', { name: 'Cancel Selected' }).click();
      await c.page
        .getByRole('dialog')
        .locator('#reason')
        .fill('E2E batch cancel');
      await c.page
        .getByRole('dialog')
        .getByRole('button', { name: /cancel orders|confirm/i })
        .last()
        .click();
      await expect
        .poll(() => open(three._id.toString()), { timeout: 20_000 })
        .toBe(0);
      await expect
        .poll(() => open(four._id.toString()), { timeout: 20_000 })
        .toBe(0);
    } finally {
      await c.context.close();
    }
  });

  test('[REQ-143][AC11][REQ-144][AC9] starting the first item per item on the Kitchen Display clears the alert (REQ-144 trace)', async ({
    browser,
  }) => {
    tagTest('REQ-143', 11);
    tagTest('REQ-144', 9);
    const o = await order();
    const k = await member(browser, ['kitchen']);
    try {
      await k.page.goto('/dashboard/kitchen-display');
      const card = kdsCard(k.page, o.orderNumber);
      await card.getByTestId('kitchen-item-select-0').check();
      await card.getByTestId('kitchen-items-start').click();
      await expect
        .poll(() => open(o._id.toString()), { timeout: 15_000 })
        .toBe(0);
    } finally {
      await k.context.close();
    }
  });

  test('[REQ-143][AC11] a rejected status change leaves the alert open', async ({
    browser,
  }) => {
    tagTest('REQ-143', 11);
    const o = await order();
    const c = await member(browser, ['csr']);
    try {
      await c.page.goto('/dashboard/orders');
      const card = c.page.locator(`[data-order-number="${o.orderNumber}"]`);
      await expect(
        card.getByRole('button', { name: 'Start Preparing' })
      ).toBeVisible();
      // Someone else completes it first: the stale button's request is refused.
      await withMongo((db) =>
        db
          .collection('orders')
          .updateOne({ _id: o._id }, { $set: { status: 'completed' } })
      );
      await card.getByRole('button', { name: 'Start Preparing' }).click();
      await c.page.waitForTimeout(3000);
      expect(await open(o._id.toString())).toBe(1);
    } finally {
      await c.context.close();
    }
  });

  test('[REQ-143][AC12] the escalation job clears the alert of an order cancelled by another route, with no escalation', async () => {
    tagTest('REQ-143', 12);
    test.setTimeout(240_000);
    const o = await order();
    // The customer-cancel / expiry routes write the status directly.
    await withMongo((db) =>
      db
        .collection('orders')
        .updateOne({ _id: o._id }, { $set: { status: 'cancelled' } })
    );
    await expect
      .poll(
        async () => (await alertsForRef(o._id.toString()))[0]?.acknowledgedBy,
        {
          timeout: 180_000,
          intervals: [5_000],
        }
      )
      .toBe('system:order-processed');
    const [alert] = await alertsForRef(o._id.toString());
    expect(alert.escalationLevel).toBe(0);
  });

  test('[REQ-143][AC10] paying an order already preparing raises no alert; a pending one does', async () => {
    tagTest('REQ-143', 10);
    const paystack = await ensurePaystackSecret();
    try {
      const started = await seedUnpaidOrder({ userId: customer._id, itemId });
      orders.push(started._id);
      await withMongo((db) =>
        db
          .collection('orders')
          .updateOne({ _id: started._id }, { $set: { status: 'preparing' } })
      );
      expect(
        (await payViaPaystackWebhook(started, paystack.secret)).status
      ).toBe(200);
      expect(await alertsForRef(started._id.toString())).toHaveLength(0);

      const fresh = await seedUnpaidOrder({ userId: customer._id, itemId });
      orders.push(fresh._id);
      expect((await payViaPaystackWebhook(fresh, paystack.secret)).status).toBe(
        200
      );
      expect(await alertsForRef(fresh._id.toString())).toHaveLength(1);
    } finally {
      await paystack.restore();
    }
  });
});
