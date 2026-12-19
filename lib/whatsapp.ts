import {
  SUPPRESSED_ADMIN_DISABLED,
  isTemplateSuppressed,
} from '@/lib/whatsapp-send-gate';
export interface WhatsAppResult {
  success: boolean;
  message?: string;
  errorCode?: string;
  messageId?: string;
  details?: any;
}

/**
 * REQ-115 — template parameters by component. `bodyParams` fill the body
 * `{{n}}` variables, `headerParams` the header's, and each `buttonParams`
 * entry fills the dynamic-URL variable of the button at `index`.
 */
export interface WhatsAppTemplateParams {
  headerParams?: string[];
  bodyParams: string[];
  buttonParams?: { index: number; params: string[] }[];
  /**
   * REQ-142 — payload carried by a quick-reply button, so the reply is routed
   * by this id and not by the button's title. `index` counts every button on
   * the template, in order.
   */
  quickReplyPayloads?: { index: number; payload: string }[];
}

/** Legacy callers pass a plain `string[]`, treated as body params. */
export function toTemplateParams(
  parameters: string[] | WhatsAppTemplateParams
): WhatsAppTemplateParams {
  return Array.isArray(parameters) ? { bodyParams: parameters } : parameters;
}

export function buildTemplateComponents(
  parameters: string[] | WhatsAppTemplateParams
) {
  const { headerParams, bodyParams, buttonParams, quickReplyPayloads } =
    toTemplateParams(parameters);
  const asText = (params: string[]) =>
    params.map((param) => ({ type: 'text', text: param }));
  const components: Array<Record<string, unknown>> = [];
  if (headerParams && headerParams.length > 0) {
    components.push({ type: 'header', parameters: asText(headerParams) });
  }
  // Body component kept even when empty so existing sends are unchanged.
  components.push({ type: 'body', parameters: asText(bodyParams) });
  for (const button of buttonParams ?? []) {
    components.push({
      type: 'button',
      sub_type: 'url',
      index: String(button.index),
      parameters: asText(button.params),
    });
  }
  for (const button of quickReplyPayloads ?? []) {
    components.push({
      type: 'button',
      sub_type: 'quick_reply',
      index: String(button.index),
      parameters: [{ type: 'payload', payload: button.payload }],
    });
  }
  return components;
}

const PHONE_ERROR_HINT = /recipient|phone number|wa_id/i;

/**
 * REQ-115 (D17) — Meta uses code 100 for any invalid parameter. Report
 * INVALID_PHONE only when Meta's detail names the recipient; anything else
 * (PIN format, template component) is a SEND_FAILED so the user is not told
 * their number is wrong.
 */
export function classifyInvalidParameterError(
  errorData: WhatsAppErrorResponse
): {
  errorCode: 'INVALID_PHONE' | 'SEND_FAILED';
  message: string;
} {
  const detail = errorData.error.error_data?.details ?? '';
  if (PHONE_ERROR_HINT.test(detail)) {
    return {
      errorCode: 'INVALID_PHONE',
      message: 'Invalid phone number format',
    };
  }
  console.error('WhatsApp invalid-parameter error (not phone related):', {
    details: detail,
    message: errorData.error.message,
    fbtrace_id: errorData.error.fbtrace_id,
  });
  return {
    errorCode: 'SEND_FAILED',
    message: 'Failed to send WhatsApp message',
  };
}

interface WhatsAppMessageResponse {
  messaging_product: string;
  contacts: Array<{
    input: string;
    wa_id: string;
  }>;
  messages: Array<{
    id: string;
  }>;
}

interface WhatsAppErrorResponse {
  error: {
    message: string;
    type: string;
    code: number;
    error_data?: {
      details: string;
    };
    error_subcode?: number;
    fbtrace_id: string;
  };
}

export const DEFAULT_API_VERSION = 'v23.0';

/**
 * WhatsApp Cloud API Service
 * Handles sending verification PINs and other messages via WhatsApp Business API
 */
export class WhatsAppService {
  private static get phoneNumberId(): string {
    return process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  }

  private static get accessToken(): string {
    return process.env.WHATSAPP_ACCESS_TOKEN || '';
  }

  private static get apiVersion(): string {
    return process.env.WHATSAPP_API_VERSION || DEFAULT_API_VERSION;
  }

  private static get apiUrl(): string {
    const baseUrl =
      process.env.WHATSAPP_API_URL || 'https://graph.facebook.com';
    return `${baseUrl}/${this.apiVersion}/${this.phoneNumberId}/messages`;
  }

  private static get webhookVerifyToken(): string {
    return process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '';
  }

  private static get isEnabled(): boolean {
    return process.env.ENABLE_WHATSAPP_NOTIFICATIONS === 'true';
  }

  /**
   * Send a message using WhatsApp template
   */
  static async sendMessage(
    to: string,
    templateName: string,
    parameters: string[] | WhatsAppTemplateParams
  ): Promise<WhatsAppResult> {
    // REQ-125 (ADR-014) — the one gate for the admin notification switches.
    // The sign-in PIN is locked on and never reaches the settings read. It
    // runs before the service-enabled check so a suppressed send is recorded
    // as suppressed (not as a disabled service) in every environment.
    if (await isTemplateSuppressed(templateName)) {
      return {
        success: false,
        message: `WhatsApp template '${templateName}' is switched off by an admin`,
        errorCode: SUPPRESSED_ADMIN_DISABLED,
      };
    }

    if (!this.isEnabled) {
      console.warn('WhatsApp service is disabled');
      return {
        success: false,
        message: 'WhatsApp service is currently disabled',
        errorCode: 'SERVICE_DISABLED',
      };
    }

    if (!this.accessToken || !this.phoneNumberId) {
      console.error('WhatsApp API credentials are missing');
      return {
        success: false,
        message: 'WhatsApp service is not configured properly',
        errorCode: 'MISSING_CREDENTIALS',
      };
    }

    try {
      // Format phone number (ensure it starts with country code, no +)
      const formattedPhone = to.replace(/\D/g, '');

      const payload = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'template',
        template: {
          name: templateName,
          language: {
            code: 'en',
          },
          components: buildTemplateComponents(parameters),
        },
      };

      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorData = data as WhatsAppErrorResponse;
        console.error('WhatsApp API Error:', errorData);

        // Handle specific error codes
        // 133010 — "Account not registered": the sender number is not on the
        // Cloud API (REQ-142; caused the 2026-12 production sign-in outage).
        // A distinct code so the sign-in incident names the cause.
        if (errorData.error.code === 133010) {
          return {
            success: false,
            message:
              'The WhatsApp sender number is not registered on the Cloud API',
            errorCode: 'ACCOUNT_NOT_REGISTERED',
            details: errorData,
          };
        }

        if (errorData.error.code === 131026) {
          return {
            success: false,
            message: 'This phone number is not registered on WhatsApp',
            errorCode: 'NOT_ON_WHATSAPP',
            details: errorData,
          };
        }

        // 132001 — "Template name does not exist in the translation": what Meta
        // answers for a template that is PENDING or missing on this account
        // (REQ-123, found on UAT). 131047 is kept for the older mapping.
        if (
          errorData.error.code === 132001 ||
          errorData.error.code === 131047
        ) {
          return {
            success: false,
            message: 'Message template not found or not approved',
            errorCode: 'TEMPLATE_NOT_FOUND',
            details: errorData,
          };
        }

        if (errorData.error.code === 131048) {
          return {
            success: false,
            message: 'Template parameter count mismatch',
            errorCode: 'TEMPLATE_PARAM_ERROR',
            details: errorData,
          };
        }

        if (errorData.error.code === 4) {
          return {
            success: false,
            message: 'WhatsApp API rate limit exceeded',
            errorCode: 'QUOTA_EXCEEDED',
            details: errorData,
          };
        }

        if (errorData.error.code === 100) {
          const classified = classifyInvalidParameterError(errorData);
          return {
            success: false,
            message: classified.message,
            errorCode: classified.errorCode,
            details: errorData,
          };
        }

        // Generic error
        return {
          success: false,
          message: errorData.error.message || 'Failed to send WhatsApp message',
          errorCode: 'API_ERROR',
          details: errorData,
        };
      }

      const successData = data as WhatsAppMessageResponse;

      return {
        success: true,
        message: 'WhatsApp message sent successfully',
        messageId: successData.messages[0]?.id,
      };
    } catch (error) {
      console.error('WhatsApp Service Error:', error);
      return {
        success: false,
        message: 'An unexpected error occurred while sending WhatsApp message',
        errorCode: 'UNKNOWN_ERROR',
        details: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Send a free-form text message via WhatsApp.
   *
   * @requirement REQ-056 — Used by the inbound router for STOP opt-out
   * confirmations. Meta allows free-form replies inside the 24-hour
   * customer-service window that opens when a customer messages us, so
   * a STOP confirmation does not need a template approval. Same error
   * mapping shape as `sendMessage` so callers don't need to branch.
   */
  static async sendTextMessage(
    to: string,
    body: string
  ): Promise<WhatsAppResult> {
    if (!this.isEnabled) {
      console.warn('WhatsApp service is disabled');
      return {
        success: false,
        message: 'WhatsApp service is currently disabled',
        errorCode: 'SERVICE_DISABLED',
      };
    }

    if (!this.accessToken || !this.phoneNumberId) {
      console.error('WhatsApp API credentials are missing');
      return {
        success: false,
        message: 'WhatsApp service is not configured properly',
        errorCode: 'MISSING_CREDENTIALS',
      };
    }

    try {
      const formattedPhone = to.replace(/\D/g, '');
      const payload = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'text',
        text: { body },
      };

      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorData = data as WhatsAppErrorResponse;
        console.error('WhatsApp text-message API Error:', errorData);
        return {
          success: false,
          message: errorData.error?.message || 'Failed to send WhatsApp text',
          errorCode: 'API_ERROR',
          details: errorData,
        };
      }

      const successData = data as WhatsAppMessageResponse;
      return {
        success: true,
        message: 'WhatsApp text sent successfully',
        messageId: successData.messages[0]?.id,
      };
    } catch (error) {
      console.error('WhatsApp text-message Service Error:', error);
      return {
        success: false,
        message: 'An unexpected error occurred while sending WhatsApp text',
        errorCode: 'UNKNOWN_ERROR',
        details: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Send Verification PIN via WhatsApp
   */
  static async sendVerificationPinWhatsApp(
    phone: string,
    pin: string
  ): Promise<WhatsAppResult> {
    const templateName =
      process.env.WHATSAPP_PIN_TEMPLATE_NAME || 'verification_pin';
    // REQ-116 (AC9) — verification_pin is an AUTHENTICATION template: the code
    // goes in the body AND the Copy-code URL button (index 0). Omitting the
    // button parameter makes Meta reject the send with #131008. The Graph API
    // checks the button parameter against the template's URL button, so keep
    // index 0 aligned with the template definition.
    return this.sendMessage(phone, templateName, {
      bodyParams: [pin],
      buttonParams: [{ index: 0, params: [pin] }],
    });
  }

  /**
   * Verify webhook request from WhatsApp
   * @param mode - Webhook mode (should be 'subscribe')
   * @param token - Verification token
   * @param _challenge - Challenge string (returned by caller, not used here)
   */
  static verifyWebhook(
    mode: string,
    token: string,
    _challenge: string
  ): boolean {
    if (mode === 'subscribe' && token === this.webhookVerifyToken) {
      console.log('WhatsApp webhook verified successfully');
      return true;
    }
    console.warn('WhatsApp webhook verification failed');
    return false;
  }

  /**
   * REQ-131 (REQ-WA-021) — the Meta status of every template on this
   * environment's WhatsApp Business Account. Never throws: a Meta error or a
   * timeout returns `ok: false` so the health page shows "unavailable".
   */
  static async listTemplates(): Promise<
    | {
        ok: true;
        templates: Array<{
          name: string;
          language: string;
          status: string;
          reason: string | null;
        }>;
      }
    | { ok: false; error: string }
  > {
    const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
    if (!wabaId || !this.accessToken) {
      return { ok: false, error: 'WhatsApp account is not configured' };
    }
    const base = process.env.WHATSAPP_API_URL || 'https://graph.facebook.com';
    const templates: Array<{
      name: string;
      language: string;
      status: string;
      reason: string | null;
    }> = [];
    try {
      let after: string | null = null;
      for (let page = 0; page < 5; page++) {
        const url = new URL(
          `${base}/${this.apiVersion}/${wabaId}/message_templates`
        );
        url.searchParams.set('fields', 'name,language,status,rejected_reason');
        url.searchParams.set('limit', '200');
        if (after) url.searchParams.set('after', after);
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${this.accessToken}` },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          return { ok: false, error: `Meta answered ${res.status}` };
        }
        const body = (await res.json()) as {
          data?: Array<{
            name?: string;
            language?: string;
            status?: string;
            rejected_reason?: string;
          }>;
          paging?: { cursors?: { after?: string }; next?: string };
        };
        for (const t of body.data ?? []) {
          if (!t.name) continue;
          templates.push({
            name: t.name,
            language: t.language ?? 'en',
            status: String(t.status ?? 'UNKNOWN').toUpperCase(),
            reason:
              t.rejected_reason && t.rejected_reason !== 'NONE'
                ? t.rejected_reason
                : null,
          });
        }
        after = body.paging?.next ? (body.paging.cursors?.after ?? null) : null;
        if (!after) break;
      }
      return { ok: true, templates };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.name : 'request failed',
      };
    }
  }

  /**
   * REQ-131 (REQ-WA-022) — is the access token valid, and when does it expire?
   * With `WHATSAPP_APP_ID` and `WHATSAPP_APP_SECRET` Meta's `debug_token`
   * answers both. Without the app id only validity can be read (a cheap
   * authenticated call) and the expiry stays unknown. Never throws and never
   * logs or returns the token.
   */
  static async checkToken(): Promise<{
    isValid: boolean | null;
    expiresAtEpochSec: number | null;
  }> {
    const token = this.accessToken;
    if (!token) return { isValid: false, expiresAtEpochSec: null };
    const base = process.env.WHATSAPP_API_URL || 'https://graph.facebook.com';
    const appId = process.env.WHATSAPP_APP_ID;
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    try {
      if (appId && appSecret) {
        const url = new URL(`${base}/${this.apiVersion}/debug_token`);
        url.searchParams.set('input_token', token);
        url.searchParams.set('access_token', `${appId}|${appSecret}`);
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) return { isValid: null, expiresAtEpochSec: null };
        const body = (await res.json()) as {
          data?: { is_valid?: boolean; expires_at?: number };
        };
        if (typeof body.data?.is_valid !== 'boolean') {
          return { isValid: null, expiresAtEpochSec: null };
        }
        return {
          isValid: body.data.is_valid,
          expiresAtEpochSec:
            typeof body.data.expires_at === 'number'
              ? body.data.expires_at
              : null,
        };
      }
      const res = await fetch(
        `${base}/${this.apiVersion}/${this.phoneNumberId}?fields=id`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (res.ok) return { isValid: true, expiresAtEpochSec: null };
      // 401, or Meta's OAuth error 190 (an expired or revoked token, usually
      // answered with HTTP 400), mean the token itself is bad; any other
      // answer says nothing about the token.
      if (res.status === 401)
        return { isValid: false, expiresAtEpochSec: null };
      const body = (await res.json().catch(() => null)) as {
        error?: { code?: number };
      } | null;
      if (body?.error?.code === 190)
        return { isValid: false, expiresAtEpochSec: null };
      return { isValid: null, expiresAtEpochSec: null };
    } catch {
      return { isValid: null, expiresAtEpochSec: null };
    }
  }

  /**
   * Handle incoming webhook events from WhatsApp
   */
  static async handleWebhook(payload: any): Promise<void> {
    try {
      // REQ-116 (AC3/AC5) — log a summary only (the payload carries phone
      // numbers and message bodies) and process every entry[] / changes[].
      const values: any[] = (payload?.entry ?? [])
        .flatMap((entry: any) => entry?.changes ?? [])
        .map((change: any) => change?.value)
        .filter(Boolean);
      console.log('WhatsApp webhook received:', {
        entries: payload?.entry?.length ?? 0,
        changes: values.length,
      });

      // REQ-131 (REQ-WA-022) — `message_template_status_update` changes carry
      // the template's new Meta status. The change's `field` is lost once the
      // values are extracted, so read it from the changes themselves.
      for (const entry of payload?.entry ?? []) {
        for (const change of entry?.changes ?? []) {
          if (
            change?.field === 'message_template_status_update' &&
            change?.value
          ) {
            try {
              const { MessagingHealthService } = await import(
                '@/services/messaging-health-service'
              );
              await MessagingHealthService.handleTemplateStatusEvent(
                change.value,
                entry?.time
              );
            } catch (error) {
              console.warn(
                '[WhatsApp] template status update skipped:',
                error instanceof Error ? error.message : String(error)
              );
            }
          }
        }
      }

      for (const value of values) {
        // Check if this is a status update
        if (value.statuses) {
          const statuses = value.statuses;

          for (const status of statuses) {
            const messageId = status.id;
            const statusType = status.status; // sent, delivered, read, failed
            const timestamp = status.timestamp;
            const recipientId = status.recipient_id;

            console.log('Message status update:', {
              messageId,
              statusType,
              timestamp,
              recipientId,
            });

            // Handle failed messages
            if (statusType === 'failed') {
              const errorCode = status.errors?.[0]?.code;
              const errorTitle = status.errors?.[0]?.title;
              console.error('WhatsApp message failed:', {
                messageId,
                errorCode,
                errorTitle,
              });

              // TODO: Implement retry logic or notification to admin
            }

            // Handle delivered messages
            if (statusType === 'delivered') {
              console.log(
                'WhatsApp message delivered successfully:',
                messageId
              );
            }

            // Handle read messages
            if (statusType === 'read') {
              console.log('WhatsApp message read by user:', messageId);
            }

            // REQ-055 — reconcile NotificationLog row by messageId.
            // Lazy import avoids a circular: lib/whatsapp ↔ services depend
            // on each other through NotificationService. The lazy load also
            // means the WA module remains importable in test contexts
            // without the model boundary mocked.
            try {
              const { NotificationLogService } = await import(
                '@/services/notification-log-service'
              );
              const failureReason =
                statusType === 'failed'
                  ? (status.errors?.[0]?.title ?? null)
                  : null;
              await NotificationLogService.updateStatus(
                messageId,
                statusType,
                failureReason
              );
            } catch (error) {
              // Persistence failures are already swallowed inside
              // NotificationLogService; this outer catch protects against
              // import errors in misconfigured environments.
              console.warn(
                '[WhatsApp] NotificationLog status update skipped:',
                error instanceof Error ? error.message : String(error)
              );
            }
          }
        }

        // Check if this is an incoming message (user reply)
        if (value.messages) {
          const messages = value.messages;

          for (const message of messages) {
            const from = message.from;
            const messageId = message.id;
            const messageType = message.type;
            const timestamp = message.timestamp;

            console.log('Incoming WhatsApp message:', {
              from,
              messageId,
              messageType,
              timestamp,
            });

            // REQ-056 — route inbound through the state-machine. Lazy
            // import avoids the lib/whatsapp ↔ services circular (the
            // inbound service depends on NotificationService, which
            // depends back on this module). Same pattern REQ-055 uses
            // for NotificationLog status updates above.
            try {
              const { WhatsAppInboundService } = await import(
                '@/services/whatsapp-inbound-service'
              );
              await WhatsAppInboundService.handle(message, value);
            } catch (error) {
              console.warn(
                '[WhatsApp] inbound routing skipped:',
                error instanceof Error ? error.message : String(error)
              );
            }
          }
        }
      }
    } catch (error) {
      console.error('Error processing WhatsApp webhook:', error);
      throw error;
    }
  }

  /**
   * Send Order Confirmation via WhatsApp
   */
  static async sendOrderConfirmationWhatsApp(
    phone: string,
    orderNumber: string,
    total: number,
    estimatedTime?: number
  ): Promise<WhatsAppResult> {
    // This would use a different template for order confirmations
    // For now, we'll keep it simple and focus on PIN verification
    const templateName = 'order_confirmation';
    const params = [
      orderNumber,
      `₦${total.toLocaleString()}`,
      estimatedTime ? `${estimatedTime} minutes` : 'Soon',
    ];
    return this.sendMessage(phone, templateName, params);
  }
}
