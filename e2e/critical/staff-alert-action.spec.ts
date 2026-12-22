/**
 * @requirement REQ-143 - Alerts read as an action for staff
 * @srs REQ-DASH-004, REQ-DASH-005
 *
 * Every alert type shows an "Action needed" badge and its one-line action in
 * the bell and in the needs-attention panel, with the existing title still
 * visible (the title is also the WhatsApp template label and does not change).
 */
import { test, expect } from '@playwright/test';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo } from '../helpers/db-assertions';
import {
  createStaff,
  deleteStaff,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import {
  cleanupAlerts,
  installAudioProbe,
  seedAlert,
  type SeedAlertType,
} from '../helpers/staff-alert-seed';

const ACTIONS: Record<SeedAlertType, string | null> = {
  order: 'Start preparing this paid order',
  booking: 'Confirm or decline this booking request',
  event: 'Reply to this event request',
  support: 'Reply to the customer',
  refund: 'Approve or reject this refund',
  system: 'Check this system problem',
};

test.describe('[REQ-143] alert action presentation', () => {
  test.describe.configure({ timeout: 120_000, mode: 'serial' });
  let member: ThrowawayStaff;
  const refs: string[] = [];

  test.beforeAll(async () => {
    member = await createStaff('action', [
      'csr',
      'manager',
      'admin',
      'kitchen',
    ]);
    await withMongo((db) =>
      db
        .collection('staffnotifications')
        .updateMany(
          { acknowledgedAt: null },
          { $set: { acknowledgedAt: new Date(), acknowledgedBy: 'e2e-reset' } }
        )
    );
  });
  test.afterAll(async () => {
    await cleanupAlerts(...refs);
    await deleteStaff(member.id);
  });

  test('[REQ-143][AC9] each alert type shows the badge, its action line and its title, in the bell and on the dashboard panel', async ({
    browser,
  }) => {
    tagTest('REQ-143', 9);
    const created = [];
    for (const type of Object.keys(ACTIONS) as SeedAlertType[]) {
      const a = await seedAlert({
        type,
        roles: ['csr', 'manager', 'admin', 'kitchen'],
      });
      refs.push(a.refId);
      created.push({ type, ...a });
    }
    const { context, page } = await loginAsStaff(browser, member);
    try {
      await installAudioProbe(context);
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');

      // The needs-attention panel (dashboard).
      const panel = page.getByTestId('needs-attention');
      for (const c of created) {
        await expect(panel.getByText(c.reference)).toBeVisible({
          timeout: 30_000,
        });
        await expect(
          panel
            .getByTestId('needs-attention-action')
            .filter({ hasText: ACTIONS[c.type]! })
        ).toHaveCount(1);
      }
      await expect(
        panel.getByTestId('needs-attention-action-badge').first()
      ).toHaveText('Action needed');
      await evidenceShot(page, 'REQ-143', 9, 'needs-attention-actions');

      // The bell list.
      await page.getByTestId('staff-bell').click();
      const list = page.getByTestId('staff-bell-list');
      for (const c of created) {
        const item = list
          .getByTestId('staff-bell-item')
          .filter({ hasText: c.reference });
        await expect(item.getByTestId('staff-bell-action-badge')).toHaveText(
          'Action needed'
        );
        await expect(item.getByTestId('staff-bell-action')).toHaveText(
          ACTIONS[c.type]!
        );
        await expect(item.getByRole('link')).toContainText(c.reference);
        if (c.type === 'order') {
          await expect(item.getByRole('link')).toContainText('New order');
        }
      }
      await evidenceShot(page, 'REQ-143', 9, 'bell-actions');
    } finally {
      await context.close();
    }
  });
});
