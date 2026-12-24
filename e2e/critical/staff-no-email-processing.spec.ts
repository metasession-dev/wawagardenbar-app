/**
 * @requirement REQ-143 - AC14: staff without an email can process orders
 * @srs REQ-AUDIT-001, REQ-KITCHEN-012, REQ-ORDMGT-001
 *
 * An email is optional for staff accounts. The audit entry written for an order
 * or item status change must carry a non-empty identity (the display name when there is
 * no email), so the change completes without an error and the page
 * refreshes. Found on UAT, where the kitchen test account has no email: every
 * Kitchen Display action beyond the first showed "Failed to update ..." after the change had been saved.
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

// createStaff gives every throwaway user the name E2E Roles; admin login puts it
// in the session, so it is what an account with no email is recorded as.
const STAFF_DISPLAY_NAME = 'E2E Roles';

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
  await withMongo(async (db) => {
    await db.collection('auditlogs').deleteMany({
      userId: { $in: staff.map((s) => new ObjectId(s.id)) },
    });
  });
  for (const id of orders) await cleanupOrderAndAlerts(id);
  await deleteStaff(...staff.map((s) => s.id));
  await cleanupMenuItem(itemId);
  await cleanupSeededCustomer(customer);
});

async function noEmailStaff(browser: Browser, roles: ThrowawayStaff['roles']) {
  const m = await createStaff('noemail', roles, { withEmail: false });
  staff.push(m);
  const user = await withMongo(async (db) =>
    db.collection('users').findOne({ _id: new ObjectId(m.id) })
  );
  expect(user?.email).toBeUndefined();
  return { m, ...(await loginAsStaff(browser, m)) };
}
async function seed() {
  const o = await seedKitchenOrder({ userId: customer._id, itemId });
  orders.push(o._id);
  return o;
}
const card = (page: Page, n: string) =>
  page
    .getByRole('heading', { name: n, exact: true })
    .locator('xpath=ancestor::div[contains(@class,"border-2")][1]');
const badge = (c: ReturnType<typeof card>, i: number) =>
  c.getByTestId(`kitchen-item-status-${i}`);
const orderRow = (o: ObjectId) =>
  withMongo<Record<string, any>>(
    async (db) => (await db.collection('orders').findOne({ _id: o }))!
  );
const auditRows = (o: ObjectId, action: string) =>
  withMongo<Array<Record<string, any>>>(async (db) =>
    db
      .collection('auditlogs')
      .find({ resourceId: o.toString(), action })
      .toArray()
  );
const noErrorToast = (page: Page) =>
  expect(page.getByText(/Failed to update/)).toHaveCount(0);

test.describe('[REQ-143] staff without an email can process orders', () => {
  test('[REQ-143][AC14] a kitchen user with no email starts every item with Select all and Start selected on the Kitchen Display', async ({
    browser,
  }) => {
    tagTest('REQ-143', 14);
    const o = await seed();
    const { context, page } = await noEmailStaff(browser, ['kitchen']);
    try {
      await page.goto('/dashboard/kitchen-display');
      const c = card(page, o.orderNumber);
      await expect(c).toBeVisible({ timeout: 30_000 });
      await c.getByTestId('kitchen-items-select-all').click();
      await c.getByTestId('kitchen-items-start').click();
      await expect(badge(c, 0)).toHaveText('Preparing', { timeout: 15_000 });
      await noErrorToast(page);
      expect((await orderRow(o._id)).status).toBe('preparing');
      await expect
        .poll(async () => (await auditRows(o._id, 'order.update')).length)
        .toBeGreaterThan(0);
      for (const r of await auditRows(o._id, 'order.update')) {
        expect(r.userEmail).toBeTruthy();
        expect(r.userEmail).toBe(STAFF_DISPLAY_NAME);
      }
      await evidenceShot(page, 'REQ-143', 14, 'start-preparing-no-email');
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC14] a kitchen user with no email starts and finishes an item on the Kitchen Display', async ({
    browser,
  }) => {
    tagTest('REQ-143', 14);
    const o = await seed();
    const { context, page } = await noEmailStaff(browser, ['kitchen']);
    try {
      await page.goto('/dashboard/kitchen-display');
      const c = card(page, o.orderNumber);
      await expect(c).toBeVisible({ timeout: 30_000 });
      await c.getByTestId('kitchen-item-select-0').check();
      await c.getByTestId('kitchen-items-start').click();
      await expect(badge(c, 0)).toHaveText('Preparing', { timeout: 15_000 });
      await noErrorToast(page);
      await c.getByTestId('kitchen-item-select-0').check();
      await c.getByTestId('kitchen-items-ready').click();
      await expect(badge(c, 0)).toHaveText('Ready', { timeout: 15_000 });
      await noErrorToast(page);
      const rows = await auditRows(o._id, 'order.items.kitchen_status');
      expect(rows.length).toBe(2);
      for (const r of rows) expect(r.userEmail).toBe(STAFF_DISPLAY_NAME);
      await evidenceShot(page, 'REQ-143', 14, 'item-ready-no-email');
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC14] a csr user with no email starts an item on the Kitchen Display and sees no processing control on the orders page', async ({
    browser,
  }) => {
    tagTest('REQ-143', 14);
    const o = await seed();
    const { context, page } = await noEmailStaff(browser, ['csr']);
    try {
      await page.goto('/dashboard/orders');
      const oc = page.locator(`[data-order-number="${o.orderNumber}"]`);
      await expect(oc).toBeVisible({ timeout: 30_000 });
      await expect(
        oc.getByRole('button', { name: /Start Preparing|Mark Ready|Complete/ })
      ).toHaveCount(0);
      await page.goto('/dashboard/kitchen-display');
      const c = card(page, o.orderNumber);
      await expect(c).toBeVisible({ timeout: 30_000 });
      await c.getByTestId('kitchen-items-select-all').click();
      await c.getByTestId('kitchen-items-start').click();
      await expect(badge(c, 0)).toHaveText('Preparing', { timeout: 15_000 });
      await noErrorToast(page);
      expect((await orderRow(o._id)).status).toBe('preparing');
      await expect
        .poll(async () => (await auditRows(o._id, 'order.update')).length)
        .toBeGreaterThan(0);
      for (const r of await auditRows(o._id, 'order.update'))
        expect(r.userEmail).toBe(STAFF_DISPLAY_NAME);
      await evidenceShot(page, 'REQ-143', 14, 'csr-no-email-kitchen-display');
    } finally {
      await context.close();
    }
  });
});
