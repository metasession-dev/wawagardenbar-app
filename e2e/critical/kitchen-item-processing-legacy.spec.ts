/**
 * @requirement REQ-144 - Orders from before the change
 * @srs REQ-KITCHEN-012
 *
 * AC11 (edit-order carry-over) is covered by unit tests only
 * (__tests__/lib/order-item-status.test.ts); no e2e drives the edit dialog.
 */
import { test, expect, type Page } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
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
let member: ThrowawayStaff;
const orders: ObjectId[] = [];

test.beforeAll(async () => {
  customer = await seedVerifiedCustomer();
  itemId = await seedPricedMenuItem(4000);
  member = await createStaff('klegacy', ['kitchen', 'csr']);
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
async function seed(status: string) {
  const o = await seedKitchenOrder({ userId: customer._id, itemId, status });
  orders.push(o._id);
  return o;
}
async function openKds(page: Page, n: string) {
  await page.goto('/dashboard/kitchen-display');
  await expect(page.getByRole('heading', { name: n, exact: true })).toBeVisible(
    { timeout: 30_000 }
  );
  return card(page, n);
}

test.describe('[REQ-144] legacy orders and editing', () => {
  test('[REQ-144][AC7] an order with no item status renders at the order state; starting one item leaves the rest Not started', async ({
    browser,
  }) => {
    tagTest('REQ-144', 7);
    const o = await seed('confirmed'); // seeded with no kitchenStatus on any item
    const { context, page } = await loginAsStaff(browser, member);
    try {
      const c = await openKds(page, o.orderNumber);
      for (const i of [0, 1, 2])
        await expect(c.getByTestId(`kitchen-item-status-${i}`)).toHaveText(
          'Not started'
        );
      await c.getByTestId('kitchen-item-select-0').check();
      await c.getByTestId('kitchen-items-start').click();
      await expect(c.getByTestId('kitchen-item-status-0')).toHaveText(
        'Preparing',
        { timeout: 15_000 }
      );
      await expect(c.getByTestId('kitchen-item-status-1')).toHaveText(
        'Not started'
      );
      await evidenceShot(page, 'REQ-144', 7, 'legacy-order-item-start');
    } finally {
      await context.close();
    }
  });

  test('[REQ-144][AC5] a preparing order with order-level progress only shows every item Preparing', async ({
    browser,
  }) => {
    tagTest('REQ-144', 5);
    const o = await seed('preparing');
    const { context, page } = await loginAsStaff(browser, member);
    try {
      const c = await openKds(page, o.orderNumber);
      for (const i of [0, 1, 2])
        await expect(c.getByTestId(`kitchen-item-status-${i}`)).toHaveText(
          'Preparing'
        );
    } finally {
      await context.close();
    }
  });
});
