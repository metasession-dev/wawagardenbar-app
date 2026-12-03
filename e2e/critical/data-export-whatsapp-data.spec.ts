/**
 * @requirement REQ-131 — WhatsApp compliance, retention and messaging health (WA-14)
 * @srs REQ-PRIVACY-004, REQ-PRIVACY-005, REQ-PRIVACY-006
 *
 * AC1: the customer's export carries their bookings, refunds, tickets,
 * notification logs and inbound messages (matched by id and by their verified
 * phone, so a message sent before the account link is included) and never
 * another customer's; an approved deletion removes their messages, tickets,
 * bookings and logs and keeps their order with the user reference and guest
 * contact details cleared.
 * AC2: content older than 12 months is cleared by the retention job, newer
 * content is untouched, and a second run changes nothing.
 *
 * US-A4.12, US-A4.13.
 *
 * Transport note for AC2: the retention service has no screen; it is run
 * in-process against the test database and its result is read from Mongo.
 * Everything created is removed in afterAll.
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
  type SeededCustomerForSession,
} from '../helpers/customer-auth';
import { seedBooking, cleanupBookings } from '../helpers/booking-seed';
import {
  cleanupCompliance,
  countByIds,
  daysAgo,
  monthsAgo,
  newCreated,
  readByIds,
  runRetentionPurge,
  seedDeletionRequest,
  seedIncomingMessage,
  seedNotificationLog,
  seedOrderFor,
  seedRefundFor,
  seedSupportTicket,
} from '../helpers/whatsapp-compliance-seed';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

test.describe('[REQ-131] export and deletion cover the WhatsApp programme data', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  const created = newCreated();
  let owner: SeededCustomerForSession;
  let other: SeededCustomerForSession;
  const ids: Record<string, any> = {};

  test.beforeAll(async () => {
    owner = await seedVerifiedCustomer();
    other = await seedVerifiedCustomer();

    // The owner's data: one of each, plus rows that carry only their phone.
    const booking = await seedBooking({
      userId: owner._id,
      phone: owner.phone,
    });
    ids.booking = booking.id;
    const order = await seedOrderFor(created, {
      userId: owner._id,
      guestName: 'E2E131 Guest',
      guestPhone: owner.phone,
      guestEmail: 'e2e131-guest@e2e.local',
      street: '12 Marina Road',
    });
    ids.order = order.id;
    ids.refund = await seedRefundFor(created, order);
    ids.ticket = await seedSupportTicket(created, {
      userId: owner._id,
      customerPhone: owner.phone,
    });
    ids.phoneOnlyTicket = await seedSupportTicket(created, {
      userId: null,
      customerPhone: owner.phone,
    });
    ids.log = await seedNotificationLog(created, {
      templateKey: 'receipt',
      userId: owner._id,
    });
    ids.message = await seedIncomingMessage(created, {
      from: owner.phone,
      userId: owner._id,
    });
    // Sent before the account link: no userId, only the phone.
    ids.phoneOnlyMessage = await seedIncomingMessage(created, {
      from: owner.phone,
      userId: null,
    });

    // The other customer's data must never appear for the owner.
    const otherBooking = await seedBooking({
      userId: other._id,
      phone: other.phone,
    });
    ids.otherBooking = otherBooking.id;
    ids.otherMessage = await seedIncomingMessage(created, {
      from: other.phone,
      userId: other._id,
    });
    ids.otherTicket = await seedSupportTicket(created, {
      userId: other._id,
      customerPhone: other.phone,
    });
    ids.otherLog = await seedNotificationLog(created, {
      templateKey: 'receipt',
      userId: other._id,
    });
    const otherOrder = await seedOrderFor(created, { userId: other._id });
    ids.otherOrder = otherOrder.id;
    ids.otherRefund = await seedRefundFor(created, otherOrder);
  });

  test.afterAll(async () => {
    await cleanupBookings([owner._id, other._id]);
    await cleanupCompliance(created, { userIds: [owner._id, other._id] });
    await cleanupSeededCustomer(owner);
    await cleanupSeededCustomer(other);
  });

  test('[REQ-131][AC1] US-A4.12: the export carries every kind of data and nothing of another customer', async ({
    browser,
  }) => {
    tagTest('REQ-131', 1);
    const context = await browser.newContext();
    await attachCustomerSessionToContext(context, owner, BASE_URL);
    const res = await context.request.get(`${BASE_URL}/api/user/export`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    await context.close();

    const idsOf = (rows: any[]) => rows.map((r) => String(r._id));

    expect(body.userId).toBe(owner._id);
    expect(idsOf(body.bookings)).toContain(String(ids.booking));
    expect(idsOf(body.refunds)).toContain(String(ids.refund));
    expect(idsOf(body.supportTickets)).toEqual(
      expect.arrayContaining([String(ids.ticket), String(ids.phoneOnlyTicket)])
    );
    expect(idsOf(body.notificationLog)).toContain(String(ids.log));
    // The message sent from the verified phone before the link is included.
    expect(idsOf(body.incomingMessages)).toEqual(
      expect.arrayContaining([
        String(ids.message),
        String(ids.phoneOnlyMessage),
      ])
    );
    expect(idsOf(body.orders)).toContain(String(ids.order));

    // Nothing of the other customer, in any collection.
    const everything = JSON.stringify(body);
    for (const key of [
      'otherBooking',
      'otherMessage',
      'otherTicket',
      'otherLog',
      'otherOrder',
      'otherRefund',
    ]) {
      expect(everything).not.toContain(String(ids[key]));
    }
    expect(everything).not.toContain(other.phone);
  });

  test('[REQ-131][AC1] US-A4.13: an unauthenticated export is refused', async ({
    request,
  }) => {
    tagTest('REQ-131', 1);
    const res = await request.get(`${BASE_URL}/api/user/export`);
    expect(res.status()).toBe(401);
  });

  superAdminTest(
    '[REQ-131][AC1] US-A4.13: an approved deletion removes content, anonymises the order and leaves the other customer alone',
    async ({ page }, testInfo) => {
      tagTest('REQ-131', 1);
      if (!(await isAuthenticated(page))) {
        if (process.env.CI) throw new Error('Expected a super-admin session');
        testInfo.skip(true, 'super-admin auth missing (local only)');
      }
      await seedDeletionRequest(created, owner);

      await page.goto('/dashboard/settings/data-requests');
      const row = page.locator('tr', { hasText: owner.email });
      await expect(row).toBeVisible({ timeout: 30_000 });
      await row.getByRole('button', { name: /Delete Data/ }).click();
      await evidenceShot(page, 'REQ-131', 1, 'deletion-confirmation');
      await page.getByRole('button', { name: 'Delete Account' }).click();
      await expect(row.getByText('Processed')).toBeVisible({ timeout: 30_000 });
      await evidenceShot(page, 'REQ-131', 1, 'deletion-processed');

      await withMongo(async (db) => {
        const { ObjectId } = await import('mongodb');
        // The user and the content are gone.
        expect(
          await db
            .collection('users')
            .countDocuments({ _id: new ObjectId(owner._id) })
        ).toBe(0);
      });
      expect(await countByIds('bookings', [ids.booking])).toBe(0);
      expect(
        await countByIds('supporttickets', [ids.ticket, ids.phoneOnlyTicket])
      ).toBe(0);
      expect(await countByIds('notificationlogs', [ids.log])).toBe(0);
      expect(
        await countByIds('incomingmessages', [
          ids.message,
          ids.phoneOnlyMessage,
        ])
      ).toBe(0);

      // The order and refund stay, with the person removed.
      const [order] = await readByIds('orders', [ids.order]);
      expect(order).toBeTruthy();
      expect(order.userId).toBeUndefined();
      expect(order.guestName).toBeUndefined();
      expect(order.guestPhone).toBeUndefined();
      expect(order.guestEmail).toBeUndefined();
      expect(order.deliveryDetails.address.street).toBe('[removed]');
      expect(order.deliveryDetails.address.street2).toBeUndefined();
      expect(order.deliveryDetails.deliveryInstructions).toBeUndefined();
      expect(await countByIds('refunds', [ids.refund])).toBe(1);

      // The other customer's data is untouched.
      expect(await countByIds('bookings', [ids.otherBooking])).toBe(1);
      expect(await countByIds('incomingmessages', [ids.otherMessage])).toBe(1);
      expect(await countByIds('supporttickets', [ids.otherTicket])).toBe(1);
      expect(await countByIds('notificationlogs', [ids.otherLog])).toBe(1);
      expect(await countByIds('orders', [ids.otherOrder])).toBe(1);
      expect(await countByIds('refunds', [ids.otherRefund])).toBe(1);

      // The audit entry records counts, no personal data.
      const audit: any = await withMongo((db) =>
        db.collection('auditlogs').findOne({
          action: 'user.delete',
          resourceId: owner._id,
        })
      );
      expect(audit).toBeTruthy();
      expect(audit.details.counts).toMatchObject({
        incomingMessages: 2,
        supportTickets: 2,
        bookings: 1,
        notificationLogs: 1,
        orders: 1,
      });
      const auditText = JSON.stringify(audit);
      expect(auditText).not.toContain(owner.phone);
      expect(auditText).not.toContain(owner.email);
    }
  );
});

test.describe('[REQ-131] twelve-month retention', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  const created = newCreated();
  const ids: Record<string, any> = {};

  test.beforeAll(async () => {
    const now = new Date();
    ids.oldMessage = await seedIncomingMessage(created, {
      from: '+2348000001313',
      body: 'e2e131 thirteen months old',
      receivedAt: monthsAgo(13, now),
    });
    ids.newMessage = await seedIncomingMessage(created, {
      from: '+2348000001313',
      body: 'e2e131 eleven months old',
      receivedAt: monthsAgo(11, now),
    });
    ids.oldLog = await seedNotificationLog(created, {
      templateKey: 'e2e131-retention',
      status: 'delivered',
      attemptedAt: monthsAgo(13, now),
      bodyText: 'e2e131 old text',
    });
    ids.newLog = await seedNotificationLog(created, {
      templateKey: 'e2e131-retention',
      status: 'delivered',
      attemptedAt: daysAgo(30, now),
      bodyText: 'e2e131 recent text',
    });
  });

  test.afterAll(async () => {
    await cleanupCompliance(created);
  });

  test('[REQ-131][AC2] content older than 12 months is cleared, newer content stays, and a second run changes nothing', async () => {
    tagTest('REQ-131', 2);

    const first = await runRetentionPurge();
    expect(first.incomingMessages).toBeGreaterThanOrEqual(1);
    expect(first.notificationLogs).toBeGreaterThanOrEqual(1);

    const [oldMessage] = await readByIds('incomingmessages', [ids.oldMessage]);
    expect(oldMessage).toBeTruthy(); // the row stays
    expect(oldMessage.body).toBeNull();
    expect(oldMessage.contentPurgedAt).toBeTruthy();
    expect(oldMessage.from).toBe('+2348000001313'); // metadata stays

    const [oldLog] = await readByIds('notificationlogs', [ids.oldLog]);
    expect(oldLog).toBeTruthy();
    expect(oldLog.templateParams).toBeNull();
    expect(oldLog.contentPurgedAt).toBeTruthy();
    expect(oldLog.status).toBe('delivered'); // status and counts stay
    expect(oldLog.templateKey).toBe('e2e131-retention');

    const [newMessage] = await readByIds('incomingmessages', [ids.newMessage]);
    expect(newMessage.body).toBe('e2e131 eleven months old');
    expect(newMessage.contentPurgedAt).toBeNull();
    const [newLog] = await readByIds('notificationlogs', [ids.newLog]);
    expect(newLog.templateParams.body[0]).toBe('e2e131 recent text');
    expect(newLog.contentPurgedAt).toBeNull();

    // A second run finds nothing more to clear.
    const stamped = oldMessage.contentPurgedAt;
    const second = await runRetentionPurge();
    expect(second).toEqual({ incomingMessages: 0, notificationLogs: 0 });
    const [again] = await readByIds('incomingmessages', [ids.oldMessage]);
    expect(String(again.contentPurgedAt)).toBe(String(stamped));
  });
});
