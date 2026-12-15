/**
 * @requirement REQ-141 — Express Create Order accepts Delivery orders
 *
 * Verifies:
 *   AC1 — A staff member creates an Express Delivery order (Cash): the order
 *         is saved (no model validation error) and the page returns to Orders.
 */
import { test as base, expect, Page } from '@playwright/test';
import path from 'path';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { revealFirstExpressMenuCard } from '../helpers/express-menu';

const ADMIN_FILE = path.join(__dirname, '../../.auth/admin.json');

const test = base.extend({
  storageState: ADMIN_FILE,
});

async function isAuthenticated(page: Page): Promise<boolean> {
  try {
    await page.goto('/dashboard/orders');
    await page.waitForLoadState('networkidle');
    return page.url().includes('/dashboard');
  } catch {
    return false;
  }
}

test.describe('[REQ-141] Express Create Order — Delivery', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    if (!(await isAuthenticated(page))) {
      testInfo.skip(true, 'Admin login failed — skipping');
    }
  });

  test('[REQ-141][AC1] a Delivery order with address, instructions and Cash is created', async ({
    page,
  }) => {
    tagTest('REQ-141', 1);

    await page.goto('/dashboard/orders/express/create-order');
    await page.waitForLoadState('networkidle');

    const menuCard = await revealFirstExpressMenuCard(page);
    await menuCard.click();

    // Items with portion options open a picker; take the first choice.
    const portionDialog = page
      .getByRole('dialog')
      .filter({ hasText: /portion/i });
    if (await portionDialog.isVisible({ timeout: 2000 }).catch(() => false)) {
      await portionDialog.getByRole('button').first().click();
    }

    await page.getByRole('button', { name: /checkout/i }).click();
    await page.getByRole('button', { name: /^delivery$/i }).click();

    await page.locator('#deliveryStreet').fill('12 Test Street');
    await page.locator('#deliveryCity').fill('Lagos');
    await page.locator('#deliveryState').fill('Lagos');
    await page.locator('#deliveryInstructions').fill('Blue gate, ring twice');
    await page.locator('#customerName').fill('UAT Delivery Customer');
    await page.locator('#customerPhone').fill('08012345678');
    await evidenceShot(page, 'REQ-141', 1, 'delivery-form-filled', {
      tier: 'feature',
    });

    await page
      .getByRole('button', { name: /^create order/i })
      .click({ timeout: 10000 });

    // Before the fix the form stayed open with an "Order validation failed" toast.
    await expect(page).toHaveURL(/\/dashboard\/orders\/?$/, {
      timeout: 15000,
    });
    await expect(page.getByText(/order validation failed/i)).toHaveCount(0);
    await evidenceShot(page, 'REQ-141', 1, 'delivery-order-created');
  });
});
