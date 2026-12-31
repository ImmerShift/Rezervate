// Payment gateway adapters (Xendit Invoice API v2 and Midtrans Snap/Core API v2).
// Open item A-07 documented provider versions:
// - Xendit Invoice API v2 & Balance API (docs version 2025-01, https://developers.xendit.co/api-reference/)
// - Midtrans Snap API v1 & Core API v2 status/notification (docs version 2025-01, https://docs.midtrans.com/)
import { createHash, timingSafeEqual } from 'node:crypto';
import { assertNoOpenTransaction } from '@rezervate/db';
import { GATEWAY_TIMEOUT_MS, WEBHOOK_MAX_CLOCK_DRIFT_SECONDS } from '@rezervate/domain';

export type PaymentEnvironment = 'sandbox' | 'production';
export type GatewayCode = 'xendit' | 'midtrans';

export interface CreateLinkInput {
  invoiceNumber: string;
  amountIdr: number;
  durationSeconds: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  description: string;
  returnUrl: string;
  webhookUrl: string;
}

export interface CreateLinkResult {
  checkoutUrl: string;
  providerTxnId: string | null;
  expiresAt: Date;
}

export interface GatewayStatusResult {
  status: 'paid' | 'pending' | 'expired' | 'failed';
  paidAmountIdr?: number;
  providerTxnId?: string;
  sanitizedPayload?: Record<string, unknown>;
}

export type WebhookVerification =
  | {
      ok: true;
      invoiceNumber: string;
      paidAmountIdr: number;
      /** "pending" means that the guest or the gateway has not finished. It changes nothing. */
      status: 'paid' | 'pending' | 'expired' | 'failed';
      providerTxnId: string;
      sanitizedPayload: Record<string, unknown>;
    }
  | { ok: false; reason: string };

export interface PaymentGatewayAdapter {
  code: string;
  keyFields: readonly string[];
  testKeys(environment: PaymentEnvironment, keys: Record<string, string>): Promise<{ ok: boolean; message: string }>;
  createPaymentLink(
    environment: PaymentEnvironment,
    keys: Record<string, string>,
    input: CreateLinkInput,
    now: Date,
  ): Promise<CreateLinkResult>;
  getPaymentStatus(
    environment: PaymentEnvironment,
    keys: Record<string, string>,
    invoiceNumber: string,
  ): Promise<GatewayStatusResult>;
  verifyWebhook(
    keys: Record<string, string>,
    headers: Record<string, string | string[] | undefined>,
    body: Record<string, unknown>,
    now: Date,
  ): WebhookVerification;
}

export type PaymentGatewayRegistry = ReadonlyMap<string, PaymentGatewayAdapter>;

const CARD_FIELD_PATTERN = /(card|pan|cvv|cvc|expir|account_number|credit_card|bank_account|eci)/i;
const DIGIT_RUN_PATTERN = /\b(?:\d[ -]*?){13,19}\b/g;

/** Removes card numbers and sensitive payment instrument fields before saving webhook payloads (3.5.8, T-39). */
export function stripCardData(input: unknown): Record<string, unknown> {
  const clean = (value: unknown, depth: number): unknown => {
    if (depth > 8 || value === null || value === undefined) return null;
    if (typeof value === 'string') return value.replace(DIGIT_RUN_PATTERN, '[redacted]');
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (Array.isArray(value)) return value.slice(0, 50).map((item) => clean(item, depth + 1));
    if (typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (CARD_FIELD_PATTERN.test(k)) continue;
        out[k] = clean(v, depth + 1);
      }
      return out;
    }
    return null;
  };
  const result = clean(input, 0);
  return result && typeof result === 'object' && !Array.isArray(result) ? (result as Record<string, unknown>) : {};
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

function headerValue(headers: Record<string, string | string[] | undefined>, name: string): string {
  const found = headers[name.toLowerCase()];
  return Array.isArray(found) ? (found[0] ?? '') : (found ?? '');
}

/** Rejects webhooks whose timestamp header drifts more than 300 seconds from server time (3.5.9). */
function checkTimestampHeader(headers: Record<string, string | string[] | undefined>, now: Date): boolean {
  const raw = headerValue(headers, 'x-callback-timestamp') || headerValue(headers, 'webhook-timestamp');
  if (!raw) return true;
  const parsedMs = /^\d{10}$/.test(raw) ? Number(raw) * 1000 : Date.parse(raw);
  if (!Number.isFinite(parsedMs)) return false;
  return Math.abs(now.getTime() - parsedMs) <= WEBHOOK_MAX_CLOCK_DRIFT_SECONDS * 1000;
}

const basicAuth = (secret: string) => `Basic ${Buffer.from(`${secret}:`).toString('base64')}`;

/** Formats a UTC Date as Midtrans Snap start_time ("YYYY-MM-DD HH:MM:SS +0000"). */
function midtransStartTime(now: Date): string {
  return `${now.toISOString().slice(0, 19).replace('T', ' ')} +0000`;
}

export function createXenditAdapter(fetchFn: typeof fetch = fetch): PaymentGatewayAdapter {
  const baseUrl = 'https://api.xendit.co';
  return {
    code: 'xendit',
    keyFields: ['secret_key', 'callback_token'],

    async testKeys(environment, keys) {
      assertNoOpenTransaction('Xendit key test');
      const secret = keys.secret_key ?? '';
      if (environment === 'sandbox' && !secret.startsWith('xnd_development_')) {
        return { ok: false, message: 'Sandbox mode requires a Xendit development secret key (xnd_development_...).' };
      }
      if (environment === 'production' && !secret.startsWith('xnd_production_')) {
        return { ok: false, message: 'Live mode requires a Xendit production secret key (xnd_production_...).' };
      }
      const res = await fetchFn(`${baseUrl}/balance`, {
        method: 'GET',
        headers: { authorization: basicAuth(secret) },
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      });
      if (res.ok) return { ok: true, message: 'Connected to Xendit.' };
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: 'Xendit refused these keys. Check the secret key.' };
      }
      throw new Error(`Xendit HTTP ${res.status}`);
    },

    async createPaymentLink(_environment, keys, input, now) {
      assertNoOpenTransaction('Xendit create invoice');
      const res = await fetchFn(`${baseUrl}/v2/invoices`, {
        method: 'POST',
        headers: {
          authorization: basicAuth(keys.secret_key ?? ''),
          'content-type': 'application/json',
        },
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
        body: JSON.stringify({
          external_id: input.invoiceNumber,
          amount: input.amountIdr,
          currency: 'IDR',
          invoice_duration: Math.max(120, Math.floor(input.durationSeconds)),
          payer_email: input.guestEmail,
          description: input.description,
          customer: {
            given_names: input.guestName,
            email: input.guestEmail,
            mobile_number: input.guestPhone,
          },
          success_redirect_url: input.returnUrl,
          failure_redirect_url: input.returnUrl,
        }),
      });
      if (!res.ok) throw new Error(`Xendit create invoice HTTP ${res.status}`);
      const json = (await res.json()) as { id?: string; invoice_url?: string; expiry_date?: string };
      if (!json.invoice_url) throw new Error('Xendit returned no invoice_url');
      return {
        checkoutUrl: json.invoice_url,
        providerTxnId: json.id ?? null,
        expiresAt: json.expiry_date
          ? new Date(json.expiry_date)
          : new Date(now.getTime() + input.durationSeconds * 1000),
      };
    },

    async getPaymentStatus(_environment, keys, invoiceNumber) {
      assertNoOpenTransaction('Xendit status check');
      const res = await fetchFn(`${baseUrl}/v2/invoices?external_id=${encodeURIComponent(invoiceNumber)}`, {
        method: 'GET',
        headers: { authorization: basicAuth(keys.secret_key ?? '') },
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Xendit status HTTP ${res.status}`);
      const list = (await res.json()) as Record<string, unknown>[];
      const latest = Array.isArray(list) ? list[0] : undefined;
      if (!latest) return { status: 'pending' };
      const rawStatus = String(latest.status ?? '').toUpperCase();
      if (rawStatus === 'PAID' || rawStatus === 'SETTLED') {
        return {
          status: 'paid',
          paidAmountIdr: Math.round(Number(latest.paid_amount ?? latest.amount ?? 0)),
          providerTxnId: String(latest.id ?? invoiceNumber),
          sanitizedPayload: stripCardData(latest),
        };
      }
      if (rawStatus === 'EXPIRED') return { status: 'expired' };
      return { status: 'pending' };
    },

    verifyWebhook(keys, headers, body, now) {
      if (!checkTimestampHeader(headers, now)) return { ok: false, reason: 'timestamp_out_of_window' };
      const token = headerValue(headers, 'x-callback-token');
      if (!safeEqual(token, keys.callback_token ?? '')) return { ok: false, reason: 'bad_token' };
      const invoiceNumber = typeof body.external_id === 'string' ? body.external_id.trim() : '';
      const rawStatus = typeof body.status === 'string' ? body.status.toUpperCase() : '';
      const amount = Math.round(Number(body.paid_amount ?? body.amount ?? Number.NaN));
      const txnId = typeof body.id === 'string' ? body.id : invoiceNumber;
      if (!invoiceNumber || !Number.isFinite(amount) || amount < 0) return { ok: false, reason: 'bad_payload' };
      const status: 'paid' | 'expired' | 'failed' =
        rawStatus === 'PAID' || rawStatus === 'SETTLED' ? 'paid' : rawStatus === 'EXPIRED' ? 'expired' : 'failed';
      return {
        ok: true,
        invoiceNumber,
        paidAmountIdr: amount,
        status,
        providerTxnId: txnId,
        sanitizedPayload: stripCardData(body),
      };
    },
  };
}

/**
 * A card payment ("capture") is paid only when the fraud check says "accept". "challenge" waits for a
 * person, so it stays pending. https://docs.midtrans.com/docs/transaction-status-cycle
 */
function midtransStatus(txStatus: string, fraud: string): 'paid' | 'pending' | 'expired' | 'failed' {
  if (fraud === 'deny') return 'failed';
  if (txStatus === 'settlement' || (txStatus === 'capture' && fraud === 'accept')) return 'paid';
  if (txStatus === 'expire') return 'expired';
  if (txStatus === 'deny' || txStatus === 'cancel' || txStatus === 'failure') return 'failed';
  return 'pending';
}

export function createMidtransAdapter(fetchFn: typeof fetch = fetch): PaymentGatewayAdapter {
  const snapBase = (env: PaymentEnvironment) =>
    env === 'production' ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
  const apiBase = (env: PaymentEnvironment) =>
    env === 'production' ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';

  return {
    code: 'midtrans',
    keyFields: ['server_key', 'client_key'],

    async testKeys(environment, keys) {
      assertNoOpenTransaction('Midtrans key test');
      const serverKey = keys.server_key ?? '';
      const res = await fetchFn(`${apiBase(environment)}/v2/rezervate-key-check/status`, {
        method: 'GET',
        headers: { authorization: basicAuth(serverKey), accept: 'application/json' },
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      });
      // Midtrans returns 404 for a valid server_key querying a non-existent order_id, and 401 for an invalid key.
      if (res.status === 404 || res.ok) return { ok: true, message: 'Connected to Midtrans.' };
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: 'Midtrans refused these keys. Check the server key.' };
      }
      throw new Error(`Midtrans HTTP ${res.status}`);
    },

    async createPaymentLink(environment, keys, input, now) {
      assertNoOpenTransaction('Midtrans Snap create');
      const durationMin = Math.max(2, Math.floor(input.durationSeconds / 60));
      const res = await fetchFn(`${snapBase(environment)}/snap/v1/transactions`, {
        method: 'POST',
        headers: {
          authorization: basicAuth(keys.server_key ?? ''),
          'content-type': 'application/json',
          accept: 'application/json',
          'x-override-notification': input.webhookUrl,
        },
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
        body: JSON.stringify({
          transaction_details: { order_id: input.invoiceNumber, gross_amount: input.amountIdr },
          customer_details: { first_name: input.guestName, email: input.guestEmail, phone: input.guestPhone },
          expiry: { start_time: midtransStartTime(now), unit: 'minutes', duration: durationMin },
          callbacks: { finish: input.returnUrl },
        }),
      });
      if (!res.ok) throw new Error(`Midtrans Snap HTTP ${res.status}`);
      const json = (await res.json()) as { token?: string; redirect_url?: string };
      if (!json.redirect_url) throw new Error('Midtrans returned no redirect_url');
      return {
        checkoutUrl: json.redirect_url,
        providerTxnId: json.token ?? null,
        expiresAt: new Date(now.getTime() + durationMin * 60 * 1000),
      };
    },

    async getPaymentStatus(environment, keys, invoiceNumber) {
      assertNoOpenTransaction('Midtrans status check');
      const res = await fetchFn(`${apiBase(environment)}/v2/${encodeURIComponent(invoiceNumber)}/status`, {
        method: 'GET',
        headers: { authorization: basicAuth(keys.server_key ?? ''), accept: 'application/json' },
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      });
      if (res.status === 404) return { status: 'pending' };
      if (!res.ok) throw new Error(`Midtrans status HTTP ${res.status}`);
      const json = (await res.json()) as Record<string, unknown>;
      const txStatus = String(json.transaction_status ?? '').toLowerCase();
      const fraud = String(json.fraud_status ?? '').toLowerCase();
      const status = midtransStatus(txStatus, fraud);
      if (status === 'paid') {
        return {
          status,
          paidAmountIdr: Math.round(Number(json.gross_amount ?? 0)),
          providerTxnId: String(json.transaction_id ?? invoiceNumber),
          sanitizedPayload: stripCardData(json),
        };
      }
      return { status };
    },

    verifyWebhook(keys, headers, body, now) {
      if (!checkTimestampHeader(headers, now)) return { ok: false, reason: 'timestamp_out_of_window' };
      const orderId = typeof body.order_id === 'string' ? body.order_id.trim() : '';
      const statusCode = typeof body.status_code === 'string' ? body.status_code : '';
      const grossAmount = typeof body.gross_amount === 'string' ? body.gross_amount : '';
      const signature = typeof body.signature_key === 'string' ? body.signature_key : '';
      if (!orderId || !statusCode || !grossAmount || !signature) return { ok: false, reason: 'bad_payload' };
      const expected = createHash('sha512')
        .update(`${orderId}${statusCode}${grossAmount}${keys.server_key ?? ''}`)
        .digest('hex');
      if (!safeEqual(signature.toLowerCase(), expected.toLowerCase())) return { ok: false, reason: 'bad_signature' };
      const amount = Math.round(Number(grossAmount));
      if (!Number.isFinite(amount) || amount < 0) return { ok: false, reason: 'bad_amount' };
      const txStatus = String(body.transaction_status ?? '').toLowerCase();
      const fraud = String(body.fraud_status ?? '').toLowerCase();
      const status = midtransStatus(txStatus, fraud);
      return {
        ok: true,
        invoiceNumber: orderId,
        paidAmountIdr: amount,
        status,
        providerTxnId: typeof body.transaction_id === 'string' ? body.transaction_id : orderId,
        sanitizedPayload: stripCardData(body),
      };
    },
  };
}

/** Default registry containing all gateways supported by Rezervate (7.4.9, 7.4.12). */
export function defaultPaymentGateways(fetchFn: typeof fetch = fetch): PaymentGatewayRegistry {
  const xendit = createXenditAdapter(fetchFn);
  const midtrans = createMidtransAdapter(fetchFn);
  return new Map<string, PaymentGatewayAdapter>([
    [xendit.code, xendit],
    [midtrans.code, midtrans],
  ]);
}
