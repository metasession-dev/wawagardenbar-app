/**
 * @requirement REQ-146 — Express "Sit-in & Pay Now" with a required free-text
 *   table, shown on the Kitchen Display and Dashboard > Orders (#1236)
 * @requirement SRS REQ-ORDMGT-022, REQ-KITCHEN-010
 *
 * AC1 fifth order type; AC2 required table + payment section; AC3 saved as a
 * paid dine-in order with the table and no tab; AC5 free text accepted as
 * entered; AC6 table label on Dashboard > Orders and the Kitchen Display;
 * AC7 a long table wraps inside a narrow card; AC8 Pay Now is unchanged.
 *
 * Each test removes what it created.
 */
import { test as base, expect, type Page } from '@playwright/test';
import path from 'path';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { withMongo, deleteOrderById } from '../helpers/db-assertions';
import { evidenceShot } from '../helpers/evidence';
import { revealFirstExpressMenuCard } from '../helpers/express-menu';
import {
  seedVerifiedCustomer,
  cleanupSeededCustomer,
  type SeededCustomerForSession,
} from '../helpers/customer-auth';
import {
  seedPricedMenuItem,
  cleanupMenuItem,
  seedUnpaidOrder,
  cleanupOrderAndAlerts,
} from '../helpers/customer-order-seed';

const CSR_FILE = path.join(__dirname, '../../.auth/csr.json');
const ADMIN_FILE = path.join(__dirname, '../../.auth/admin.json');

const test = base;
const csrTest = base.extend<{ storageState: string }>({
  storageState: CSR_FILE,
});
const adminTest = base.extend<{ storageState: string }>({
  storageState: ADMIN_FILE,
});

async function openCheckout(page: Page) {
  await page.goto('/dashboard/orders/express/create-order');
  await page.waitForLoadState('networkidle');
  const card = await revealFirstExpressMenuCard(page);
  await card.click();
  await page.getByRole('button', { name: /Checkout/i }).click();
}

test.describe('[REQ-146] express Sit-in & Pay Now', () => {
  csrTest.describe('[REQ-146] create flow', () => {
    const created: string[] = [];

    csrTest.afterEach(async () => {
      for (const id of created.splice(0)) {
        await deleteOrderById(id).catch(() => undefined);
      }
    });

    csrTest(
      '[REQ-146][AC1][AC2][AC8] the option is offered, the table is required, and Pay Now is unchanged',
      async ({ page }) => {
        tagTest('REQ-146', [1, 2, 8]);
        await openCheckout(page);

        const sitIn = page.getByTestId('order-type-sit-in-pay-now');
        await expect(sitIn).toBeVisible();
        for (const name of [
          /^Dine-in$/,
          /^Pickup$/,
          /^Delivery$/,
          /^Pay Now$/,
        ]) {
          await expect(page.getByRole('button', { name })).toBeVisible();
        }

        // Pay Now: no table field (AC8).
        await page.getByRole('button', { name: /^Pay Now$/ }).click();
        await expect(page.getByTestId('sit-in-table-input')).toHaveCount(0);

        // Sit-in: a required table, plus the payment section (AC2).
        await sitIn.click();
        const table = page.getByTestId('sit-in-table-input');
        await expect(table).toBeVisible();
        await expect(table).toHaveAttribute('maxlength', '40');
        await expect(page.getByRole('button', { name: 'Cash' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'POS' })).toBeVisible();
        const create = page
          .getByRole('button', { name: /Create Order/i })
          .last();
        await expect(create).toBeDisabled();
        await table.fill('   ');
        await expect(create).toBeDisabled();
        await table.fill('Patio 3');
        await expect(create).toBeEnabled();
        await evidenceShot(page, 'REQ-146', 2, 'sit-in-table-required');
      }
    );

    csrTest(
      '[REQ-146][AC3][AC5] a free-text table is saved as a paid dine-in order with no tab',
      async ({ page }) => {
        tagTest('REQ-146', [3, 5]);
        const since = new Date();
        const tableText = '  Patio 3  ';
        await openCheckout(page);
        await page.getByTestId('order-type-sit-in-pay-now').click();
        await page.getByTestId('sit-in-table-input').fill(tableText);
        await page
          .getByRole('button', { name: /Create Order/i })
          .last()
          .click();
        await page.waitForURL((u) => u.pathname === '/dashboard/orders', {
          timeout: 20000,
        });

        const order = await withMongo(async (db) =>
          db.collection('orders').findOne(
            {
              'dineInDetails.tableNumber': 'Patio 3',
              createdAt: { $gte: since },
            },
            { sort: { createdAt: -1 } }
          )
        );
        expect(order, 'the sit-in order was created').toBeTruthy();
        created.push(String(order!._id));
        expect(order!.orderType).toBe('dine-in');
        expect(order!.dineInDetails.tableNumber).toBe('Patio 3');
        expect(order!.paymentStatus).toBe('paid');
        expect(order!.tabId ?? null).toBeNull();
        await evidenceShot(page, 'REQ-146', 3, 'sit-in-order-created');
      }
    );
  });

  adminTest.describe('[REQ-146] table label display', () => {
    // beforeAll seeds once: keep every test of this describe on one worker.
    adminTest.describe.configure({ mode: 'serial' });
    let customer: SeededCustomerForSession;
    let itemId: string;
    const ids: ObjectId[] = [];
    let digitOrder: { _id: ObjectId; orderNumber: string };
    let textOrder: { _id: ObjectId; orderNumber: string };
    const LONG = 'Bar stool by the window near the stage';

    async function seedWithTable(table: string) {
      await new Promise((r) => setTimeout(r, 5));
      const o = await seedUnpaidOrder({
        userId: customer._id,
        itemId,
        origin: 'staff',
      });
      ids.push(o._id);
      await withMongo((db) =>
        db.collection('orders').updateOne(
          { _id: o._id },
          {
            $set: {
              paymentStatus: 'paid',
              paidAt: new Date(),
              'dineInDetails.tableNumber': table,
            },
          }
        )
      );
      return o;
    }

    adminTest.beforeAll(async () => {
      customer = await seedVerifiedCustomer();
      itemId = await seedPricedMenuItem(2500);
      digitOrder = await seedWithTable('12');
      textOrder = await seedWithTable(LONG);
    });

    adminTest.afterAll(async () => {
      for (const id of ids)
        await cleanupOrderAndAlerts(id).catch(() => undefined);
      await cleanupMenuItem(itemId).catch(() => undefined);
      await cleanupSeededCustomer(customer).catch(() => undefined);
    });

    adminTest(
      '[REQ-146][AC6] Dashboard > Orders and the Kitchen Display show the table clearly',
      async ({ page }) => {
        tagTest('REQ-146', 6);
        await page.goto('/dashboard/kitchen-display');
        await expect(
          page.getByRole('heading', {
            name: digitOrder.orderNumber,
            exact: true,
          })
        ).toBeVisible();
        const headers = page.getByTestId('serving-header');
        await expect(headers.filter({ hasText: /^Table 12 ·/ })).toHaveCount(1);
        await expect(headers.filter({ hasText: LONG })).toHaveCount(1);
        // A table that does not start with a digit reads as written.
        await expect(headers.filter({ hasText: `Table ${LONG}` })).toHaveCount(
          0
        );
        await evidenceShot(page, 'REQ-146', 6, 'kitchen-table-label');

        await page.goto('/dashboard/orders');
        await expect(
          page.getByRole('heading', { name: 'Orders Dashboard' })
        ).toBeVisible();
        await expect(
          page.getByText(digitOrder.orderNumber).first()
        ).toBeVisible();
        await expect(
          page.getByTestId('serving-header').filter({ hasText: /^Table 12 ·/ })
        ).toHaveCount(1);
        await expect(
          page.getByTestId('serving-header').filter({ hasText: LONG })
        ).toHaveCount(1);
        void textOrder;
      }
    );

    adminTest(
      '[REQ-146][AC7] a long table wraps inside a narrow kitchen card',
      async ({ page }) => {
        tagTest('REQ-146', 7);
        await page.setViewportSize({ width: 375, height: 800 });
        await page.goto('/dashboard/kitchen-display');
        const header = page
          .getByTestId('serving-header')
          .filter({ hasText: LONG });
        await expect(header).toBeVisible();
        const fits = await header.evaluate((el) => {
          const card = el.closest('[class*="rounded"]') ?? el.parentElement!;
          const r = el.getBoundingClientRect();
          const c = card.getBoundingClientRect();
          return {
            headerRight: r.right,
            cardRight: c.right,
            viewport: window.innerWidth,
            wrapped:
              r.height > parseFloat(getComputedStyle(el).lineHeight) * 1.5,
          };
        });
        expect(fits.headerRight).toBeLessThanOrEqual(fits.cardRight + 1);
        expect(fits.headerRight).toBeLessThanOrEqual(fits.viewport + 1);
        expect(fits.wrapped).toBe(true);
        await evidenceShot(page, 'REQ-146', 7, 'long-table-wraps');
      }
    );
  });
});
