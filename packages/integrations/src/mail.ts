// Email and WhatsApp outbound message adapters (23.2, 23.3, 23.5.5, T-400 to T-402).
// Never call an external provider inside an open DB transaction (assertNoOpenTransaction).
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assertNoOpenTransaction } from '@rezervate/db';

export interface Email {
  to: string;
  subject: string;
  text: string;
  /** Hotel display name shown as sender (23.3.1, T-402). */
  fromName?: string | undefined;
  /** Hotel reply-to email address (23.3.1). */
  replyTo?: string | undefined;
  /** One-click unsubscribe URL for marketing emails (23.5.5, RFC 8058). */
  listUnsubscribeUrl?: string | undefined;
}

export interface EmailSendResult {
  providerMessageId?: string | undefined;
}

export type SendEmail = (email: Email) => Promise<EmailSendResult | undefined> | Promise<void>;

export interface WhatsAppMessage {
  to: string;
  templateCode: string;
  locale: 'en' | 'id';
  text: string;
}

export interface WhatsAppSendResult {
  providerMessageId?: string | undefined;
}

export type SendWhatsApp = (message: WhatsAppMessage) => Promise<WhatsAppSendResult | undefined> | Promise<void>;

export interface MessageAdapters {
  sendEmail: SendEmail;
  sendWhatsApp?: SendWhatsApp | undefined;
}

/** Error subclass thrown when the receiving mail server or WhatsApp permanently refuses the recipient address (23.2.8). */
export class RecipientRefusedError extends Error {
  readonly refusedAddress = true;
  constructor(message: string) {
    super(message);
    this.name = 'RecipientRefusedError';
  }
}

export function isRecipientRefusedError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      ('refusedAddress' in error ? (error as { refusedAddress?: unknown }).refusedAddress === true : false),
  );
}

/**
 * Local file outbox for development and tests: writes each email with From/Reply-To/List-Unsubscribe headers.
 */
export function createOutbox(folder: string): SendEmail {
  return async ({ to, subject, text, fromName, replyTo, listUnsubscribeUrl }) => {
    assertNoOpenTransaction('Email');
    await mkdir(folder, { recursive: true });
    const id = `outbox-${randomUUID()}`;
    const name = `${new Date().toISOString().replaceAll(':', '-')}-${id.slice(-8)}.txt`;
    const headers = [
      fromName ? `From: ${fromName}` : null,
      replyTo ? `Reply-To: ${replyTo}` : null,
      `To: ${to}`,
      `Subject: ${subject}`,
      listUnsubscribeUrl ? `List-Unsubscribe: <${listUnsubscribeUrl}>` : null,
      listUnsubscribeUrl ? 'List-Unsubscribe-Post: List-Unsubscribe=One-Click' : null,
    ].filter(Boolean);
    await writeFile(path.join(folder, name), `${headers.join('\n')}\n\n${text}\n`, { flag: 'wx' });
    return { providerMessageId: id };
  };
}

/**
 * Generic HTTP transactional email provider (Resend/Postmark-compatible JSON POST) for production delivery (23.2, 23.3.1).
 */
export function createHttpEmailProvider(config: {
  endpoint: string;
  apiKey: string;
  fromAddress: string;
  timeoutMs?: number;
}): SendEmail {
  const timeoutMs = config.timeoutMs ?? 10_000;
  return async (email) => {
    assertNoOpenTransaction('Email');
    const from = email.fromName
      ? `${email.fromName.replace(/[\r\n<>"]/g, '')} <${config.fromAddress}>`
      : config.fromAddress;
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      authorization: `Bearer ${config.apiKey}`,
    };
    const customHeaders: Record<string, string> = {};
    if (email.listUnsubscribeUrl) {
      customHeaders['List-Unsubscribe'] = `<${email.listUnsubscribeUrl}>`;
      customHeaders['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    }
    const res = await fetch(config.endpoint, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        from,
        to: [email.to],
        ...(email.replyTo ? { reply_to: email.replyTo } : {}),
        subject: email.subject,
        text: email.text,
        ...(Object.keys(customHeaders).length ? { headers: customHeaders } : {}),
      }),
    });
    const payload = (await res.json().catch(() => null)) as { id?: string; message?: string; error?: string } | null;
    if (res.status === 422 || payload?.error === 'address_refused') {
      throw new RecipientRefusedError(payload?.message ?? 'Recipient address refused');
    }
    if (!res.ok) {
      throw new Error(`Email provider HTTP ${res.status}`);
    }
    return { providerMessageId: payload?.id ?? `mail-${randomUUID()}` };
  };
}
