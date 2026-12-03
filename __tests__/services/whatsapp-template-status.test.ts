/**
 * @requirement REQ-WA-022 (REQ-131 AC4) — template status webhook, token check and template list
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const handleEvent = vi.hoisted(() => vi.fn());
vi.mock('@/services/messaging-health-service', () => ({
  MessagingHealthService: { handleTemplateStatusEvent: handleEvent },
}));
const handle = vi.hoisted(() => vi.fn());
vi.mock('@/services/whatsapp-inbound-service', () => ({
  WhatsAppInboundService: { handle },
}));
vi.mock('@/services/notification-log-service', () => ({
  NotificationLogService: { updateStatus: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  process.env.WHATSAPP_ACCESS_TOKEN = 'SECRET-TOKEN';
  process.env.WHATSAPP_PHONE_NUMBER_ID = '111';
  process.env.WHATSAPP_BUSINESS_ACCOUNT_ID = '222';
  delete process.env.WHATSAPP_APP_ID;
  process.env.WHATSAPP_APP_SECRET = 'app-secret';
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('[AC4] handleWebhook: message_template_status_update', () => {
  it('passes the change value and entry time to the health service', async () => {
    const { WhatsAppService } = await import('@/lib/whatsapp');
    const value = {
      event: 'REJECTED',
      message_template_name: 'booking_received',
      reason: 'INVALID_FORMAT',
    };
    await WhatsAppService.handleWebhook({
      entry: [
        {
          time: 1764583200,
          changes: [{ field: 'message_template_status_update', value }],
        },
      ],
    });
    expect(handleEvent).toHaveBeenCalledWith(value, 1764583200);
  });

  it('ignores a change that is not a template status update', async () => {
    const { WhatsAppService } = await import('@/lib/whatsapp');
    await WhatsAppService.handleWebhook({
      entry: [{ changes: [{ field: 'messages', value: { statuses: [] } }] }],
    });
    expect(handleEvent).not.toHaveBeenCalled();
  });

  it('keeps processing the webhook when the health service fails', async () => {
    handleEvent.mockRejectedValueOnce(new Error('boom'));
    const { WhatsAppService } = await import('@/lib/whatsapp');
    await expect(
      WhatsAppService.handleWebhook({
        entry: [
          {
            changes: [
              {
                field: 'message_template_status_update',
                value: { event: 'PAUSED', message_template_name: 'x' },
              },
              {
                field: 'messages',
                value: { messages: [{ id: 'm1', from: '1', type: 'text' }] },
              },
            ],
          },
        ],
      })
    ).resolves.toBeUndefined();
    expect(handle).toHaveBeenCalledTimes(1);
  });
});

describe('[AC4] WhatsAppService.checkToken', () => {
  it('reads validity and expiry from debug_token when the app id is set', async () => {
    process.env.WHATSAPP_APP_ID = 'app-1';
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: { is_valid: true, expires_at: 1900000000 } }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { WhatsAppService } = await import('@/lib/whatsapp');
    expect(await WhatsAppService.checkToken()).toEqual({
      isValid: true,
      expiresAtEpochSec: 1900000000,
    });
    const url = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(url).toContain('/debug_token');
  });

  it('reads validity only, and says expiry is unknown, without the app id', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }))
    );
    const { WhatsAppService } = await import('@/lib/whatsapp');
    expect(await WhatsAppService.checkToken()).toEqual({
      isValid: true,
      expiresAtEpochSec: null,
    });
  });

  it('reports an invalid token on 401 and unknown on a server error or timeout', async () => {
    const { WhatsAppService } = await import('@/lib/whatsapp');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }))
    );
    expect((await WhatsAppService.checkToken()).isValid).toBe(false);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }))
    );
    expect((await WhatsAppService.checkToken()).isValid).toBeNull();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('timeout');
      })
    );
    expect((await WhatsAppService.checkToken()).isValid).toBeNull();
  });

  // #976 review: Meta answers an expired or revoked token with HTTP 400 and
  // OAuth error 190, not 401; that must read as invalid so the alert fires.
  it('reports an invalid token on HTTP 400 with OAuth error 190', async () => {
    const { WhatsAppService } = await import('@/lib/whatsapp');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 400,
        json: async () => ({
          error: { code: 190, type: 'OAuthException', message: 'expired' },
        }),
      }))
    );
    expect((await WhatsAppService.checkToken()).isValid).toBe(false);
    // Another 400 (a bad field, say) says nothing about the token.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 400,
        json: async () => ({ error: { code: 100 } }),
      }))
    );
    expect((await WhatsAppService.checkToken()).isValid).toBeNull();
  });

  it('never returns the token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }))
    );
    const { WhatsAppService } = await import('@/lib/whatsapp');
    expect(JSON.stringify(await WhatsAppService.checkToken())).not.toContain(
      'SECRET-TOKEN'
    );
  });
});

describe('[AC3] WhatsAppService.listTemplates', () => {
  it('returns each template with its status and rejection reason', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            { name: 'receipt', language: 'en', status: 'approved' },
            {
              name: 'booking_received',
              language: 'en',
              status: 'REJECTED',
              rejected_reason: 'INVALID_FORMAT',
            },
          ],
        }),
      }))
    );
    const { WhatsAppService } = await import('@/lib/whatsapp');
    const r = await WhatsAppService.listTemplates();
    expect(r).toEqual({
      ok: true,
      templates: [
        { name: 'receipt', language: 'en', status: 'APPROVED', reason: null },
        {
          name: 'booking_received',
          language: 'en',
          status: 'REJECTED',
          reason: 'INVALID_FORMAT',
        },
      ],
    });
  });

  it('reports unavailable when Meta fails, without throwing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }))
    );
    const { WhatsAppService } = await import('@/lib/whatsapp');
    expect(await WhatsAppService.listTemplates()).toEqual({
      ok: false,
      error: 'Meta answered 500',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('x');
      })
    );
    expect((await WhatsAppService.listTemplates()).ok).toBe(false);
  });

  it('reports unavailable when the account is not configured', async () => {
    delete process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
    const { WhatsAppService } = await import('@/lib/whatsapp');
    expect((await WhatsAppService.listTemplates()).ok).toBe(false);
  });
});
