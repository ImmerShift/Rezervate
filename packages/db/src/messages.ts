// Transactional message outbox, template resolution, opt-out handling, retries, webhooks and 24-month purge (23.2 to 23.13).
import {
  addDays,
  computeBillTotals,
  formatMessageDate,
  formatMessageRupiah,
  hotelLocalClock,
  MESSAGE_CATALOG,
  MESSAGE_PAYLOAD_RETENTION_DAYS,
  type MessageChannel,
  type MessageStatus,
  messageRetentionCutoff,
  nextAllowedSendTime,
  nextMessageRetryAt,
  renderTemplateOnce,
  resolveNextMessageStatus,
  scrubSensitiveMessageContent,
} from '@rezervate/domain';
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { type Keys, openValue, sealValue } from './encryption.ts';
import { createBookingLinkToken, createLinkSecret, deriveLinkSigningKey } from './link-secret.ts';
import {
  accounts,
  activityLogs,
  folioLines,
  guests,
  messageLogs,
  messageProviderWebhooks,
  messageTemplates,
  properties,
  reservationItems,
  reservations,
  whatsappTemplates,
} from './schema.ts';
import type { Transaction } from './tenant.ts';

/** Ensures a guest has a >= 128-bit (256-bit) random marketing stop token and returns the raw secret (23.5.5, 23.13.2). */
export async function ensureGuestStopTokenInTx(
  tx: Transaction,
  accountId: number,
  guestId: number,
  encKeys: Keys,
): Promise<string> {
  const [guest] = await tx
    .select({ id: guests.id, tokenEnc: guests.marketingStopTokenEnc })
    .from(guests)
    .where(eq(guests.id, guestId))
    .limit(1);

  if (guest?.tokenEnc) {
    try {
      return openValue(encKeys, guest.tokenEnc, {
        table: 'guests',
        column: 'marketing_stop_token_enc',
        accountId,
        rowId: guestId,
      });
    } catch {
      // Regenerate below if unreadable.
    }
  }

  const secret = createLinkSecret(); // 32 bytes = 256 bits >= 128 bits.
  const tokenEnc = sealValue(encKeys, secret.secret, {
    table: 'guests',
    column: 'marketing_stop_token_enc',
    accountId,
    rowId: guestId,
  });
  await tx
    .update(guests)
    .set({ marketingStopTokenHash: secret.hash, marketingStopTokenEnc: tokenEnc })
    .where(eq(guests.id, guestId));
  return secret.secret;
}

/** Ensures a business has a >= 128-bit signed message status webhook endpoint and returns its token + secret (F08, 23.13.2). */
export async function ensureMessageWebhookInTx(
  tx: Transaction,
  accountId: number,
  provider: 'email' | 'whatsapp',
  encKeys: Keys,
): Promise<{ id: number; token: string; signingSecret: string }> {
  const [existing] = await tx
    .select()
    .from(messageProviderWebhooks)
    .where(eq(messageProviderWebhooks.provider, provider))
    .limit(1);

  if (existing) {
    const token = openValue(encKeys, existing.webhookTokenEnc, {
      table: 'message_provider_webhooks',
      column: 'webhook_token_enc',
      accountId,
      rowId: existing.id,
    });
    const signingSecret = openValue(encKeys, existing.signingSecretEnc, {
      table: 'message_provider_webhooks',
      column: 'signing_secret_enc',
      accountId,
      rowId: existing.id,
    });
    return { id: existing.id, token, signingSecret };
  }

  const tokenPair = createLinkSecret();
  const secretPair = createLinkSecret();
  const [inserted] = await tx
    .insert(messageProviderWebhooks)
    .values({
      accountId,
      provider,
      webhookTokenHash: tokenPair.hash,
      webhookTokenEnc: 'pending',
      signingSecretEnc: 'pending',
    })
    .returning({ id: messageProviderWebhooks.id });

  const id = inserted?.id as number;
  const webhookTokenEnc = sealValue(encKeys, tokenPair.secret, {
    table: 'message_provider_webhooks',
    column: 'webhook_token_enc',
    accountId,
    rowId: id,
  });
  const signingSecretEnc = sealValue(encKeys, secretPair.secret, {
    table: 'message_provider_webhooks',
    column: 'signing_secret_enc',
    accountId,
    rowId: id,
  });
  await tx
    .update(messageProviderWebhooks)
    .set({ webhookTokenEnc, signingSecretEnc })
    .where(eq(messageProviderWebhooks.id, id));

  return { id, token: tokenPair.secret, signingSecret: secretPair.secret };
}

/**
 * Resolves hotel custom text or standard text for a message code, falling back to English if locale text is absent (23.3.3, 23.4.1).
 */
export async function resolveMessageTemplateInTx(
  tx: Transaction,
  propertyId: number | null,
  code: string,
  channel: MessageChannel,
  locale: 'en' | 'id',
): Promise<{
  subject: string;
  body: string;
  isCustom: boolean;
  isActive: boolean;
  sendTime: string | null;
}> {
  const def = MESSAGE_CATALOG[code];
  const scopeKeys = propertyId !== null ? [`property:${propertyId}`, 'account'] : ['account'];

  const rows = await tx
    .select()
    .from(messageTemplates)
    .where(
      and(
        inArray(messageTemplates.scopeKey, scopeKeys),
        eq(messageTemplates.eventKey, code),
        eq(messageTemplates.channel, channel),
      ),
    );

  // Prefer custom text in the booking's exact language; otherwise use standard text in that language
  // (falling back to English only when that language has no text, 23.3.3).
  const findRow = (scope: string, loc: 'en' | 'id') => rows.find((r) => r.scopeKey === scope && r.locale === loc);

  const exactCustom =
    (propertyId !== null ? findRow(`property:${propertyId}`, locale) : undefined) ?? findRow('account', locale);
  const enCustom =
    (propertyId !== null ? findRow(`property:${propertyId}`, 'en') : undefined) ?? findRow('account', 'en');
  const settingsSource = exactCustom ?? enCustom;

  const fallbackStd = def?.standard[locale] ?? def?.standard.en ?? { subject: code, body: '' };
  const activeFlag = settingsSource?.isActive ?? true;
  const sendTime = settingsSource?.sendTime ?? def?.defaultSendTime ?? null;

  if (exactCustom) {
    return {
      subject: exactCustom.subject ?? fallbackStd.subject,
      body: exactCustom.bodyTemplate,
      isCustom: true,
      isActive: activeFlag,
      sendTime,
    };
  }
  if (!def?.standard[locale] && enCustom) {
    return {
      subject: enCustom.subject ?? fallbackStd.subject,
      body: enCustom.bodyTemplate,
      isCustom: true,
      isActive: activeFlag,
      sendTime,
    };
  }
  return {
    subject: fallbackStd.subject,
    body: fallbackStd.body,
    isCustom: false,
    isActive: activeFlag,
    sendTime,
  };
}

export interface QueueGuestMessageInput {
  accountId: number;
  propertyId: number | null;
  reservationId?: number | null;
  guestId?: number | null;
  templateCode: string;
  channel: MessageChannel;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  locale: 'en' | 'id';
  fields: Record<string, string | undefined>;
  sendKey: string;
  isMarketing?: boolean;
  respectQuietHours?: boolean;
  now: Date;
  encKeys?: Keys;
  stopLinkBaseUrl?: string;
  /** For a WhatsApp copy of an email that is queued already: skip it, do not send a second email. */
  noEmailFallback?: boolean | undefined;
}

export type QueueMessageOutcome =
  | { kind: 'queued'; logId: number; status: 'queued' | 'held'; channel: MessageChannel }
  | { kind: 'duplicate' }
  | { kind: 'skipped'; reason: string }
  | { kind: 'blocked_refused'; logId: number };

/**
 * Atomically queues an outbound message inside the caller's DB transaction (23.2.1, 23.2.2, 23.2.13, 23.3.3 to 23.3.5, 23.5).
 */
export async function queueGuestMessageInTx(
  tx: Transaction,
  input: QueueGuestMessageInput,
): Promise<QueueMessageOutcome> {
  const def = MESSAGE_CATALOG[input.templateCode];
  const isMarketing = input.isMarketing ?? def?.isMarketing ?? false;
  const respectQuietHours = input.respectQuietHours ?? def?.defaultRespectQuietHours ?? false;

  const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
  const timeZone = business?.timezone ?? 'Asia/Makassar';

  const [guest] =
    input.guestId !== null && input.guestId !== undefined
      ? await tx.select().from(guests).where(eq(guests.id, input.guestId)).limit(1)
      : [];

  // 23.5.3, 23.5.4, 23.5.6, 23.5.10 (T-405, T-412): Marketing messages require consent and must respect business-wide opt-out.
  if (isMarketing) {
    if (!guest?.marketingOptIn || guest.marketingOptedOutAt !== null) {
      return { kind: 'skipped', reason: 'no_marketing_consent' };
    }
    const emailLower = (input.recipientEmail ?? guest.email ?? '').trim().toLowerCase();
    if (emailLower) {
      const [optedOut] = await tx
        .select({ id: guests.id })
        .from(guests)
        .where(and(sql`lower(${guests.email}) = ${emailLower}`, isNotNull(guests.marketingOptedOutAt)))
        .limit(1);
      if (optedOut) return { kind: 'skipped', reason: 'marketing_opted_out' };
    }
  }

  let channel: MessageChannel = input.channel;
  let fallbackNote: string | null = null;
  const emailAddr = (input.recipientEmail ?? guest?.email ?? '').trim();
  const phoneAddr = (input.recipientPhone ?? guest?.whatsappE164 ?? '').trim();

  // 23.4.7 (T-404) & T-401: Unapproved WhatsApp template or bounced WhatsApp number falls back to email.
  if (channel === 'whatsapp') {
    const [waTpl] = await tx
      .select({ status: whatsappTemplates.status })
      .from(whatsappTemplates)
      .where(and(eq(whatsappTemplates.name, input.templateCode), eq(whatsappTemplates.status, 'approved')))
      .limit(1);
    const waBlocked = !waTpl || !phoneAddr || guest?.whatsappBouncedAt !== null;
    if (waBlocked) {
      if (!emailAddr || input.noEmailFallback) return { kind: 'skipped', reason: 'whatsapp_unavailable_no_email' };
      channel = 'email';
      fallbackNote = !waTpl
        ? 'WhatsApp template not approved; sent by email.'
        : 'WhatsApp number unavailable; sent by email.';
    }
  }

  const recipient = channel === 'email' ? emailAddr : phoneAddr;
  if (!recipient) return { kind: 'skipped', reason: 'missing_recipient' };

  const tpl = await resolveMessageTemplateInTx(tx, input.propertyId, input.templateCode, channel, input.locale);
  if (!tpl.isActive) return { kind: 'skipped', reason: 'template_disabled' };

  const fields: Record<string, string | undefined> = { ...input.fields };
  if (isMarketing && !fields.stop_link && guest && input.encKeys && input.stopLinkBaseUrl) {
    const stopToken = await ensureGuestStopTokenInTx(tx, input.accountId, guest.id, input.encKeys);
    fields.stop_link = `${input.stopLinkBaseUrl.replace(/\/$/, '')}/messages/stop/${encodeURIComponent(stopToken)}`;
  }

  const renderedSubject = scrubSensitiveMessageContent(renderTemplateOnce(tpl.subject, fields)).slice(0, 255);
  const renderedBody = scrubSensitiveMessageContent(renderTemplateOnce(tpl.body, fields));

  // 23.2.13 (T-410): Never send email to an address marked as refused until staff change it.
  if (channel === 'email' && guest?.emailBouncedAt !== null && guest?.emailBouncedAt !== undefined) {
    const [blocked] = await tx
      .insert(messageLogs)
      .values({
        accountId: input.accountId,
        propertyId: input.propertyId,
        reservationId: input.reservationId ?? null,
        guestId: guest.id,
        channel: 'email',
        recipient,
        locale: input.locale,
        templateKey: input.templateCode,
        isMarketing,
        respectQuietHours,
        subject: renderedSubject,
        body: renderedBody,
        payload: fields,
        status: 'failed',
        attempts: 0,
        nextAttemptAt: null,
        errorMessage: 'Address refused earlier email. Change the address before sending again.',
        fallbackNote: guest.emailBounceReason ?? 'Address marked as refused',
        sendKey: input.sendKey,
        createdAt: input.now,
      })
      .onConflictDoNothing()
      .returning({ id: messageLogs.id });
    if (!blocked) return { kind: 'duplicate' };
    return { kind: 'blocked_refused', logId: blocked.id };
  }

  // 23.5.7 & 23.5.8 (T-406): Hold non-guest-triggered messages during 22:00 to 07:00 hotel time until 07:05.
  const schedule = nextAllowedSendTime(timeZone, input.now, respectQuietHours);
  const initialStatus: 'queued' | 'held' = schedule.held ? 'held' : 'queued';

  const [inserted] = await tx
    .insert(messageLogs)
    .values({
      accountId: input.accountId,
      propertyId: input.propertyId,
      reservationId: input.reservationId ?? null,
      guestId: input.guestId ?? null,
      channel,
      recipient,
      locale: input.locale,
      templateKey: input.templateCode,
      isMarketing,
      respectQuietHours,
      subject: renderedSubject,
      body: renderedBody,
      payload: fields,
      status: initialStatus,
      attempts: 0,
      nextAttemptAt: schedule.sendAt,
      fallbackNote,
      sendKey: input.sendKey,
      createdAt: input.now,
    })
    .onConflictDoNothing()
    .returning({ id: messageLogs.id });

  if (!inserted) return { kind: 'duplicate' };
  return { kind: 'queued', logId: inserted.id, status: initialStatus, channel };
}

export interface DueMessageItem {
  id: number;
  accountId: number;
  propertyId: number | null;
  reservationId: number | null;
  guestId: number | null;
  channel: MessageChannel;
  recipient: string;
  locale: 'en' | 'id';
  templateKey: string;
  isMarketing: boolean;
  subject: string;
  body: string;
  attempts: number;
  hotelName: string;
  hotelEmail: string | null;
  stopLink: string | null;
  guestEmail: string | null;
  guestEmailBounced: boolean;
}

// Longer than 1 batch of 1,200 messages needs at 25 at a time with a 10 second limit each.
const SEND_LEASE_MS = 10 * 60_000;

/**
 * Takes the queued or held messages that are due, so that 1 sender only gets each message (23.2.2, 23.2.3,
 * 23.2.4, 23.5.8, 23.13.1). The API and the worker both send. A message that is taken gets a later
 * next_attempt_at. If the sender stops before it records a result, the message is due again after that time.
 */
export async function listDueQueuedMessagesInTx(
  tx: Transaction,
  accountId: number,
  now: Date,
  limit = 500,
  reservationId?: number,
): Promise<DueMessageItem[]> {
  const due = tx
    .select({ id: messageLogs.id })
    .from(messageLogs)
    .where(
      and(
        inArray(messageLogs.status, ['queued', 'held']),
        or(lte(messageLogs.nextAttemptAt, now), isNull(messageLogs.nextAttemptAt)),
        reservationId !== undefined ? eq(messageLogs.reservationId, reservationId) : undefined,
      ),
    )
    .orderBy(asc(messageLogs.nextAttemptAt), asc(messageLogs.id))
    .limit(limit)
    .for('update', { skipLocked: true });
  const taken = await tx
    .update(messageLogs)
    .set({ nextAttemptAt: new Date(now.getTime() + SEND_LEASE_MS) })
    .where(inArray(messageLogs.id, due))
    .returning({ id: messageLogs.id });
  if (!taken.length) return [];

  const rows = await tx
    .select({
      id: messageLogs.id,
      propertyId: messageLogs.propertyId,
      reservationId: messageLogs.reservationId,
      guestId: messageLogs.guestId,
      channel: messageLogs.channel,
      recipient: messageLogs.recipient,
      locale: messageLogs.locale,
      templateKey: messageLogs.templateKey,
      isMarketing: messageLogs.isMarketing,
      subject: messageLogs.subject,
      body: messageLogs.body,
      payload: messageLogs.payload,
      attempts: messageLogs.attempts,
      hotelName: properties.name,
      hotelEmail: properties.email,
      guestEmail: guests.email,
      emailBouncedAt: guests.emailBouncedAt,
    })
    .from(messageLogs)
    .leftJoin(properties, eq(properties.id, messageLogs.propertyId))
    .leftJoin(guests, eq(guests.id, messageLogs.guestId))
    .where(
      inArray(
        messageLogs.id,
        taken.map((message) => message.id),
      ),
    )
    .orderBy(asc(messageLogs.id));

  const [fallbackHotel] = await tx
    .select({ name: properties.name, email: properties.email })
    .from(properties)
    .orderBy(asc(properties.id))
    .limit(1);

  return rows
    .filter((row) => row.body !== null)
    .map((row) => {
      const payload = (row.payload ?? {}) as Record<string, unknown>;
      return {
        id: row.id,
        accountId,
        propertyId: row.propertyId,
        reservationId: row.reservationId,
        guestId: row.guestId,
        channel: (row.channel === 'whatsapp' ? 'whatsapp' : 'email') as MessageChannel,
        recipient: row.recipient,
        locale: (row.locale === 'id' ? 'id' : 'en') as 'en' | 'id',
        templateKey: row.templateKey ?? 'M01',
        isMarketing: row.isMarketing,
        subject: row.subject ?? row.templateKey ?? 'Message',
        body: row.body ?? '',
        attempts: row.attempts,
        hotelName: row.hotelName ?? fallbackHotel?.name ?? 'Hotel',
        hotelEmail: row.hotelEmail ?? fallbackHotel?.email ?? null,
        stopLink: typeof payload.stop_link === 'string' ? payload.stop_link : null,
        guestEmail: row.guestEmail ?? null,
        guestEmailBounced: row.emailBouncedAt !== null && row.emailBouncedAt !== undefined,
      };
    });
}

/** Records the result of 1 send attempt: sent, hard refusal (with bounce mark + WA fallback), or backoff retry (23.2.4, 23.2.5, 23.2.8). */
export async function recordMessageAttemptOutcomeInTx(
  tx: Transaction,
  input: {
    accountId: number;
    item: DueMessageItem;
    outcome:
      | { kind: 'sent'; providerMessageId: string }
      | { kind: 'refused'; reason: string }
      | { kind: 'transient_error'; reason: string };
    now: Date;
  },
): Promise<{ nextStatus: MessageStatus; queuedFallbackEmailId?: number }> {
  const { item, outcome, now } = input;
  const nextAttempts = item.attempts + 1;

  if (outcome.kind === 'sent') {
    await tx
      .update(messageLogs)
      .set({
        status: 'sent',
        attempts: nextAttempts,
        sentAt: now,
        nextAttemptAt: null,
        providerMessageId: outcome.providerMessageId,
        errorMessage: null,
      })
      .where(eq(messageLogs.id, item.id));
    return { nextStatus: 'sent' };
  }

  if (outcome.kind === 'refused') {
    await tx
      .update(messageLogs)
      .set({
        status: 'failed',
        attempts: nextAttempts,
        nextAttemptAt: null,
        errorMessage: outcome.reason.slice(0, 500),
      })
      .where(eq(messageLogs.id, item.id));

    let queuedFallbackEmailId: number | undefined;
    if (item.guestId !== null) {
      if (item.channel === 'email') {
        await tx
          .update(guests)
          .set({ emailBouncedAt: now, emailBounceReason: outcome.reason.slice(0, 255) })
          .where(eq(guests.id, item.guestId));
      } else {
        await tx.update(guests).set({ whatsappBouncedAt: now }).where(eq(guests.id, item.guestId));
        // T-401: when WhatsApp number fails permanently, queue an email fallback if guest has a valid email.
        if (item.guestEmail && !item.guestEmailBounced) {
          const [fallback] = await tx
            .insert(messageLogs)
            .values({
              accountId: input.accountId,
              propertyId: item.propertyId,
              reservationId: item.reservationId,
              guestId: item.guestId,
              channel: 'email',
              recipient: item.guestEmail,
              locale: item.locale,
              templateKey: item.templateKey,
              isMarketing: item.isMarketing,
              respectQuietHours: false,
              subject: item.subject,
              body: item.body,
              status: 'queued',
              attempts: 0,
              nextAttemptAt: now,
              fallbackNote: 'WhatsApp number refused; sent by email.',
              sendKey: `wa-fallback:${item.id}`,
              createdAt: now,
            })
            .onConflictDoNothing()
            .returning({ id: messageLogs.id });
          queuedFallbackEmailId = fallback?.id;
        }
      }
    }
    return { nextStatus: 'failed', ...(queuedFallbackEmailId ? { queuedFallbackEmailId } : {}) };
  }

  // Transient error -> retry after 1, 5, 30, 120 minutes, then fail permanently after 5th try (23.2.4, 23.2.5).
  const retryAt = nextMessageRetryAt(nextAttempts, now);
  const nextStatus: MessageStatus = retryAt ? 'queued' : 'failed';
  await tx
    .update(messageLogs)
    .set({
      status: nextStatus,
      attempts: nextAttempts,
      nextAttemptAt: retryAt,
      errorMessage: outcome.reason.slice(0, 500),
    })
    .where(eq(messageLogs.id, item.id));
  return { nextStatus };
}

/** Applies verified provider delivery/read/refused webhook reports (23.2.10, 23.2.11, 23.2.8, F08, T-409, T-410). */
export async function applyProviderStatusEventsInTx(
  tx: Transaction,
  events: readonly {
    provider_message_id: string;
    status: 'sent' | 'delivered' | 'read' | 'failed' | 'refused' | 'reported';
    reason?: string | undefined;
  }[],
  now: Date,
): Promise<{ updated: number }> {
  let updated = 0;
  for (const ev of events) {
    const [row] = await tx
      .select()
      .from(messageLogs)
      .where(eq(messageLogs.providerMessageId, ev.provider_message_id))
      .limit(1);
    if (!row) continue;

    const mappedIncoming: MessageStatus = ev.status === 'refused' || ev.status === 'reported' ? 'failed' : ev.status;
    const nextStatus = resolveNextMessageStatus(row.status as MessageStatus, mappedIncoming);

    await tx
      .update(messageLogs)
      .set({
        status: nextStatus,
        ...(nextStatus === 'delivered' ? { deliveredAt: row.deliveredAt ?? now } : {}),
        ...(nextStatus === 'read' ? { deliveredAt: row.deliveredAt ?? now, readAt: row.readAt ?? now } : {}),
        ...(mappedIncoming === 'failed'
          ? {
              errorMessage: ev.reason ?? (ev.status === 'refused' ? 'Email refused by receiver' : ev.status),
              nextAttemptAt: null,
            }
          : {}),
      })
      .where(eq(messageLogs.id, row.id));

    // 23.2.8, 23.2.13 (T-401, T-410): mark refused/bounced recipient address on guest record.
    if ((ev.status === 'refused' || ev.status === 'reported') && row.guestId !== null) {
      if (row.channel === 'email') {
        await tx
          .update(guests)
          .set({
            emailBouncedAt: now,
            emailBounceReason: (ev.reason ?? 'Address refused email').slice(0, 255),
          })
          .where(eq(guests.id, row.guestId));
      } else if (row.channel === 'whatsapp') {
        await tx.update(guests).set({ whatsappBouncedAt: now }).where(eq(guests.id, row.guestId));
      }
    }
    updated += 1;
  }
  return { updated };
}

/** Records a marketing opt-out immediately across all hotels of the business (23.5.6, 23.5.9, F09, T-405, T-412). */
export async function recordMarketingOptOutInTx(
  tx: Transaction,
  accountId: number,
  guestId: number,
  now: Date,
): Promise<{ email: string | null }> {
  const [guest] = await tx
    .select({ id: guests.id, email: guests.email })
    .from(guests)
    .where(eq(guests.id, guestId))
    .limit(1);
  if (!guest) return { email: null };

  const emailLower = guest.email?.trim().toLowerCase() ?? null;
  if (emailLower) {
    await tx
      .update(guests)
      .set({ marketingOptIn: false, marketingOptedOutAt: now, updatedAt: now })
      .where(sql`lower(${guests.email}) = ${emailLower}`);
  } else {
    await tx
      .update(guests)
      .set({ marketingOptIn: false, marketingOptedOutAt: now, updatedAt: now })
      .where(eq(guests.id, guest.id));
  }

  await tx.insert(activityLogs).values({
    accountId,
    actorType: 'guest',
    action: 'guest.marketing_opted_out',
    subjectType: 'guest',
    subjectId: guest.id,
    metadata: {},
  });
  return { email: emailLower };
}

/** Re-queues one booking message to the guest's current address (23.2.6, F05, T-401, T-410). */
export async function resendBookingMessageInTx(
  tx: Transaction,
  input: {
    accountId: number;
    reservationId: number;
    logId: number;
    actorUserId: number;
    now: Date;
  },
): Promise<{ kind: 'not_found' } | { kind: 'ok'; propertyId: number; newLogId: number; status: 'queued' | 'failed' }> {
  const [resv] = await tx
    .select({ id: reservations.id, propertyId: reservations.propertyId, guestId: reservations.guestId })
    .from(reservations)
    .where(eq(reservations.id, input.reservationId))
    .limit(1);
  if (!resv) return { kind: 'not_found' };

  const [orig] = await tx
    .select()
    .from(messageLogs)
    .where(and(eq(messageLogs.id, input.logId), eq(messageLogs.reservationId, resv.id)))
    .limit(1);
  if (!orig) return { kind: 'not_found' };

  const [guest] = await tx.select().from(guests).where(eq(guests.id, resv.guestId)).limit(1);
  const channel: MessageChannel = orig.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const recipient =
    channel === 'email' ? guest?.email?.trim() || orig.recipient : guest?.whatsappE164?.trim() || orig.recipient;

  // 23.2.13: still refuse sending to a bounced email address until changed.
  const isBounced = channel === 'email' && guest?.emailBouncedAt !== null && guest?.emailBouncedAt !== undefined;

  const [inserted] = await tx
    .insert(messageLogs)
    .values({
      accountId: input.accountId,
      propertyId: resv.propertyId,
      reservationId: resv.id,
      guestId: resv.guestId,
      channel,
      recipient,
      locale: orig.locale,
      templateKey: orig.templateKey,
      isMarketing: orig.isMarketing,
      respectQuietHours: false, // Staff-triggered resend goes out immediately.
      subject: orig.subject,
      body: orig.body,
      payload: orig.payload,
      status: isBounced ? 'failed' : 'queued',
      attempts: 0,
      nextAttemptAt: isBounced ? null : input.now,
      errorMessage: isBounced ? 'Address refused earlier email. Change the address before sending again.' : null,
      createdAt: input.now,
    })
    .returning({ id: messageLogs.id });

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: 'message.resent',
    subjectType: 'reservation',
    subjectId: resv.id,
    metadata: { original_log_id: orig.id, new_log_id: inserted?.id, template_key: orig.templateKey },
  });

  return {
    kind: 'ok',
    propertyId: resv.propertyId,
    newLogId: inserted?.id as number,
    status: isBounced ? 'failed' : 'queued',
  };
}

/** Updates a booking guest's email and clears any refusal/bounce mark when changed (23.2.13, T-410). */
export async function updateBookingGuestEmailInTx(
  tx: Transaction,
  input: {
    accountId: number;
    reservationId: number;
    newEmail: string;
    actorUserId: number;
    now: Date;
  },
): Promise<{ kind: 'not_found' } | { kind: 'ok'; propertyId: number; guestId: number; email: string }> {
  const [resv] = await tx
    .select({ id: reservations.id, propertyId: reservations.propertyId, guestId: reservations.guestId })
    .from(reservations)
    .where(eq(reservations.id, input.reservationId))
    .limit(1);
  if (!resv) return { kind: 'not_found' };

  const clean = input.newEmail.trim().toLowerCase();
  const [guest] = await tx.select({ email: guests.email }).from(guests).where(eq(guests.id, resv.guestId)).limit(1);
  const changed = (guest?.email?.trim().toLowerCase() ?? '') !== clean;

  await tx
    .update(guests)
    .set({
      email: clean,
      ...(changed ? { emailBouncedAt: null, emailBounceReason: null } : {}),
      updatedAt: input.now,
    })
    .where(eq(guests.id, resv.guestId));

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: 'guest.email_updated',
    subjectType: 'guest',
    subjectId: resv.guestId,
    metadata: { reservation_id: resv.id, cleared_bounce: changed },
  });

  return { kind: 'ok', propertyId: resv.propertyId, guestId: resv.guestId, email: clean };
}

/**
 * Queues automatic stay messages (M26 bill before departure, M16 check-in invite, M27 review request) (23.6, T-406).
 * Respects configured on/off and send_time, skips cancelled bookings, and holds quiet-hour sends until 07:05.
 */
export async function queueDueStayMessagesInTx(
  tx: Transaction,
  accountId: number,
  encKeys: Keys,
  webUrl: string,
  baseDomain: string,
  now: Date,
  linkSigningKey?: string,
): Promise<{ queued: number; held: number }> {
  const [business] = await tx
    .select({ slug: accounts.slug, customDomain: accounts.customDomain, timezone: accounts.timezone })
    .from(accounts);
  if (!business) return { queued: 0, held: 0 };

  const clock = hotelLocalClock(business.timezone, now);
  const minuteText = new Intl.DateTimeFormat('en-GB', {
    timeZone: business.timezone,
    minute: '2-digit',
  }).format(now);
  const nowHm = `${String(clock.hour).padStart(2, '0')}:${minuteText.padStart(2, '0')}`;

  const hotelRows = await tx
    .select({ id: properties.id, name: properties.name, checkOutTime: properties.checkOutTime })
    .from(properties);
  const hotelMap = new Map(hotelRows.map((h) => [h.id, h]));

  const base = new URL('/', webUrl);
  base.hostname = business.customDomain ?? `${business.slug}.${baseDomain}`;

  let queued = 0;
  let held = 0;

  // M26: Bill before departure on the evening before check_out (default 19:00, or custom send_time).
  // Strictly skips cancelled/expired/hold bookings (T-406).
  const tomorrow = addDays(clock.date, 1);
  const activeDepartures = await tx
    .select({
      reservationId: reservations.id,
      propertyId: reservations.propertyId,
      guestId: reservations.guestId,
      reference: reservations.reference,
      status: reservations.status,
      totalIdr: reservations.totalIdr,
      linkVersion: reservations.linkVersion,
      checkOut: reservationItems.checkOut,
      guestName: guests.fullName,
      guestEmail: guests.email,
      guestPhone: guests.whatsappE164,
      guestLocale: guests.preferredLocale,
    })
    .from(reservations)
    .innerJoin(reservationItems, eq(reservationItems.reservationId, reservations.id))
    .innerJoin(guests, eq(guests.id, reservations.guestId))
    .where(
      and(
        inArray(reservations.status, ['confirmed', 'checked_in']),
        eq(reservationItems.status, 'active'),
        eq(reservationItems.checkOut, tomorrow),
      ),
    )
    .orderBy(asc(reservations.id));

  const seenM26 = new Set<number>();
  for (const row of activeDepartures) {
    if (seenM26.has(row.reservationId)) continue;
    seenM26.add(row.reservationId);

    const locale: 'en' | 'id' = row.guestLocale === 'id' ? 'id' : 'en';
    const tpl = await resolveMessageTemplateInTx(tx, row.propertyId, 'M26', 'email', locale);
    if (!tpl.isActive) continue;
    const dueTime = tpl.sendTime ?? '19:00';
    if (nowHm < dueTime) continue;

    const billLines = await tx
      .select({ folioWindow: folioLines.folioWindow, lineType: folioLines.lineType, amountIdr: folioLines.amountIdr })
      .from(folioLines)
      .where(eq(folioLines.reservationId, row.reservationId));
    const totals = computeBillTotals(billLines);
    const balanceIdr = billLines.length > 0 ? Math.max(0, totals.all.balanceIdr) : row.totalIdr;

    const signingKey = deriveLinkSigningKey(encKeys, linkSigningKey);
    const token = createBookingLinkToken(signingKey, accountId, row.reference, row.linkVersion).token;
    const hotel = hotelMap.get(row.propertyId);
    const res = await queueGuestMessageInTx(tx, {
      accountId,
      propertyId: row.propertyId,
      reservationId: row.reservationId,
      guestId: row.guestId,
      templateCode: 'M26',
      channel: 'email',
      recipientEmail: row.guestEmail,
      recipientPhone: row.guestPhone,
      locale,
      fields: {
        hotel_name: hotel?.name ?? 'Hotel',
        guest_name: row.guestName,
        booking_number: row.reference,
        departure_date: formatMessageDate(row.checkOut, locale, business.timezone),
        check_out_time: hotel?.checkOutTime?.slice(0, 5) ?? '10:00',
        balance_due: formatMessageRupiah(balanceIdr, locale),
        booking_link: token
          ? `${base.origin}/booking/result?token=${encodeURIComponent(token)}`
          : `${base.origin}/booking/result`,
      },
      sendKey: `M26:${row.reservationId}:email`,
      respectQuietHours: true,
      now,
    });
    if (res.kind === 'queued') {
      if (res.status === 'held') held += 1;
      else queued += 1;
    }
  }

  return { queued, held };
}

/**
 * Deletes message logs older than 24 months (23.9.3, T-408) and clears payload JSON older than 30 days (section-23-data.md).
 */
export async function purgeOldMessageLogsInTx(
  tx: Transaction,
  now: Date,
): Promise<{ deleted: number; payloadsCleared: number }> {
  const deleteCutoff = messageRetentionCutoff(now);
  const deletedRows = await tx
    .delete(messageLogs)
    .where(lt(messageLogs.createdAt, deleteCutoff))
    .returning({ id: messageLogs.id });

  const payloadCutoff = new Date(now.getTime() - MESSAGE_PAYLOAD_RETENTION_DAYS * 86_400_000);
  const clearedRows = await tx
    .update(messageLogs)
    .set({ payload: null })
    .where(
      and(
        lt(messageLogs.createdAt, payloadCutoff),
        isNotNull(messageLogs.payload),
        ne(messageLogs.status, 'queued'),
        ne(messageLogs.status, 'held'),
      ),
    )
    .returning({ id: messageLogs.id });

  return { deleted: deletedRows.length, payloadsCleared: clearedRows.length };
}

/** Lists all messages recorded for one booking along with guest email bounce state (23.2.5, 23.2.8, 23.9.2, T-408). */
export async function listBookingMessagesInTx(tx: Transaction, reservationId: number) {
  const [resv] = await tx
    .select({
      id: reservations.id,
      propertyId: reservations.propertyId,
      guestId: reservations.guestId,
      reference: reservations.reference,
    })
    .from(reservations)
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!resv) return null;

  const [guest] = await tx
    .select({
      email: guests.email,
      whatsappE164: guests.whatsappE164,
      emailBouncedAt: guests.emailBouncedAt,
      emailBounceReason: guests.emailBounceReason,
      whatsappBouncedAt: guests.whatsappBouncedAt,
    })
    .from(guests)
    .where(eq(guests.id, resv.guestId))
    .limit(1);

  const logs = await tx
    .select()
    .from(messageLogs)
    .where(eq(messageLogs.reservationId, resv.id))
    .orderBy(desc(messageLogs.createdAt), desc(messageLogs.id));

  return {
    propertyId: resv.propertyId,
    reservationId: resv.id,
    reference: resv.reference,
    guest: {
      email: guest?.email ?? null,
      whatsapp_e164: guest?.whatsappE164 ?? null,
      email_bounced: Boolean(guest?.emailBouncedAt),
      email_bounce_reason: guest?.emailBounceReason ?? null,
      whatsapp_bounced: Boolean(guest?.whatsappBouncedAt),
    },
    messages: logs.map((m) => ({
      id: m.id,
      template_key: m.templateKey ?? '',
      channel: m.channel,
      recipient: m.recipient,
      status: m.status,
      attempts: m.attempts,
      error_message: m.errorMessage,
      fallback_note: m.fallbackNote,
      created_at: m.createdAt.toISOString(),
      sent_at: m.sentAt ? m.sentAt.toISOString() : null,
      delivered_at: m.deliveredAt ? m.deliveredAt.toISOString() : null,
      read_at: m.readAt ? m.readAt.toISOString() : null,
    })),
  };
}
