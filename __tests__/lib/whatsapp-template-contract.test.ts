/**
 * @requirement REQ-115 (AC6, AC11) — template contract test.
 *
 * Each docs/whatsapp-templates/<name>.json is the source of truth for a
 * template. For every one: the parameter builder returns exactly the number
 * of header / body / button variables the template declares, and the
 * template key exists in TEMPLATE_CATEGORIES with the same category.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import * as builders from '@/lib/whatsapp-template-params';
import { TEMPLATE_CATEGORIES } from '@/lib/notification-templates';
import type { WhatsAppTemplateParams } from '@/lib/whatsapp';

const DIR = join(process.cwd(), 'docs', 'whatsapp-templates');

interface TemplateJson {
  name: string;
  language: string;
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  builder: keyof typeof builders;
  header: { format: string; text: string; example: string[] } | null;
  body: { text: string; example: string[] };
  footer: string | null;
  buttons: Array<{
    type: string;
    text: string;
    url?: string;
    example?: string[];
  }>;
}

const CATEGORY_MAP = {
  UTILITY: 'transactional',
  MARKETING: 'marketing',
  AUTHENTICATION: 'authentication',
} as const;

const HOURS = { open: '11:00', close: '23:00', closed: false };
const WEEK = {
  monday: HOURS,
  tuesday: HOURS,
  wednesday: HOURS,
  thursday: HOURS,
  friday: HOURS,
  saturday: HOURS,
  sunday: HOURS,
};

// One representative input per builder.
const SAMPLE_CALLS: Record<string, () => WhatsAppTemplateParams> = {
  orderConfirmationParams: () =>
    builders.orderConfirmationParams({
      orderNumber: '1234',
      total: '₦5,500',
      estimatedTime: '25 minutes',
    }),
  orderStatusUpdateV2Params: () =>
    builders.orderStatusUpdateV2Params({
      orderNumber: '1234',
      statusText: 'ready for pickup',
      trackingSuffix: '665a1b2c3d4e5f6a7b8c9d0e?t=1893456000.sig',
    }),
  receiptParams: () =>
    builders.receiptParams({
      orderNumber: '1234',
      orderId: '665a1b2c3d4e5f6a7b8c9d0e',
      itemsList: '2× Goat Stew',
      total: '₦5,500',
      paymentMethod: 'Card',
      pointsEarned: '55',
    }),
  rewardEarnedParams: () =>
    builders.rewardEarnedParams({
      firstName: 'Ada',
      pointsEarned: '55',
      newBalance: '420',
      nairaEquivalent: '₦4,200',
    }),
  rewardExpiringSoonParams: () =>
    builders.rewardExpiringSoonParams({
      firstName: 'Ada',
      expiringPoints: '100',
      daysRemaining: '7',
      nairaEquivalent: '₦1,000',
    }),
  paymentLinkParams: () =>
    builders.paymentLinkParams({
      firstName: 'Ada',
      amount: '₦12,500',
      accessCode: '0peioxfhpn',
      expiresInMinutes: '25',
    }),
  supportReplyParams: () =>
    builders.supportReplyParams({
      ticketNumber: 'TKT-1',
      customerName: 'Ada Obi',
      subject: 'Missing item',
      reply: 'Done',
    }),
  paymentConfirmationParams: () =>
    builders.paymentConfirmationParams({
      amount: '₦12,500',
      cardLast4: '1234',
    }),
  bankTransferDetailsParams: () =>
    builders.bankTransferDetailsParams({
      amount: '₦12,500',
      accountNumber: '9019823745',
      accountName: 'Wawa Garden Bar',
      bankName: 'Wema Bank',
      expiresInHours: '2',
    }),
  orderCancelledParams: () =>
    builders.orderCancelledParams({
      orderNumber: 'WG2611260001',
      refundSentence: 'A full refund of ₦5,000 is on its way.',
    }),
  refundProcessedParams: () =>
    builders.refundProcessedParams({
      amountText: '₦5,000',
      orderNumber: 'WG2611260001',
    }),
  bookingReceivedParams: () =>
    builders.bookingReceivedParams({
      customerName: 'Adaeze',
      typeLabel: 'table',
      guestsText: '4 guests',
      whenText: 'Sat 6 Dec at 7:00 PM',
      bookingNumber: 'BK-0001',
    }),
  bookingUpdateParams: () =>
    builders.bookingUpdateParams({
      customerName: 'Adaeze',
      bookingNumber: 'BK-0001',
      bookingId: '65f0c0ffee',
      updateText: 'Good news: your booking is confirmed.',
    }),
  welcomeNewUserParams: () => builders.welcomeNewUserParams(WEEK),
  welcomeBackParams: () => builders.welcomeBackParams({ firstName: 'Ada' }),
  accountRecoveryParams: () => builders.accountRecoveryParams('+2348099994567'),
  staffAlertParams: () =>
    builders.staffAlertParams({
      label: 'New booking request',
      reference: 'BK-0042',
      minutesWaiting: 12,
      path: 'bookings/665a1b2c3d4e5f6a7b8c9d0e',
    }),
};

/** Number of distinct `{{n}}` variables in a template string. */
function countVariables(text: string | undefined | null): number {
  if (!text) return 0;
  return new Set(text.match(/\{\{\d+\}\}/g) ?? []).size;
}

const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const templates: TemplateJson[] = files.map((f) =>
  JSON.parse(readFileSync(join(DIR, f), 'utf8'))
);

describe('REQ-115 WhatsApp template contract', () => {
  it('[US-01.6] there is a JSON definition for every template in the doc', () => {
    expect(templates.length).toBe(17);
    const doc = readFileSync(
      join(process.cwd(), 'docs', 'whatsapp-templates.md'),
      'utf8'
    );
    const documented = [...doc.matchAll(/^## \d+\. `([a-z0-9_]+)`/gm)].map(
      (m) => m[1]
    );
    expect(templates.map((t) => t.name).sort()).toEqual(documented.sort());
  });

  it('every JSON file is named after its template', () => {
    expect(files.sort()).toEqual(templates.map((t) => `${t.name}.json`).sort());
  });

  describe.each(templates.map((t) => [t.name, t] as const))(
    '%s',
    (_name, template) => {
      it('[US-01.6] exists in TEMPLATE_CATEGORIES with the same category', () => {
        expect(TEMPLATE_CATEGORIES[template.name]).toBe(
          CATEGORY_MAP[template.category]
        );
      });

      it('[US-01.6] its builder returns exactly the declared header/body/button variable counts', () => {
        const sample = SAMPLE_CALLS[template.builder];
        expect(
          sample,
          `no sample call for builder ${template.builder}`
        ).toBeDefined();
        const params = sample();

        const declaredHeader = countVariables(template.header?.text);
        const declaredBody = countVariables(template.body.text);
        const declaredButtons = template.buttons
          .map((b, index) => ({ index, count: countVariables(b.url) }))
          .filter((b) => b.count > 0);

        expect(params.headerParams?.length ?? 0).toBe(declaredHeader);
        expect(params.bodyParams.length).toBe(declaredBody);
        expect(
          (params.buttonParams ?? []).map((b) => ({
            index: b.index,
            count: b.params.length,
          }))
        ).toEqual(declaredButtons);
      });

      it('declares example values for every variable (Meta requires samples)', () => {
        expect(template.body.example.length).toBe(
          countVariables(template.body.text)
        );
        if (template.header) {
          expect(template.header.example.length).toBe(
            countVariables(template.header.text)
          );
        }
      });

      it('[AC6] uses only the production host in button URLs', () => {
        for (const button of template.buttons) {
          if (button.url && button.url.startsWith('http')) {
            // REQ-123 — `payment_link` opens the Paystack hosted checkout; every
            // other button stays on the production host.
            const allowed =
              template.name === 'payment_link'
                ? 'https://checkout.paystack.com/'
                : 'https://app.wawagardenbar.com/';
            expect(button.url.startsWith(allowed)).toBe(true);
          }
        }
      });
    }
  );

  it('[AC6] the doc has no apex-domain URLs', () => {
    const doc = readFileSync(
      join(process.cwd(), 'docs', 'whatsapp-templates.md'),
      'utf8'
    );
    expect(doc).not.toMatch(/https:\/\/wawagardenbar\.com/);
  });

  // #1208 — Meta rejects a body that starts or ends with a variable.
  it('#1208 — no template body starts or ends with a placeholder', () => {
    for (const t of templates) {
      const body = t.body.text.trim();
      expect(
        /^\{\{\d+\}\}/.test(body),
        `${t.name} starts with a variable`
      ).toBe(false);
      expect(
        /\{\{\d+\}\}[\s.!?,:;]*$/.test(body),
        `${t.name} ends with a variable`
      ).toBe(false);
    }
  });

  it('the event button of both welcome templates targets /book', () => {
    for (const name of ['welcome_new_user', 'welcome_back']) {
      const t = templates.find((x) => x.name === name)!;
      expect(
        t.buttons.some((b) => b.url === 'https://app.wawagardenbar.com/book')
      ).toBe(true);
    }
  });

  // REQ-142 (AC4) — Meta allows no emoji in a header or a button label.
  it('REQ-142 AC4 — templates Meta reviewed carry no emoji in headers or button labels', () => {
    const emoji =
      /[\u{1F000}-\u{1FFFF}\u{2190}-\u{2BFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
    for (const name of [
      'bank_transfer_details',
      'payment_confirmation',
      'reward_expiring_soon',
      'welcome_new_user',
      'welcome_back',
    ]) {
      const t = templates.find((x) => x.name === name)!;
      expect(emoji.test(t.header?.text ?? ''), `${name} header`).toBe(false);
      for (const b of t.buttons) {
        expect(emoji.test(b.text), `${name} button ${b.text}`).toBe(false);
      }
    }
  });

  it('REQ-142 AC4 — the welcome templates are no longer marked as held', () => {
    for (const name of ['welcome_new_user', 'welcome_back']) {
      const t = templates.find((x) => x.name === name)! as unknown as Record<
        string,
        unknown
      >;
      expect(t.holdUntil).toBeUndefined();
    }
  });

  it('REQ-142 AC1 — both welcome builders send the Chat with Staff payload on button 2', () => {
    for (const params of [
      builders.welcomeNewUserParams(WEEK),
      builders.welcomeBackParams({ firstName: 'Ada' }),
    ]) {
      expect(params.quickReplyPayloads).toEqual([
        { index: 2, payload: 'chat_with_staff' },
      ]);
    }
    const quick = templates
      .find((x) => x.name === 'welcome_new_user')!
      .buttons.map((b) => b.type);
    expect(quick[2]).toBe('QUICK_REPLY');
  });
});
