/**
 * @requirement REQ-131 — WhatsApp compliance, retention and messaging health (WA-14)
 * @srs REQ-WA-022, REQ-SETTINGS-008, REQ-DASH-003
 *
 * AC4: a signed `message_template_status_update` with REJECTED or PAUSED
 * records one Incident and one admin staff alert (type `system`, linking to the
 * incidents page); a repeat of the same event, an APPROVED event and an
 * unsigned request each create nothing.
 * AC5: the "Admin WhatsApp" switch in Notification settings persists for a
 * super-admin and writes an audit entry.
 *
 * US-B4.4. CI runs with ENABLE_WHATSAPP_NOTIFICATIONS=false, so the send to
 * admins is not asserted here (it is unit-tested); the Incident and the alert
 * are. Transport note for AC4: the webhook has no screen; the alert is
 * observable on /dashboard/incidents.
 */
import { test, expect } from '@playwright/test';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo, pollForDoc } from '../helpers/db-assertions';
import { superAdminTest, isAuthenticated } from '../kitchen/helpers';
import {
  postSignedWebhook,
  signWebhookBody,
} from '../helpers/whatsapp-webhook';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

function templatePayload(opts: {
  id: number;
  name: string;
  event: string;
  time: number;
  reason?: string;
}) {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: '0',
        time: opts.time,
        changes: [
          {
            field: 'message_template_status_update',
            value: {
              event: opts.event,
              message_template_id: opts.id,
              message_template_name: opts.name,
              message_template_language: 'en',
              reason: opts.reason ?? 'NONE',
            },
          },
        ],
      },
    ],
  };
}

const entityId = (id: number, event: string, time: number) =>
  `template:${id}:${event}:${time}`;

async function countIncidents(id: string) {
  return withMongo((db) =>
    db.collection('incidentevents').countDocuments({ entityId: id })
  );
}
async function countAlerts(id: string) {
  return withMongo((db) =>
    db.collection('staffnotifications').countDocuments({ refId: id })
  );
}

test.describe('[REQ-131] template status alerts', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  const suffix = Date.now().toString(36);
  const name = `e2e131_tpl_${suffix}`;
  const base = Number(`${Date.now()}`.slice(-9));
  const time = Math.floor(Date.now() / 1000);
  const created: string[] = [];

  test.afterAll(async () => {
    await withMongo(async (db) => {
      await db.collection('incidentevents').deleteMany({
        entityId: { $regex: `^template:(${base}|${base + 1}|${base + 2}):` },
      });
      await db.collection('staffnotifications').deleteMany({
        refId: { $regex: `^template:(${base}|${base + 1}|${base + 2}):` },
      });
      await db.collection('whatsapptemplatestatuses').deleteMany({ name });
    });
  });

  test('[REQ-131][AC4] US-B4.4: a REJECTED update raises one Incident and one admin alert, and a repeat raises none', async ({
    request,
  }) => {
    tagTest('REQ-131', 4);
    const payload = templatePayload({
      id: base,
      name,
      event: 'REJECTED',
      time,
      reason: 'INVALID_FORMAT',
    });
    const id = entityId(base, 'REJECTED', time);
    created.push(id);

    expect(await postSignedWebhook(request, payload)).toBe(200);

    const incident = await pollForDoc(
      'incidentevents',
      { entityId: id },
      { timeoutMs: 15_000 }
    );
    expect(incident).toBeTruthy();
    expect(incident.kind).toBe('whatsapp_template_status');
    expect(incident.summary).toContain(name);
    const alert = await pollForDoc(
      'staffnotifications',
      { refId: id },
      { timeoutMs: 15_000 }
    );
    expect(alert).toBeTruthy();
    expect(alert.type).toBe('system');
    expect(alert.link).toBe('/dashboard/incidents');
    expect(alert.targetRoles).toEqual(
      expect.arrayContaining(['admin', 'super-admin'])
    );

    // The status is remembered for the health page.
    const status = await pollForDoc('whatsapptemplatestatuses', { name });
    expect(status.status).toBe('REJECTED');
    expect(status.reason).toBe('INVALID_FORMAT');

    // Meta retries: the same event again creates nothing.
    expect(await postSignedWebhook(request, payload)).toBe(200);
    expect(await countIncidents(id)).toBe(1);
    expect(await countAlerts(id)).toBe(1);
  });

  test('[REQ-131][AC4] US-B4.4: PAUSED also alerts; APPROVED does not', async ({
    request,
  }) => {
    tagTest('REQ-131', 4);
    const paused = entityId(base + 1, 'PAUSED', time);
    const approved = entityId(base + 2, 'APPROVED', time);

    expect(
      await postSignedWebhook(
        request,
        templatePayload({ id: base + 1, name, event: 'PAUSED', time })
      )
    ).toBe(200);
    expect(
      await pollForDoc(
        'incidentevents',
        { entityId: paused },
        { timeoutMs: 15_000 }
      )
    ).toBeTruthy();

    expect(
      await postSignedWebhook(
        request,
        templatePayload({ id: base + 2, name, event: 'APPROVED', time })
      )
    ).toBe(200);
    // The status is recorded; nothing is raised.
    await pollForDoc('whatsapptemplatestatuses', { name, status: 'APPROVED' });
    expect(await countIncidents(approved)).toBe(0);
    expect(await countAlerts(approved)).toBe(0);
  });

  test('[REQ-131][AC4] US-B4.4: an unsigned or wrongly signed update is rejected and raises nothing', async ({
    request,
  }) => {
    tagTest('REQ-131', 4);
    const rogueId = base + 3;
    const payload = templatePayload({
      id: rogueId,
      name: `${name}_rogue`,
      event: 'REJECTED',
      time,
    });
    const raw = JSON.stringify(payload);

    const unsigned = await request.post(`${BASE_URL}/api/webhooks/whatsapp`, {
      headers: { 'content-type': 'application/json' },
      data: raw,
    });
    expect(unsigned.status()).toBe(403);

    const wrong = await request.post(`${BASE_URL}/api/webhooks/whatsapp`, {
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': signWebhookBody(raw, 'not-the-secret'),
      },
      data: raw,
    });
    expect(wrong.status()).toBe(403);

    const id = entityId(rogueId, 'REJECTED', time);
    expect(await countIncidents(id)).toBe(0);
    expect(await countAlerts(id)).toBe(0);
  });

  superAdminTest(
    '[REQ-131][AC4] US-B4.4: the incident shows on the incidents page',
    async ({ page }, testInfo) => {
      tagTest('REQ-131', 4);
      if (!(await isAuthenticated(page))) {
        if (process.env.CI) throw new Error('Expected a super-admin session');
        testInfo.skip(true, 'super-admin auth missing (local only)');
      }
      await page.goto('/dashboard/incidents?kind=whatsapp_template_status');
      await expect(
        page.getByText('WhatsApp template status').first()
      ).toBeVisible({
        timeout: 30_000,
      });
      await evidenceShot(page, 'REQ-131', 4, 'template-status-incident');
    }
  );
});

test.describe('[REQ-131] Admin WhatsApp notification channel', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  const KEY = 'notification-preferences';
  let original: any = null;
  const auditsBefore = { count: 0 };

  test.beforeAll(async () => {
    original = await withMongo((db) =>
      db.collection('systemsettings').findOne({ key: KEY })
    );
    auditsBefore.count = await withMongo((db) =>
      db.collection('auditlogs').countDocuments({
        action: 'settings.update',
        resourceId: KEY,
      })
    );
  });

  test.afterAll(async () => {
    await withMongo(async (db) => {
      if (original) {
        await db
          .collection('systemsettings')
          .replaceOne({ key: KEY }, original);
      } else {
        await db.collection('systemsettings').deleteOne({ key: KEY });
      }
      await db.collection('auditlogs').deleteMany({
        action: 'settings.update',
        resourceId: KEY,
        'details.adminWhatsapp': { $exists: true },
      });
    });
  });

  superAdminTest(
    '[REQ-131][AC5] US-B4.4: a super-admin switches Admin WhatsApp on and the setting and an audit entry are saved',
    async ({ page }, testInfo) => {
      tagTest('REQ-131', 5);
      if (!(await isAuthenticated(page))) {
        if (process.env.CI) throw new Error('Expected a super-admin session');
        testInfo.skip(true, 'super-admin auth missing (local only)');
      }
      await page.goto('/dashboard/settings');
      await page.getByRole('tab', { name: 'Notifications' }).click();
      const sw = page.getByTestId('admin-whatsapp-switch');
      await expect(sw).toBeVisible({ timeout: 30_000 });
      // Off by default.
      await expect(sw).toHaveAttribute('aria-checked', 'false');

      await sw.click();
      await expect(sw).toHaveAttribute('aria-checked', 'true');
      await evidenceShot(page, 'REQ-131', 5, 'admin-whatsapp-switch-on');
      await page.getByRole('button', { name: 'Save Preferences' }).click();
      // The saved setting is the proof (the toast comes and goes).
      await pollForDoc(
        'systemsettings',
        { key: KEY, 'value.adminWhatsapp': true },
        { timeoutMs: 15_000 }
      );

      const doc: any = await withMongo((db) =>
        db.collection('systemsettings').findOne({ key: KEY })
      );
      expect(doc.value.adminWhatsapp).toBe(true);

      const audit = await pollForDoc('auditlogs', {
        action: 'settings.update',
        resourceId: KEY,
        'details.adminWhatsapp.after': true,
      });
      expect(audit).toBeTruthy();
      expect(audit.details.adminWhatsapp.before).toBe(false);

      // It persists across a reload.
      await page.reload();
      await page.getByRole('tab', { name: 'Notifications' }).click();
      await expect(page.getByTestId('admin-whatsapp-switch')).toHaveAttribute(
        'aria-checked',
        'true'
      );
    }
  );
});
