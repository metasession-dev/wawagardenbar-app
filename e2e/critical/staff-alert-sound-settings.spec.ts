/**
 * @requirement REQ-143 - Maximum ring time in Settings
 * @srs REQ-SETTINGS-009, REQ-DASH-009
 *
 * An admin sets how long the alert sound may ring (whole minutes, 0 to 120,
 * 0 = until acknowledged). Invalid values are refused, never clamped. Only
 * admin and super-admin reach the form. With a limit the ring becomes
 * "timed-out" after that time while the alert stays unacknowledged, and a newer
 * alert rings again. Writes the shared `staff-alert-sound` setting: it runs
 * alone (aggregate) and restores the stored value afterwards.
 */
import { test, expect } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo } from '../helpers/db-assertions';
import { superAdminTest, isAuthenticated } from '../kitchen/helpers';
import {
  createStaff,
  deleteStaff,
  isRefused,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import {
  installAudioProbe,
  ringState,
  seedAlert,
  cleanupAlerts,
} from '../helpers/staff-alert-seed';

const KEY = 'staff-alert-sound';
const stored = () =>
  withMongo<Record<string, any> | null>(async (db) =>
    db.collection('systemsettings').findOne({ key: KEY })
  );

test.describe('[REQ-143] alert sound settings', () => {
  test.describe.configure({ timeout: 120_000, mode: 'serial' });
  let original: unknown;
  const staff: ThrowawayStaff[] = [];
  const refs: string[] = [];

  test.beforeAll(async () => {
    original = await stored();
  });
  test.afterAll(async () => {
    await withMongo(async (db) => {
      const col = db.collection('systemsettings');
      if (original) await col.replaceOne({ key: KEY }, original as any);
      else await col.deleteOne({ key: KEY });
    });
    await deleteStaff(...staff.map((s) => s.id));
    await cleanupAlerts(...refs);
  });

  superAdminTest(
    '[REQ-143][AC8] an admin sees Maximum ring time at 0, saves 2, and it persists after reload with a history entry',
    async ({ page }, testInfo) => {
      tagTest('REQ-143', 8);
      if (!(await isAuthenticated(page))) {
        if (process.env.CI) throw new Error('Expected a super-admin session');
        testInfo.skip(true, 'super-admin auth missing (local only)');
      }
      await withMongo((db) =>
        db.collection('systemsettings').deleteOne({ key: KEY })
      );
      await page.goto('/dashboard/settings');
      const form = page.getByTestId('alert-sound-settings');
      await expect(form).toBeVisible({ timeout: 30_000 });
      await expect(form.getByTestId('max-ring-minutes')).toHaveValue('0');
      await evidenceShot(page, 'REQ-143', 8, 'max-ring-default');

      await form.getByTestId('max-ring-minutes').fill('2');
      await form.getByTestId('max-ring-minutes-save').click();
      await expect(
        page.getByText('Alert sound settings saved').first()
      ).toBeVisible();
      await expect
        .poll(async () => (await stored())?.value?.maxRingMinutes)
        .toBe(2);
      const doc = await stored();
      expect(doc?.changeHistory?.length).toBeGreaterThan(0);

      await page.reload();
      await expect(
        page.getByTestId('alert-sound-settings').getByTestId('max-ring-minutes')
      ).toHaveValue('2');
      await evidenceShot(page, 'REQ-143', 8, 'max-ring-saved');
    }
  );

  superAdminTest(
    '[REQ-143][AC8] 121, -1, 1.5 and empty are each refused with a message and the stored value is unchanged',
    async ({ page }, testInfo) => {
      tagTest('REQ-143', 8);
      if (!(await isAuthenticated(page))) {
        if (process.env.CI) throw new Error('Expected a super-admin session');
        testInfo.skip(true, 'super-admin auth missing (local only)');
      }
      await withMongo((db) =>
        db
          .collection('systemsettings')
          .updateOne(
            { key: KEY },
            { $set: { value: { maxRingMinutes: 2 } } },
            { upsert: true }
          )
      );
      await page.goto('/dashboard/settings');
      const form = page.getByTestId('alert-sound-settings');
      await expect(form).toBeVisible({ timeout: 30_000 });
      for (const bad of ['121', '-1', '1.5', '']) {
        await form.getByTestId('max-ring-minutes').fill(bad);
        await form.getByTestId('max-ring-minutes-save').click();
        await expect(form.getByTestId('max-ring-minutes-error')).toContainText(
          'whole number'
        );
        expect((await stored())?.value?.maxRingMinutes).toBe(2);
      }
      await evidenceShot(page, 'REQ-143', 8, 'max-ring-rejected');
    }
  );

  test('[REQ-143][AC8] csr and kitchen cannot reach the settings page that holds the form', async ({
    browser,
  }) => {
    tagTest('REQ-143', 8);
    for (const role of ['csr', 'kitchen'] as const) {
      const m = await createStaff('sound', [role]);
      staff.push(m);
      const { context, page } = await loginAsStaff(browser, m);
      try {
        expect(await isRefused(page, '/dashboard/settings')).toBe(true);
        await expect(page.getByTestId('alert-sound-settings')).toHaveCount(0);
      } finally {
        await context.close();
      }
    }
  });

  test('[REQ-143][AC8] with a 1 minute limit the ring times out, the alert stays, and a newer alert rings again', async ({
    browser,
  }) => {
    tagTest('REQ-143', 8);
    await withMongo((db) =>
      db
        .collection('systemsettings')
        .updateOne(
          { key: KEY },
          { $set: { value: { maxRingMinutes: 1 } } },
          { upsert: true }
        )
    );
    await withMongo((db) =>
      db
        .collection('staffnotifications')
        .updateMany(
          { acknowledgedAt: null },
          { $set: { acknowledgedAt: new Date(), acknowledgedBy: 'e2e-reset' } }
        )
    );
    const first = await seedAlert({
      type: 'order',
      order: { _id: new ObjectId(), orderNumber: `WGT${Date.now()}` },
    });
    refs.push(first.refId);
    const m = await createStaff('sound', ['kitchen']);
    staff.push(m);
    const { context, page } = await loginAsStaff(browser, m);
    try {
      await installAudioProbe(context);
      await page.clock.install();
      await page.reload();
      await expect
        .poll(() => ringState(page), { timeout: 30_000 })
        .toBe('ringing');
      await page.clock.fastForward(65_000);
      await expect
        .poll(() => ringState(page), { timeout: 15_000 })
        .toBe('timed-out');
      await expect(page.getByTestId('staff-bell-count')).toHaveText('1');
      await evidenceShot(page, 'REQ-143', 8, 'timed-out');

      const second = await seedAlert({
        type: 'order',
        order: { _id: new ObjectId(), orderNumber: `WGU${Date.now()}` },
      });
      refs.push(second.refId);
      await page.clock.fastForward(35_000); // the 30 s poll picks it up
      await expect
        .poll(() => ringState(page), { timeout: 20_000 })
        .toBe('ringing');
    } finally {
      await context.close();
    }
  });
});
