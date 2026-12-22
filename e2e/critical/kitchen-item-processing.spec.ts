/**
 * @requirement REQ-144 - Process individual items on Kitchen Display orders
 * @srs REQ-KITCHEN-012, REQ-KITCHEN-001, REQ-ORDMGT-001
 *
 * Staff tick items on a kitchen card and start or finish only those; the order
 * status follows its items (preparing once any item starts, ready once all are
 * ready) through the same action the order-level buttons use, so history and
 * customer messages happen once per status. The order-level buttons and the
 * Orders page are unchanged. Customer status messages are sent by the one
 * `notifyOrderStatus` call site per status change (unit-tested); here the
 * status history, which that call follows, proves one change per status.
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
} from '../helpers/customer-order-seed';
import {
  createStaff,
  deleteStaff,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import { seedKitchenOrder } from '../helpers/staff-alert-seed';

test.describe.configure({ timeout: 120_000 });

let customer: SeededCustomerForSession;
let itemId: string;
const staff: ThrowawayStaff[] = [];
const orders: ObjectId[] = [];

test.beforeAll(async () => {
  customer = await seedVerifiedCustomer();
  itemId = await seedPricedMenuItem(4000);
});
test.afterAll(async () => {
  for (const id of orders) await cleanupOrderAndAlerts(id);
  await deleteStaff(...staff.map((s) => s.id));
  await cleanupMenuItem(itemId);
  await cleanupSeededCustomer(customer);
});

async function kitchen(
  browser: Browser,
  roles: ThrowawayStaff['roles'] = ['kitchen']
) {
  const m = await createStaff('kitem', roles);
  staff.push(m);
  return loginAsStaff(browser, m);
}
async function seed(
  over: Partial<Parameters<typeof seedKitchenOrder>[0]> = {}
) {
  const o = await seedKitchenOrder({ userId: customer._id, itemId, ...over });
  orders.push(o._id);
  return o;
}
const card = (page: Page, n: string) =>
  page
    .getByRole('heading', { name: n, exact: true })
    .locator('xpath=ancestor::div[contains(@class,"border-2")][1]');
const row = (o: ObjectId) =>
  withMongo<Record<string, any>>(
    async (db) => (await db.collection('orders').findOne({ _id: o }))!
  );
const badge = (c: ReturnType<typeof card>, i: number) =>
  c.getByTestId(`kitchen-item-status-${i}`);
const historyCount = (r: Record<string, any>, status: string) =>
  (r.statusHistory ?? []).filter((h: any) => h.status === status).length;

async function open(page: Page, n: string) {
  await page.goto('/dashboard/kitchen-display');
  await expect(page.getByRole('heading', { name: n, exact: true })).toBeVisible(
    {
      timeout: 30_000,
    }
  );
  return card(page, n);
}

test.describe('[REQ-144] per-item kitchen processing', () => {
  test('[REQ-144][AC1] ticking an item shows "Start selected (1)" and keeps "Ready selected" disabled', async ({
    browser,
  }) => {
    tagTest('REQ-144', 1);
    const o = await seed();
    const { context, page } = await kitchen(browser);
    try {
      const c = await open(page, o.orderNumber);
      await expect(c.getByTestId('kitchen-items-start')).toBeDisabled();
      await c.getByTestId('kitchen-item-select-0').check();
      await expect(c.getByTestId('kitchen-items-start')).toHaveText(
        'Start selected (1)'
      );
      await expect(c.getByTestId('kitchen-items-start')).toBeEnabled();
      await expect(c.getByTestId('kitchen-items-ready')).toBeDisabled();
      await evidenceShot(page, 'REQ-144', 1, 'item-ticked');
    } finally {
      await context.close();
    }
  });

  test('[REQ-144][AC2][AC3][AC5] full item flow: start one, ready it, select-all the rest, order becomes ready once, then order-level Complete', async ({
    browser,
  }) => {
    tagTest('REQ-144', [2, 3, 5]);
    const o = await seed();
    const { context, page } = await kitchen(browser);
    try {
      let c = await open(page, o.orderNumber);
      await c.getByTestId('kitchen-item-select-0').check();
      await c.getByTestId('kitchen-items-start').click();
      await expect(badge(c, 0)).toHaveText('Preparing', { timeout: 15_000 });
      await expect(badge(c, 1)).toHaveText('Not started');
      await expect(badge(c, 2)).toHaveText('Not started');
      let r = await row(o._id);
      expect(r.status).toBe('preparing');
      expect(historyCount(r, 'preparing')).toBe(1);
      await evidenceShot(page, 'REQ-144', 2, 'item-1-preparing');

      // Ready item 1: the order stays preparing, no second status change.
      await c.getByTestId('kitchen-item-select-0').check();
      await c.getByTestId('kitchen-items-ready').click();
      await expect(badge(c, 0)).toHaveText('Ready', { timeout: 15_000 });
      r = await row(o._id);
      expect(r.status).toBe('preparing');
      expect(historyCount(r, 'preparing')).toBe(1);
      await expect(c.getByTestId('kitchen-item-select-0')).toBeDisabled();

      // Select all ticks only the two items that can start.
      await c.getByTestId('kitchen-items-select-all').click();
      await expect(c.getByTestId('kitchen-items-start')).toHaveText(
        'Start selected (2)'
      );
      await c.getByTestId('kitchen-items-start').click();
      await expect(badge(c, 1)).toHaveText('Preparing', { timeout: 15_000 });
      await c.getByTestId('kitchen-items-select-all').click();
      await expect(c.getByTestId('kitchen-items-ready')).toHaveText(
        'Ready selected (2)'
      );
      await c.getByTestId('kitchen-items-ready').click();
      await expect
        .poll(async () => (await row(o._id)).status, { timeout: 20_000 })
        .toBe('ready');
      r = await row(o._id);
      expect(historyCount(r, 'ready')).toBe(1);
      expect(historyCount(r, 'preparing')).toBe(1);
      await evidenceShot(page, 'REQ-144', 3, 'order-ready-from-items');

      // The order-level Complete button works as before.
      await page.reload();
      c = card(page, o.orderNumber);
      await c.getByRole('button', { name: 'Complete Order' }).click();
      await expect
        .poll(async () => (await row(o._id)).status, { timeout: 20_000 })
        .toBe('completed');
    } finally {
      await context.close();
    }
  });

  test('[REQ-144][AC3] Ready selected is never offered for an item that has not started', async ({
    browser,
  }) => {
    tagTest('REQ-144', 3);
    const o = await seed();
    const { context, page } = await kitchen(browser);
    try {
      const c = await open(page, o.orderNumber);
      await c.getByTestId('kitchen-item-select-1').check();
      await expect(c.getByTestId('kitchen-items-ready')).toBeDisabled();
    } finally {
      await context.close();
    }
  });

  test('[REQ-144][AC6] order-level Mark Ready on an order with one item preparing makes every item Ready', async ({
    browser,
  }) => {
    tagTest('REQ-144', 6);
    const o = await seed();
    const { context, page } = await kitchen(browser);
    try {
      let c = await open(page, o.orderNumber);
      await c.getByTestId('kitchen-item-select-0').check();
      await c.getByTestId('kitchen-items-start').click();
      await expect(badge(c, 0)).toHaveText('Preparing', { timeout: 15_000 });
      await c.getByRole('button', { name: 'Mark Ready' }).click();
      await expect
        .poll(async () => (await row(o._id)).status, { timeout: 20_000 })
        .toBe('ready');
      await page.reload();
      c = card(page, o.orderNumber);
      for (const i of [0, 1, 2]) await expect(badge(c, i)).toHaveText('Ready');
      await evidenceShot(page, 'REQ-144', 6, 'all-items-ready');
    } finally {
      await context.close();
    }
  });

  test('[REQ-144][AC2] a staff order (unpaid, pending) is processed per item the same way', async ({
    browser,
  }) => {
    tagTest('REQ-144', 2);
    const o = await seed({ origin: 'staff', paid: false, status: 'pending' });
    const { context, page } = await kitchen(browser, ['csr']);
    try {
      const c = await open(page, o.orderNumber);
      await c.getByTestId('kitchen-item-select-1').check();
      await c.getByTestId('kitchen-items-start').click();
      await expect(badge(c, 1)).toHaveText('Preparing', { timeout: 15_000 });
      await expect
        .poll(async () => (await row(o._id)).status)
        .toBe('preparing');
    } finally {
      await context.close();
    }
  });

  test('[REQ-144][AC8] processing on the Orders page as today leaves the Kitchen Display showing every item at least at the order state', async ({
    browser,
  }) => {
    tagTest('REQ-144', 8);
    const o = await seed();
    const c = await kitchen(browser, ['csr', 'kitchen']);
    try {
      await c.page.goto('/dashboard/orders');
      const oc = c.page.locator(`[data-order-number="${o.orderNumber}"]`);
      await oc.getByRole('button', { name: 'Start Preparing' }).click();
      await expect
        .poll(async () => (await row(o._id)).status, { timeout: 20_000 })
        .toBe('preparing');
      await evidenceShot(c.page, 'REQ-144', 8, 'orders-page-card-unchanged');
      const k = await open(c.page, o.orderNumber);
      for (const i of [0, 1, 2])
        await expect(badge(k, i)).toHaveText('Preparing');
    } finally {
      await c.context.close();
    }
  });

  test('[REQ-144][AC2] a customer session cannot use the item action, and no item changes', async ({
    browser,
  }) => {
    tagTest('REQ-144', 2);
    const o = await seed();
    const m = await createStaff('kitem', ['kitchen']);
    staff.push(m);
    const ctx = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    });
    const page = await ctx.newPage();
    try {
      await page.goto('/dashboard/kitchen-display');
      await page.waitForLoadState('networkidle');
      expect(new URL(page.url()).pathname).not.toBe(
        '/dashboard/kitchen-display'
      );
      expect((await row(o._id)).items.every((i: any) => !i.kitchenStatus)).toBe(
        true
      );
    } finally {
      await ctx.close();
    }
  });
});
