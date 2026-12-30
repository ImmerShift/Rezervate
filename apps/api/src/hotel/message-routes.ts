// Staff message templates & resend routes (F01 to F05, 23.2.6, 23.4, 23.9.2), signed provider webhooks (F08, 23.2.11) and public marketing stop endpoint (F09, 23.5.9).
import {
  activityLogs,
  applyProviderStatusEventsInTx,
  ensureMessageWebhookInTx,
  findGuestByStopToken,
  findMessageWebhookByToken,
  type Keys,
  listBookingMessagesInTx,
  messageLogs,
  messageTemplates,
  openValue,
  type Pool,
  properties,
  recordMarketingOptOutInTx,
  resendBookingMessageInTx,
  resolveMessageTemplateInTx,
  updateBookingGuestEmailInTx,
  users,
  whatsappTemplates,
  withAccount,
} from '@rezervate/db';
import {
  CONFIGURABLE_MESSAGE_CODES,
  canSeeHotel,
  MESSAGE_CATALOG,
  MESSAGE_CHANNELS,
  renderTemplateOnce,
  sampleMessageFields,
  scrubSensitiveMessageContent,
  validateTemplateText,
  verifyMessageWebhookSignature,
} from '@rezervate/domain';
import type { SendEmail, SendWhatsApp } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { flushQueuedMessagesForReservation } from './payment-flow.ts';
import { fieldsOf, sendInvalid } from './shared.ts';

const propertyQuery = z.object({ property_id: z.coerce.number().int().positive() });
const codeParams = z.object({ code: z.string().trim().min(2).max(16) });
const bookingParams = z.object({ id: z.coerce.number().int().positive() });
const resendParams = z.object({
  id: z.coerce.number().int().positive(),
  log_id: z.coerce.number().int().positive(),
});

const updateMessageBody = z.object({
  property_id: z.number().int().positive(),
  channel: z.enum(MESSAGE_CHANNELS).default('email'),
  locale: z.enum(['en', 'id']).default('en'),
  subject: z.string().max(200).optional(),
  text: z.string().min(1).max(10_000).optional(),
  is_on: z.boolean().optional(),
  send_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
});

const testMessageBody = z.object({
  property_id: z.number().int().positive(),
  channel: z.enum(MESSAGE_CHANNELS).default('email'),
  locale: z.enum(['en', 'id']).default('en'),
});

const resetQuery = z.object({
  property_id: z.coerce.number().int().positive(),
  channel: z.enum(MESSAGE_CHANNELS).default('email'),
  locale: z.enum(['en', 'id']).default('en'),
});

const guestEmailBody = z.object({
  email: z.string().trim().toLowerCase().max(190).pipe(z.email()),
});

const webhookParams = z.object({ token: z.string().min(16).max(200) });
const webhookBody = z.object({
  states: z
    .array(
      z.object({
        provider_message_id: z.string().min(1).max(160),
        status: z.enum(['sent', 'delivered', 'read', 'failed', 'refused', 'reported']),
        reason: z.string().max(255).optional(),
      }),
    )
    .min(1)
    .max(200),
});

interface StaffMessageRouteDeps {
  pool: Pool;
  keys: Keys;
  send: SendEmail;
  sendWhatsApp?: SendWhatsApp | undefined;
  webUrl: string;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function staffMessageRoutes(
  server: FastifyInstance,
  { pool, keys, send, sendWhatsApp, webUrl, hotel, now }: StaffMessageRouteDeps,
) {
  // 23.4.1: owner and manager manage message texts (seeSetup = owner | manager).
  const canManageMessages = requireStaff(pool, 'seeSetup', now);
  // 23.9.2: owner, manager, front desk and accountant read booking messages (seeBookings).
  const canReadBookings = requireStaff(pool, 'seeBookings', now);
  // 23.2.6 (F05): owner, manager and front desk resend booking messages (operateIot = owner | manager | reservations).
  const canResendBookingMessage = requireStaff(pool, 'operateIot', now);

  // F01: GET /admin/messages?property_id=... (23.4.1 to 23.4.4, 23.4.7, T-404).
  server.get('/admin/messages', { preHandler: [hotel, canManageMessages] }, async (request, reply) => {
    const parsed = propertyQuery.safeParse(request.query);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;
    if (!canSeeHotel(staff.propertyScope, parsed.data.property_id)) {
      return reply.code(403).send({ code: ERROR_CODES.forbidden });
    }

    const result = await withAccount(pool, accountId, async (tx) => {
      const [prop] = await tx
        .select({ id: properties.id, name: properties.name })
        .from(properties)
        .where(eq(properties.id, parsed.data.property_id))
        .limit(1);
      if (!prop) return null;

      const waRows = await tx.select().from(whatsappTemplates).orderBy(asc(whatsappTemplates.id));
      const waByCode = new Map<string, string>();
      for (const wa of waRows) {
        if (!waByCode.has(wa.name) || wa.status === 'approved') waByCode.set(wa.name, wa.status);
      }

      const webhook = await ensureMessageWebhookInTx(tx, accountId, 'email', keys);
      const messagesList = [];
      for (const code of CONFIGURABLE_MESSAGE_CODES) {
        const def = MESSAGE_CATALOG[code] as (typeof MESSAGE_CATALOG)[string];
        const enTpl = await resolveMessageTemplateInTx(tx, prop.id, code, 'email', 'en');
        const idTpl = await resolveMessageTemplateInTx(tx, prop.id, code, 'email', 'id');
        const sampleEn = sampleMessageFields('en', prop.name);
        const sampleId = sampleMessageFields('id', prop.name);

        messagesList.push({
          code: def.code,
          name: def.name,
          channels: def.channels,
          is_automatic: def.isAutomatic,
          is_marketing: def.isMarketing,
          is_on: enTpl.isActive,
          send_time: enTpl.sendTime,
          whatsapp_status: waByCode.get(code) ?? 'pending',
          allowed_fields: def.allowedFields,
          required_fields: def.requiredFields,
          texts: {
            en: {
              subject: enTpl.subject,
              text: enTpl.body,
              is_custom: enTpl.isCustom,
              preview_subject: renderTemplateOnce(enTpl.subject, sampleEn),
              preview_text: renderTemplateOnce(enTpl.body, sampleEn),
            },
            id: {
              subject: idTpl.subject,
              text: idTpl.body,
              is_custom: idTpl.isCustom,
              preview_subject: renderTemplateOnce(idTpl.subject, sampleId),
              preview_text: renderTemplateOnce(idTpl.body, sampleId),
            },
          },
        });
      }
      return {
        property_id: prop.id,
        webhook_url: `${webUrl.replace(/\/$/, '')}/api/webhooks/message-status/${encodeURIComponent(webhook.token)}`,
        messages: messagesList,
      };
    });

    if (!result) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return reply.send(result);
  });

  // F02: PUT /admin/messages/:code (23.3.4, 23.4.1, 23.4.2, T-403, T-404).
  server.put('/admin/messages/:code', { preHandler: [hotel, canManageMessages] }, async (request, reply) => {
    const params = codeParams.safeParse(request.params);
    if (!params.success || !MESSAGE_CATALOG[params.data.code]) {
      return reply.code(404).send({ code: ERROR_CODES.notFound });
    }
    const parsed = updateMessageBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;
    if (!canSeeHotel(staff.propertyScope, parsed.data.property_id)) {
      return reply.code(403).send({ code: ERROR_CODES.forbidden });
    }

    const code = params.data.code;
    const def = MESSAGE_CATALOG[code] as (typeof MESSAGE_CATALOG)[string];
    const scopeKey = `property:${parsed.data.property_id}`;

    // Validate listed & required fields whenever text or subject is updated (23.3.4, 23.4.2, T-403, T-404).
    const nextBody = parsed.data.text ?? def.standard[parsed.data.locale].body;
    const nextSubject = parsed.data.subject ?? def.standard[parsed.data.locale].subject;
    const check = validateTemplateText(code, nextSubject, nextBody);
    if (!check.ok) {
      return reply.code(400).send({
        code: check.code === 'FIELD_UNKNOWN' ? ERROR_CODES.fieldUnknown : ERROR_CODES.fieldRequired,
        details: { fields: check.fields },
      });
    }

    const saved = await withAccount(pool, accountId, async (tx) => {
      const [prop] = await tx
        .select({ id: properties.id })
        .from(properties)
        .where(eq(properties.id, parsed.data.property_id))
        .limit(1);
      if (!prop) return false;

      const existing = await resolveMessageTemplateInTx(tx, prop.id, code, parsed.data.channel, parsed.data.locale);
      const finalSubject = parsed.data.subject !== undefined ? parsed.data.subject : existing.subject;
      const finalBody = parsed.data.text !== undefined ? parsed.data.text : existing.body;
      const finalActive = parsed.data.is_on !== undefined ? parsed.data.is_on : existing.isActive;
      const finalSendTime = parsed.data.send_time !== undefined ? parsed.data.send_time : existing.sendTime;

      const finalCheck = validateTemplateText(code, finalSubject, finalBody);
      if (!finalCheck.ok) return finalCheck;

      await tx
        .insert(messageTemplates)
        .values({
          accountId,
          scopeKey,
          eventKey: code,
          channel: parsed.data.channel,
          locale: parsed.data.locale,
          subject: finalSubject,
          bodyTemplate: finalBody,
          isActive: finalActive,
          sendTime: finalSendTime,
          updatedAt: now(),
        })
        .onConflictDoUpdate({
          target: [
            messageTemplates.accountId,
            messageTemplates.scopeKey,
            messageTemplates.eventKey,
            messageTemplates.channel,
            messageTemplates.locale,
          ],
          set: {
            subject: finalSubject,
            bodyTemplate: finalBody,
            isActive: finalActive,
            sendTime: finalSendTime,
            updatedAt: now(),
          },
        });

      await tx.insert(activityLogs).values({
        accountId,
        actorUserId: staff.userId,
        action: 'message_template.updated',
        subjectType: 'message_template',
        metadata: { code, property_id: prop.id, channel: parsed.data.channel, locale: parsed.data.locale },
      });
      return true as const;
    });

    if (saved === false) return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (saved !== true) {
      return reply.code(400).send({
        code: saved.code === 'FIELD_UNKNOWN' ? ERROR_CODES.fieldUnknown : ERROR_CODES.fieldRequired,
        details: { fields: saved.fields },
      });
    }
    return reply.send({ saved: true });
  });

  // F03: POST /admin/messages/:code/test (23.4.3, T-404). Sends sample preview to signed-in user's own email.
  server.post('/admin/messages/:code/test', { preHandler: [hotel, canManageMessages] }, async (request, reply) => {
    const params = codeParams.safeParse(request.params);
    if (!params.success || !MESSAGE_CATALOG[params.data.code]) {
      return reply.code(404).send({ code: ERROR_CODES.notFound });
    }
    const parsed = testMessageBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;
    if (!canSeeHotel(staff.propertyScope, parsed.data.property_id)) {
      return reply.code(403).send({ code: ERROR_CODES.forbidden });
    }

    const prepared = await withAccount(pool, accountId, async (tx) => {
      const [prop] = await tx
        .select({ id: properties.id, name: properties.name, email: properties.email })
        .from(properties)
        .where(eq(properties.id, parsed.data.property_id))
        .limit(1);
      if (!prop) return { kind: 'not_found' as const };

      const [user] = await tx.select({ email: users.email }).from(users).where(eq(users.id, staff.userId)).limit(1);
      if (!user?.email) return { kind: 'no_email' as const };

      if (parsed.data.channel === 'whatsapp') {
        const [wa] = await tx
          .select({ status: whatsappTemplates.status })
          .from(whatsappTemplates)
          .where(and(eq(whatsappTemplates.name, params.data.code), eq(whatsappTemplates.status, 'approved')))
          .limit(1);
        if (!wa) return { kind: 'not_approved' as const };
      }

      const tpl = await resolveMessageTemplateInTx(
        tx,
        prop.id,
        params.data.code,
        parsed.data.channel,
        parsed.data.locale,
      );
      const sample = sampleMessageFields(parsed.data.locale, prop.name);
      return {
        kind: 'ready' as const,
        to: user.email,
        hotelName: prop.name,
        hotelEmail: prop.email,
        subject: scrubSensitiveMessageContent(renderTemplateOnce(tpl.subject, sample)),
        text: scrubSensitiveMessageContent(renderTemplateOnce(tpl.body, sample)),
      };
    });

    if (prepared.kind === 'not_found') return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (prepared.kind === 'not_approved') return reply.code(409).send({ code: ERROR_CODES.templateNotApproved });
    if (prepared.kind === 'no_email') return sendInvalid(reply, ['email']);

    let failure: Error | undefined;
    let providerMessageId: string | undefined;
    try {
      const res = await send({
        to: prepared.to,
        subject: `[Test] ${prepared.subject}`,
        text: prepared.text,
        fromName: prepared.hotelName,
        ...(prepared.hotelEmail ? { replyTo: prepared.hotelEmail } : {}),
      });
      providerMessageId = res?.providerMessageId;
    } catch (err) {
      failure = err as Error;
    }

    await withAccount(pool, accountId, (tx) =>
      tx.insert(messageLogs).values({
        accountId,
        propertyId: parsed.data.property_id,
        channel: 'email',
        recipient: prepared.to,
        locale: parsed.data.locale,
        templateKey: `${params.data.code}_TEST`,
        subject: prepared.subject.slice(0, 255),
        body: prepared.text,
        status: failure ? 'failed' : 'sent',
        attempts: 1,
        sentAt: failure ? null : now(),
        providerMessageId: providerMessageId ?? null,
        errorMessage: failure ? failure.message : null,
        createdAt: now(),
      }),
    );

    if (failure) return reply.code(503).send({ code: ERROR_CODES.internal });
    return reply.send({ sent_to: prepared.to });
  });

  // F04: DELETE /admin/messages/:code/text (23.4.4, T-404). Returns text to the standard text.
  server.delete('/admin/messages/:code/text', { preHandler: [hotel, canManageMessages] }, async (request, reply) => {
    const params = codeParams.safeParse(request.params);
    if (!params.success || !MESSAGE_CATALOG[params.data.code]) {
      return reply.code(404).send({ code: ERROR_CODES.notFound });
    }
    const parsed = resetQuery.safeParse(request.query);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;
    if (!canSeeHotel(staff.propertyScope, parsed.data.property_id)) {
      return reply.code(403).send({ code: ERROR_CODES.forbidden });
    }

    const code = params.data.code;
    const scopeKey = `property:${parsed.data.property_id}`;
    const std = (MESSAGE_CATALOG[code] as (typeof MESSAGE_CATALOG)[string]).standard[parsed.data.locale];

    await withAccount(pool, accountId, async (tx) => {
      await tx
        .delete(messageTemplates)
        .where(
          and(
            eq(messageTemplates.scopeKey, scopeKey),
            eq(messageTemplates.eventKey, code),
            eq(messageTemplates.channel, parsed.data.channel),
            eq(messageTemplates.locale, parsed.data.locale),
          ),
        );
      await tx.insert(activityLogs).values({
        accountId,
        actorUserId: staff.userId,
        action: 'message_template.reset',
        subjectType: 'message_template',
        metadata: {
          code,
          property_id: parsed.data.property_id,
          channel: parsed.data.channel,
          locale: parsed.data.locale,
        },
      });
    });

    return reply.send({ subject: std.subject, text: std.body });
  });

  // 23.9.2 (T-408, T-401): Lists all messages recorded for a booking + guest email bounce state.
  server.get('/admin/bookings/:id/messages', { preHandler: [hotel, canReadBookings] }, async (request, reply) => {
    const params = bookingParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;
    const found = await withAccount(pool, accountId, (tx) => listBookingMessagesInTx(tx, params.data.id));
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (!canSeeHotel(staff.propertyScope, found.propertyId)) {
      return reply.code(403).send({ code: ERROR_CODES.forbidden });
    }
    return reply.send({
      booking_id: found.reservationId,
      reference: found.reference,
      guest: found.guest,
      messages: found.messages,
      can_resend: ['owner', 'manager', 'reservations'].includes(staff.role),
    });
  });

  // F05: POST /admin/bookings/:id/messages/:log_id/again (23.2.6, T-401, T-410).
  server.post(
    '/admin/bookings/:id/messages/:log_id/again',
    { preHandler: [hotel, canResendBookingMessage] },
    async (request, reply) => {
      const params = resendParams.safeParse(request.params);
      if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });

      const staff = request.staff as Staff;
      const accountId = request.accountId as number;
      const res = await withAccount(pool, accountId, async (tx) => {
        const out = await resendBookingMessageInTx(tx, {
          accountId,
          reservationId: params.data.id,
          logId: params.data.log_id,
          actorUserId: staff.userId,
          now: now(),
        });
        if (out.kind === 'ok' && !canSeeHotel(staff.propertyScope, out.propertyId)) {
          throw Object.assign(new Error('Forbidden'), { code: 'RZV_FORBIDDEN' });
        }
        return out;
      }).catch((err: { code?: string }) => {
        if (err?.code === 'RZV_FORBIDDEN') return { kind: 'forbidden' as const };
        throw err;
      });

      if (res.kind === 'not_found') return reply.code(404).send({ code: ERROR_CODES.notFound });
      if (res.kind === 'forbidden') return reply.code(403).send({ code: ERROR_CODES.forbidden });

      if (res.status === 'queued') {
        await flushQueuedMessagesForReservation({ pool, send, sendWhatsApp, now }, accountId, params.data.id);
      }
      return reply.send({ status: res.status, log_id: res.newLogId });
    },
  );

  // 23.2.13 (T-410): Allows staff to update a guest's bounced email address so future messages can deliver.
  server.patch(
    '/admin/bookings/:id/guest-email',
    { preHandler: [hotel, canResendBookingMessage] },
    async (request, reply) => {
      const params = bookingParams.safeParse(request.params);
      if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
      const parsed = guestEmailBody.safeParse(request.body);
      if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

      const staff = request.staff as Staff;
      const accountId = request.accountId as number;
      const res = await withAccount(pool, accountId, async (tx) => {
        const out = await updateBookingGuestEmailInTx(tx, {
          accountId,
          reservationId: params.data.id,
          newEmail: parsed.data.email,
          actorUserId: staff.userId,
          now: now(),
        });
        if (out.kind === 'ok' && !canSeeHotel(staff.propertyScope, out.propertyId)) {
          throw Object.assign(new Error('Forbidden'), { code: 'RZV_FORBIDDEN' });
        }
        return out;
      }).catch((err: { code?: string }) => {
        if (err?.code === 'RZV_FORBIDDEN') return { kind: 'forbidden' as const };
        throw err;
      });

      if (res.kind === 'not_found') return reply.code(404).send({ code: ERROR_CODES.notFound });
      if (res.kind === 'forbidden') return reply.code(403).send({ code: ERROR_CODES.forbidden });
      return reply.send({ email: res.email });
    },
  );
}

/** Public message status webhook (F08) and no-sign-in marketing stop routes (F09, 23.5.5, 23.5.9). */
export function publicMessageRoutes(
  server: FastifyInstance,
  { pool, keys, now }: { pool: Pool; keys: Keys; now: () => Date },
) {
  // F08: POST /webhooks/message-status/:token (23.2.10 to 23.2.12, T-409).
  // Uses a scoped content-type parser so HMAC verification checks the exact raw wire payload.
  server.register(async (scoped) => {
    scoped.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
      try {
        const raw = typeof body === 'string' ? body : body.toString('utf8');
        done(null, { __raw: raw, __parsed: JSON.parse(raw) });
      } catch (error) {
        done(error as Error);
      }
    });

    scoped.post('/webhooks/message-status/:token', { bodyLimit: 64 * 1024 }, async (request, reply) => {
      const params = webhookParams.safeParse(request.params);
      if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });

      const config = await findMessageWebhookByToken(pool, params.data.token);
      if (!config) return reply.code(404).send({ code: ERROR_CODES.notFound });

      const envelope = request.body as { __raw?: string; __parsed?: unknown } | null;
      const rawText = typeof envelope?.__raw === 'string' ? envelope.__raw : JSON.stringify(request.body ?? {});
      const parsedBodyObj = envelope && '__parsed' in envelope ? envelope.__parsed : request.body;

      const sigHeader = request.headers.signature;
      const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
      const signingSecret = openValue(keys, config.signingSecretEnc, {
        table: 'message_provider_webhooks',
        column: 'signing_secret_enc',
        accountId: config.accountId,
        rowId: config.id,
      });

      // 23.2.12 (T-409): refuse any report with a missing or wrong signature.
      if (!verifyMessageWebhookSignature(signingSecret, rawText, signature)) {
        return reply.code(401).send({ code: ERROR_CODES.requestRefused });
      }

      const parsed = webhookBody.safeParse(parsedBodyObj);
      if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

      const result = await withAccount(pool, config.accountId, (tx) =>
        applyProviderStatusEventsInTx(tx, parsed.data.states, now()),
      );
      return reply.code(200).send({ received: true, updated: result.updated });
    });
  });

  // F09 GET /messages/stop/:token (no sign-in required for the stop page, 23.5.9).
  server.get('/messages/stop/:token', async (request, reply) => {
    const params = webhookParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const guest = await findGuestByStopToken(pool, params.data.token);
    if (!guest) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const [hotel] = await withAccount(pool, guest.accountId, (tx) =>
      tx.select({ name: properties.name }).from(properties).orderBy(asc(properties.id)).limit(1),
    );
    return reply.header('cache-control', 'no-store').send({
      valid: true,
      already_stopped: guest.marketingOptedOutAt !== null,
      hotel_name: hotel?.name ?? 'Hotel',
    });
  });

  // F09 POST /messages/stop/:token (23.5.5, 23.5.6, 23.5.9, 23.5.10, T-405, T-412).
  server.post('/messages/stop/:token', async (request, reply) => {
    const params = webhookParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const guest = await findGuestByStopToken(pool, params.data.token);
    if (!guest) return reply.code(404).send({ code: ERROR_CODES.notFound });

    await withAccount(pool, guest.accountId, (tx) => recordMarketingOptOutInTx(tx, guest.accountId, guest.id, now()));
    return reply.header('cache-control', 'no-store').send({ stopped: true });
  });
}
