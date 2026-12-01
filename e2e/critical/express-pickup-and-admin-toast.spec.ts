/**
 * @requirement REQ-135 - Express Pickup orders save the pickup time (#1072);
 *   admin success and error messages are shown (#1043)
 *
 * AC1: a csr creates a Pickup order on Express Create Order; the order exists
 *      and stores the chosen pickup time.
 * AC3: a super-admin deletes an API key; the "API key deleted" toast is
 *      visible (it was raised through `sonner`, which nothing mounted).
 *
 * Retry-safe: each test removes exactly what it created in afterEach.
 */
import { test as base, expect } from '@playwright/test';
import path from 'path';
import { ObjectId } from 'mongodb';
import { withMongo, deleteOrderById } from '../helpers/db-assertions';
import { revealFirstExpressMenuCard } from '../helpers/express-menu';
import { tagTest } from '../helpers/test-tags';

const CSR_FILE = path.join(__dirname, '../../.auth/csr.json');
const SUPER_ADMIN_FILE = path.join(__dirname, '../../.auth/super-admin.json');

// `test` is the plain Playwright test: the title checker (scripts/check-req-title-tags.sh)
// only recognises test/it/describe calls, so the REQ id sits on a describe it can read.
const test = base;
const csrTest = base.extend({ storageState: CSR_FILE });
const superTest = base.extend({ storageState: SUPER_ADMIN_FILE });

test.describe('[REQ-135] express Pickup and admin toast', () => {
  csrTest.describe('[REQ-135] express Pickup order', () => {
    let createdOrderId: string | null = null;

    csrTest.afterEach(async () => {
      if (createdOrderId) {
        await deleteOrderById(createdOrderId).catch(() => undefined);
        createdOrderId = null;
      }
    });

    csrTest(
      '[REQ-135][AC1] a Pickup order is created and keeps the chosen pickup time',
      async ({ page }) => {
        tagTest('REQ-135', 1);
        const since = new Date();
        const phone = `0803${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
        const pickupLocal = '2026-12-05T18:30';

        await page.goto('/dashboard/orders/express/create-order');
        await page.waitForLoadState('networkidle');
        const card = await revealFirstExpressMenuCard(page);
        await card.click();
        await page.getByRole('button', { name: /Checkout/i }).click();

        await page.getByRole('button', { name: /pickup/i }).click();
        await page.locator('#pickupTime').fill(pickupLocal);
        await page.locator('#customerName').fill('E2E Pickup Customer');
        await page.locator('#customerPhone').fill(phone);

        await page
          .getByRole('button', { name: /Create Order/i })
          .last()
          .click();
        await page.waitForURL((u) => u.pathname === '/dashboard/orders', {
          timeout: 20000,
        });

        const order = await withMongo(async (db) =>
          db.collection('orders').findOne({
            guestPhone: phone,
            createdAt: { $gte: since },
          })
        );
        expect(order, 'the Pickup order was created').toBeTruthy();
        createdOrderId = String(order!._id);
        expect(order!.orderType).toBe('pickup');
        expect(order!.pickupDetails?.preferredPickupTime).toBeTruthy();
        expect(
          new Date(order!.pickupDetails.preferredPickupTime).getTime()
        ).toBe(new Date(pickupLocal).getTime());
      }
    );
  });

  superTest.describe('[REQ-135] admin toast', () => {
    let keyId: ObjectId | null = null;

    superTest.afterEach(async () => {
      if (keyId) {
        const id = keyId;
        await withMongo(async (db) =>
          db.collection('apikeys').deleteOne({ _id: id })
        );
        keyId = null;
      }
    });

    superTest(
      '[REQ-135][AC3] deleting an API key shows the success toast',
      async ({ page }) => {
        tagTest('REQ-135', 3);
        const name = `E2E toast key ${Date.now().toString(36)}`;
        keyId = await withMongo(async (db) => {
          const r = await db.collection('apikeys').insertOne({
            name,
            keyHash: `e2e-hash-${Date.now()}-${Math.random()}`,
            keyPrefix: 'e2etoast',
            scopes: ['menu:read'],
            createdBy: new ObjectId(),
            isActive: true,
            rateLimit: 60,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          return r.insertedId;
        });

        await page.goto('/dashboard/settings/api-keys');
        await page.waitForLoadState('networkidle');
        const row = page.getByRole('row', { name: new RegExp(name) });
        await expect(row).toBeVisible({ timeout: 15000 });
        await row.getByRole('button', { name: /Actions/i }).click();
        await page.getByRole('menuitem', { name: /Delete/i }).click();
        await page.getByRole('button', { name: 'Delete Key' }).click();

        // The toast title is rendered once on screen and once more in Radix's
        // screen-reader announcer, so take the first (visible) match.
        await expect(page.getByText('API key deleted').first()).toBeVisible({
          timeout: 10000,
        });
      }
    );
  });
});
