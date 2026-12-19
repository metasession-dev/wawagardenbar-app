/**
 * @requirement REQ-142 — the first `order_status_update` template is retired.
 * Meta can never approve it (the body ends with a variable), and nothing sent
 * it. Only `order_status_update_v2` exists.
 */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import { join } from 'path';
import { WhatsAppService } from '@/lib/whatsapp';
import * as builders from '@/lib/whatsapp-template-params';
import { TEMPLATE_CATEGORIES } from '@/lib/notification-templates';
import {
  catalogueEntryForTemplate,
  WHATSAPP_NOTIFICATION_CATALOGUE,
} from '@/lib/whatsapp-notification-catalogue';

describe('[REQ-142][AC2] order_status_update v1 is retired', () => {
  it('has no category entry, JSON definition, sender or param builder', () => {
    expect(TEMPLATE_CATEGORIES).not.toHaveProperty('order_status_update');
    expect(
      existsSync(
        join(
          process.cwd(),
          'docs',
          'whatsapp-templates',
          'order_status_update.json'
        )
      )
    ).toBe(false);
    expect(
      (WhatsAppService as unknown as Record<string, unknown>)
        .sendOrderStatusWhatsApp
    ).toBeUndefined();
    expect(
      (builders as Record<string, unknown>).orderStatusUpdateParams
    ).toBeUndefined();
  });

  it('keeps v2 as the only order status template', () => {
    expect(TEMPLATE_CATEGORIES).toHaveProperty('order_status_update_v2');
    const entry = catalogueEntryForTemplate('order_status_update_v2');
    expect(entry?.key).toBe('order_status');
    expect(entry?.templates).toEqual(['order_status_update_v2']);
    for (const e of WHATSAPP_NOTIFICATION_CATALOGUE) {
      expect(e.templates).not.toContain('order_status_update');
    }
  });
});
