/**
 * @requirement REQ-136 - Public API checks the session role's scopes (#1022)
 * @requirement REQ-137 - Auth rate limit keys on the trusted proxy address (#1042)
 * @requirement REQ-138 - Order detail shows the customer, never the staff member (#677)
 *
 * Each test removes exactly what it created.
 */
import { test as base, expect, request as pwRequest } from '@playwright/test';
import path from 'path';
import {
  seedVerifiedCustomer,
  attachCustomerSessionToContext,
  cleanupSeededCustomer,
} from '../helpers/customer-auth';
import { createStaff, deleteStaff } from '../helpers/staff-roles';
import {
  seedPricedMenuItem,
  cleanupMenuItem,
  cleanupOrderAndAlerts,
} from '../helpers/customer-order-seed';
import { seedOrder } from '../helpers/order-tracking-seed';
import { tagTest } from '../helpers/test-tags';

const ADMIN_FILE = path.join(__dirname, '../../.auth/admin.json');
const BASE = process.env.BASE_URL || 'http://localhost:3000';

base.describe('[REQ-136] public API scopes for sessions', () => {
  base(
    '[REQ-136][AC1] a signed-in customer is refused on write scopes but can still read the menu',
    async ({ browser }) => {
      tagTest('REQ-136', 1);
      const customer = await seedVerifiedCustomer();
      const context = await browser.newContext();
      try {
        await attachCustomerSessionToContext(context, customer, BASE);
        const write = await context.request.patch(
          `${BASE}/api/public/settings`,
          {
            data: { businessName: 'E2E should never be saved' },
          }
        );
        expect(write.status()).toBe(403);
        const read = await context.request.get(`${BASE}/api/public/menu`);
        expect(read.status()).toBe(200);
      } finally {
        await context.close();
        await cleanupSeededCustomer(customer);
      }
    }
  );
});

base.describe('[REQ-137] auth rate limit', () => {
  base(
    '[REQ-137][AC1][AC2] 30 a minute per trusted address; a spoofed x-real-ip does not buy a new bucket',
    async () => {
      tagTest('REQ-137', [1, 2]);
      const octet = () => 1 + Math.floor(Math.random() * 253);
      const ip = `10.${octet()}.${octet()}.${octet()}`;
      const ctx = await pwRequest.newContext({
        baseURL: BASE,
        extraHTTPHeaders: { 'x-forwarded-for': ip },
      });
      try {
        const statuses: number[] = [];
        for (let i = 0; i < 31; i++) {
          const r = await ctx.get('/api/auth/session', {
            headers: { 'x-real-ip': `172.16.${i}.${octet()}` },
          });
          statuses.push(r.status());
        }
        expect(statuses.slice(0, 30).every((s) => s !== 429)).toBe(true);
        expect(statuses[30]).toBe(429);
      } finally {
        await ctx.dispose();
      }
    }
  );
});

const test = base.extend({ storageState: ADMIN_FILE });

test.describe('[REQ-138] order detail customer', () => {
  test('[REQ-138][AC1] a staff-rung order shows the table label, not the staff member', async ({
    page,
  }) => {
    tagTest('REQ-138', 1);
    const staff = await createStaff('priv', ['csr']);
    const itemId = await seedPricedMenuItem(5000);
    const order = await seedOrder({
      userId: staff.id,
      itemId,
      origin: 'staff',
      tableNumber: 'sarah sales',
    });
    try {
      await page.goto(`/dashboard/orders/${order._id.toString()}`);
      await page.waitForLoadState('networkidle');
      const card = page.locator('body');
      await expect(page.getByText('Customer Information')).toBeVisible();
      await expect(card).toContainText('sarah sales');
      await expect(card).not.toContainText(`${staff.username}@`);
      await expect(card).not.toContainText(`e2e_roles_${staff.username}`);
    } finally {
      await cleanupOrderAndAlerts(order._id);
      await cleanupMenuItem(itemId);
      await deleteStaff(staff.id);
    }
  });
});
