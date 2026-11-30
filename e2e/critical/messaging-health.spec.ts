/**
 * @requirement REQ-131 — WhatsApp compliance, retention and messaging health (WA-14)
 * @srs REQ-WA-021
 *
 * AC3: an admin opens /dashboard/settings/messaging and sees, for 7 and 30
 * days, sent, delivered, read and failed counts by template, the held messages
 * awaiting template approval, the 24-hour window misses and the retention
 * status; message text is never shown; other roles cannot open the page. With
 * Meta unreachable (no business account in the e2e environment) the page still
 * loads and says template status is unavailable.
 *
 * US-B4.3. Rows use unique template names so the assertions do not depend on
 * what else is in the shared database.
 */
import { test, expect } from '@playwright/test';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo } from '../helpers/db-assertions';
import { superAdminTest, isAuthenticated } from '../kitchen/helpers';
import {
  attachCustomerSessionToContext,
  cleanupSeededCustomer,
  seedVerifiedCustomer,
} from '../helpers/customer-auth';
import {
  createStaff,
  deleteStaff,
  isRefused,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import {
  cleanupCompliance,
  daysAgo,
  newCreated,
  seedNotificationLog,
} from '../helpers/whatsapp-compliance-seed';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const PAGE = '/dashboard/settings/messaging';

test.describe('[REQ-131] messaging health page', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  const created = newCreated();
  const suffix = Date.now().toString(36);
  const T = {
    mixed: `e2e131-mixed-${suffix}`,
    old: `e2e131-old-${suffix}`,
    held: `e2e131-held-${suffix}`,
    window: `e2e131-window-${suffix}`,
  };
  const staff: ThrowawayStaff[] = [];

  test.beforeAll(async () => {
    // Within 7 days: 1 sent, 1 delivered, 2 read, 1 failed (counts are cumulative).
    await seedNotificationLog(created, {
      templateKey: T.mixed,
      status: 'sent',
    });
    await seedNotificationLog(created, {
      templateKey: T.mixed,
      status: 'delivered',
    });
    await seedNotificationLog(created, {
      templateKey: T.mixed,
      status: 'read',
    });
    await seedNotificationLog(created, {
      templateKey: T.mixed,
      status: 'read',
    });
    await seedNotificationLog(created, {
      templateKey: T.mixed,
      success: false,
      status: 'failed',
    });
    // 20 days old: in the 30-day table only.
    await seedNotificationLog(created, {
      templateKey: T.old,
      status: 'read',
      attemptedAt: daysAgo(20),
    });
    // Held until Meta approves the template: not a failure, shown separately.
    await seedNotificationLog(created, {
      templateKey: T.held,
      success: false,
      status: 'failed',
      errorCode: 'held_template_pending',
    });
    // A free-form reply that failed: a 24-hour window miss.
    await seedNotificationLog(created, {
      templateKey: T.window,
      success: false,
      status: 'failed',
      errorCode: 'RE_ENGAGEMENT',
      mode: 'text',
      bodyText: 'e2e131 secret customer text',
    });
  });

  test.afterAll(async () => {
    await cleanupCompliance(created);
    await deleteStaff(...staff.map((s) => s.id));
  });

  superAdminTest(
    '[REQ-131][AC3] US-B4.3: a super-admin sees counts by template for 7 and 30 days, held messages and the retention status',
    async ({ page }, testInfo) => {
      tagTest('REQ-131', 3);
      if (!(await isAuthenticated(page))) {
        if (process.env.CI) throw new Error('Expected a super-admin session');
        testInfo.skip(true, 'super-admin auth missing (local only)');
      }
      await page.goto(PAGE);
      await expect(page.getByTestId('messaging-health')).toBeVisible({
        timeout: 30_000,
      });

      // 7 days: cumulative sent 5 (1 sent + 1 delivered + 2 read ... + failed excluded), delivered 3, read 2, failed 1.
      const row7 = page.getByTestId('stats-7d').getByTestId(`row-${T.mixed}`);
      await expect(row7).toBeVisible();
      const cells = row7.getByRole('cell');
      await expect(cells.nth(1)).toHaveText('4'); // sent (sent, delivered, read, read)
      await expect(cells.nth(2)).toHaveText('3'); // delivered (delivered, read, read)
      await expect(cells.nth(3)).toHaveText('2'); // read
      await expect(cells.nth(4)).toHaveText('1'); // failed

      // The 20-day-old template is in the 30-day table, not the 7-day one.
      await expect(
        page.getByTestId('stats-30d').getByTestId(`row-${T.old}`)
      ).toBeVisible();
      await expect(
        page.getByTestId('stats-7d').getByTestId(`row-${T.old}`)
      ).toHaveCount(0);

      // A held message is listed under held, not counted as a failure.
      await expect(page.getByTestId('held-messages')).toContainText(
        `${T.held}: 1`
      );
      await expect(
        page.getByTestId('stats-7d').getByTestId(`row-${T.held}`)
      ).toHaveCount(0);

      // The free-form window miss is counted.
      await expect(page.getByTestId('window-misses')).toContainText(
        '24-hour window misses (30 days):'
      );

      // Retention status and the (here unreachable) Meta template status.
      await expect(page.getByTestId('retention-status')).toContainText(
        'Purge job:'
      );
      await expect(page.getByTestId('template-status')).toBeVisible();
      await expect(page.getByText(/Meta could not be reached/)).toBeVisible();
      await expect(page.getByTestId('token-status')).toBeVisible();

      // Never the text of a message.
      await expect(page.locator('body')).not.toContainText(
        'e2e131 secret customer text'
      );
      await evidenceShot(page, 'REQ-131', 3, 'messaging-health');
    }
  );

  test('[REQ-131][AC3] US-B4.3: an admin with the settings permission can open it; without it, not', async ({
    browser,
  }) => {
    tagTest('REQ-131', 3);
    const admin = await createStaff('mh-admin', ['admin']);
    staff.push(admin);

    // The Settings section needs its own permission, which an admin does not have by default.
    {
      const { context, page } = await loginAsStaff(browser, admin);
      expect(await isRefused(page, PAGE)).toBe(true);
      await context.close();
    }

    await withMongo((db) =>
      db
        .collection('users')
        .updateOne(
          { username: admin.username },
          { $set: { 'permissions.settingsAndConfiguration': true } }
        )
    );
    const { context, page } = await loginAsStaff(browser, admin);
    expect(await isRefused(page, PAGE)).toBe(false);
    await expect(page.getByTestId('messaging-health')).toBeVisible();
    await context.close();
  });

  test('[REQ-131][AC3] US-B4.3: a csr, a kitchen member and a customer cannot open it', async ({
    browser,
  }) => {
    tagTest('REQ-131', 3);
    for (const role of ['csr', 'kitchen'] as const) {
      const member = await createStaff(`mh-${role}`, [role]);
      staff.push(member);
      const { context, page } = await loginAsStaff(browser, member);
      expect(await isRefused(page, PAGE), `${role} must be refused`).toBe(true);
      await context.close();
    }

    const customer = await seedVerifiedCustomer();
    try {
      const context = await browser.newContext();
      await attachCustomerSessionToContext(context, customer, BASE_URL);
      const page = await context.newPage();
      expect(await isRefused(page, PAGE)).toBe(true);
      await context.close();
    } finally {
      await cleanupSeededCustomer(customer);
    }
  });
});
