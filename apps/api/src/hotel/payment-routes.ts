// Guest booking result/status (A06), retry payment (A07), unpaid hold cancel (A10) and gateway webhook (H01).
import { createHash } from 'node:crypto';
import {
  activityLogs,
  findAccountByHost,
  findGatewayKeyByWebhookToken,
  folioLines,
  guests,
  hashLinkSecret,
  idempotencyKeys,
  type Keys,
  type Pool,
  paymentSchedules,
  payments,
  ratePlans,
  releaseUnpaidHoldInTx,
  reservationAddons,
  reservationItems,
  reservations,
  settleGatewayPaymentInTx,
  units,
  unitTypes,
  withAccount,
} from '@rezervate/db';
import { MAX_PAYMENT_LINKS_PER_PART, maskEmail, paymentLinkExpiry } from '@rezervate/domain';
import { defaultPaymentGateways, type PaymentGatewayRegistry, type SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import * as z from 'zod';
import { issuePaymentLinkForBooking, sendSettlementNotifications } from './payment-flow.ts';
import { openGatewayKeys } from './payment-settings-routes.ts';
import { fieldsOf, sendInvalid } from './shared.ts';

const tokenParams = z.object({ token: z.string().min(10).max(200) });
const payBody = z.object({ pay_all: z.boolean().default(false) });
const requestBody = z.object({
  type: z.enum(['cancel', 'change']),
  message: z.string().trim().min(3).max(1000),
});
const webhookParams = z.object({
  gateway: z.string().min(1).max(24),
  business_token: z.string().min(10).max(200),
});

interface PaymentRouteDeps {
  pool: Pool;
  keys: Keys;
  send: SendEmail;
  baseDomain: string;
  webUrl: string;
  now: () => Date;
  paymentGateways?: PaymentGatewayRegistry;
}

export function paymentRoutes(
  server: FastifyInstance,
  { pool, keys, send, baseDomain, webUrl, now, paymentGateways = defaultPaymentGateways() }: PaymentRouteDeps,
) {
  // A06: returns booking status, masked email, amounts and receipts for the private result/booking link (3.5.23 to 3.5.27, T-49).
  server.get('/public/bookings/:token', async (request, reply) => {
    const params = tokenParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const tokenHash = hashLinkSecret(params.data.token);
    const time = now();

    const found = await withAccount(pool, accountId, async (tx) => {
      const [resv] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      if (!resv) return null;

      // Release an expired unpaid hold immediately if the 60s worker has not reached it yet.
      let status = resv.status;
      if (status === 'hold' && resv.holdExpiresAt && resv.holdExpiresAt <= time) {
        const released = await releaseUnpaidHoldInTx(tx, {
          reservationId: resv.id,
          nextStatus: 'expired',
          now: time,
        });
        if (released) status = 'expired';
      }

      const [guest] = await tx
        .select({ fullName: guests.fullName, email: guests.email })
        .from(guests)
        .where(eq(guests.id, resv.guestId));

      const items = await tx
        .select({
          id: reservationItems.id,
          checkIn: reservationItems.checkIn,
          checkOut: reservationItems.checkOut,
          nights: reservationItems.nights,
          adults: reservationItems.adults,
          children: reservationItems.children,
          unitName: units.name,
          typeName: unitTypes.name,
          inventoryMode: unitTypes.inventoryMode,
          rateName: ratePlans.name,
        })
        .from(reservationItems)
        .innerJoin(units, eq(units.id, reservationItems.unitId))
        .leftJoin(unitTypes, eq(unitTypes.id, reservationItems.unitTypeId))
        .leftJoin(ratePlans, eq(ratePlans.id, reservationItems.ratePlanId))
        .where(eq(reservationItems.reservationId, resv.id))
        .orderBy(asc(reservationItems.id));

      const addonsList = await tx
        .select()
        .from(reservationAddons)
        .where(eq(reservationAddons.reservationId, resv.id))
        .orderBy(asc(reservationAddons.id));

      const schedules = await tx
        .select()
        .from(paymentSchedules)
        .where(eq(paymentSchedules.reservationId, resv.id))
        .orderBy(asc(paymentSchedules.sequence));

      const paymentRows = await tx
        .select()
        .from(payments)
        .where(eq(payments.reservationId, resv.id))
        .orderBy(desc(payments.id));

      const receiptLines = await tx
        .select({
          receiptNumber: folioLines.receiptNumber,
          amountIdr: folioLines.amountIdr,
          createdAt: folioLines.createdAt,
        })
        .from(folioLines)
        .where(and(eq(folioLines.reservationId, resv.id), eq(folioLines.lineType, 'payment')))
        .orderBy(asc(folioLines.id));

      const paidIdr = paymentRows.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amountIdr, 0);
      const dueIdr = Math.max(0, resv.totalIdr - paidIdr);

      const firstOpenPart = schedules.find((s) => s.status === 'pending' && s.amountIdr > 0) ?? null;
      const attemptsOnPart = firstOpenPart
        ? paymentRows.filter((p) => p.paymentScheduleId === firstOpenPart.id).length
        : 0;
      const activePendingLink = paymentRows.find(
        (p) => p.status === 'pending' && p.checkoutUrl && (!p.expiresAt || p.expiresAt > time),
      );
      const canRetryPayment =
        Boolean(firstOpenPart) &&
        (status === 'hold' || status === 'confirmed' || status === 'checked_in') &&
        attemptsOnPart < MAX_PAYMENT_LINKS_PER_PART &&
        paymentLinkExpiry(status === 'hold' ? resv.holdExpiresAt : null, time) !== null;

      return {
        reference: resv.reference,
        status,
        payment_status: resv.paymentStatus,
        check_in: items[0]?.checkIn ?? null,
        check_out: items[0]?.checkOut ?? null,
        rooms: items.map((item) => ({
          room_name: item.inventoryMode === 'pooled' && item.typeName ? item.typeName : item.unitName,
          rate_name: item.rateName ?? '',
          nights: item.nights,
          adults: item.adults,
          children: item.children,
        })),
        extras: addonsList.map((e) => ({
          name: e.nameSnapshot,
          quantity: e.quantity,
          total_idr: e.totalIdr,
        })),
        total_idr: resv.totalIdr,
        paid_idr: paidIdr,
        due_idr: dueIdr,
        payment_parts: schedules.map((s) => ({
          sequence: s.sequence,
          label: s.label,
          amount_idr: s.amountIdr,
          due_date: s.dueDate,
          status: s.status,
          paid_at: s.paidAt ? s.paidAt.toISOString() : null,
        })),
        receipts: receiptLines
          .filter((r) => Boolean(r.receiptNumber))
          .map((r) => ({
            receipt_number: r.receiptNumber as string,
            amount_idr: Math.abs(r.amountIdr),
            issued_at: r.createdAt.toISOString(),
          })),
        hold_expires_at: status === 'hold' && resv.holdExpiresAt ? resv.holdExpiresAt.toISOString() : null,
        guest_name: guest?.fullName ?? '',
        // 3.5.25 (T-49): show only the first letter and domain (e.g. a***@example.com).
        guest_email_masked: maskEmail(guest?.email),
        latest_payment_url: activePendingLink?.checkoutUrl ?? null,
        can_retry_payment: canRetryPayment,
      };
    });

    if (!found) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });
    return reply.header('cache-control', 'no-store').send(found);
  });

  // A07: creates a new payment link for an active booking hold or open balance (3.5.3 to 3.5.7, T-36 to T-38).
  server.post('/public/bookings/:token/pay', async (request, reply) => {
    const rawKey = request.headers['idempotency-key'];
    const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!idempotencyKey || idempotencyKey.length > 80) {
      return sendInvalid(reply, ['idempotency-key']);
    }

    const params = tokenParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });
    const parsed = payBody.safeParse(request.body ?? {});
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const tokenHash = hashLinkSecret(params.data.token);
    const reqHash = createHash('sha256')
      .update(JSON.stringify({ tokenHash, payAll: parsed.data.pay_all }))
      .digest('hex');

    const lookup = await withAccount(pool, accountId, async (tx) => {
      const [existingKey] = await tx
        .select()
        .from(idempotencyKeys)
        .where(and(eq(idempotencyKeys.endpoint, 'A07'), eq(idempotencyKeys.key, idempotencyKey)));
      if (existingKey) {
        if (existingKey.requestHash !== reqHash) return { kind: 'conflict' as const };
        if (existingKey.responseStatus !== null && existingKey.responseBody !== null) {
          return { kind: 'replay' as const, status: existingKey.responseStatus, body: existingKey.responseBody };
        }
      }

      const [resv] = await tx
        .select({ id: reservations.id })
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      if (!resv) return { kind: 'not_found' as const };
      return { kind: 'found' as const, reservationId: resv.id };
    });

    if (lookup.kind === 'conflict') return reply.code(409).send({ code: ERROR_CODES.idempotencyConflict });
    if (lookup.kind === 'replay')
      return reply.code(lookup.status).header('cache-control', 'no-store').send(lookup.body);
    if (lookup.kind === 'not_found') return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const issued = await issuePaymentLinkForBooking(
      { pool, keys, webUrl, baseDomain, paymentGateways, now },
      {
        accountId,
        reservationId: lookup.reservationId,
        bookingToken: params.data.token,
        payAll: parsed.data.pay_all,
      },
    );

    if (issued.kind === 'error') return reply.code(issued.status).send({ code: issued.code });
    if (issued.kind === 'no_gateway' || issued.kind === 'provider_down') {
      return reply.code(503).send({
        code: ERROR_CODES.paymentProviderDown,
        ...(issued.kind === 'provider_down'
          ? {
              booking_token: issued.bookingToken,
              reference: issued.reference,
              hold_expires_at: issued.holdExpiresAt ? issued.holdExpiresAt.toISOString() : null,
            }
          : {}),
      });
    }

    const body = {
      payment_url: issued.paymentUrl,
      expires_at: issued.expiresAt.toISOString(),
    };
    await withAccount(pool, accountId, (tx) =>
      tx
        .insert(idempotencyKeys)
        .values({
          accountId,
          endpoint: 'A07',
          key: idempotencyKey,
          requestHash: reqHash,
          responseStatus: 200,
          responseBody: body,
        })
        .onConflictDoUpdate({
          target: [idempotencyKeys.accountId, idempotencyKeys.endpoint, idempotencyKeys.key],
          set: { responseStatus: 200, responseBody: body },
        }),
    );

    return reply.code(200).header('cache-control', 'no-store').send(body);
  });

  // A10: cancels an unpaid room hold from the booking page, releasing nights, voucher and open links (3.5.20, T-47).
  server.post('/public/bookings/:token/requests', async (request, reply) => {
    const params = tokenParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });
    const parsed = requestBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const tokenHash = hashLinkSecret(params.data.token);
    const time = now();

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const [resv] = await tx
        .select({ id: reservations.id, status: reservations.status })
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      if (!resv) return { status: 404 as const, code: ERROR_CODES.linkInvalid };

      if (parsed.data.type !== 'cancel' || resv.status !== 'hold') {
        return { status: 409 as const, code: ERROR_CODES.stateNotAllowed };
      }

      const released = await releaseUnpaidHoldInTx(tx, {
        reservationId: resv.id,
        nextStatus: 'cancelled',
        cancelReason: parsed.data.message,
        now: time,
      });
      if (!released) return { status: 409 as const, code: ERROR_CODES.stateNotAllowed };

      await tx.insert(activityLogs).values({
        accountId,
        actorType: 'guest',
        action: 'guest.hold_cancelled',
        subjectType: 'reservation',
        subjectId: resv.id,
        metadata: { reason: parsed.data.message.slice(0, 200) },
      });
      return { status: 200 as const, body: { status: 'cancelled' } };
    });

    if ('code' in outcome) return reply.code(outcome.status).send({ code: outcome.code });
    return reply.code(200).header('cache-control', 'no-store').send(outcome.body);
  });

  // H01: inbound payment gateway webhook (3.5.9 to 3.5.17, 7.6.1 to 7.6.5, T-40 to T-45, T-173, T-174).
  // Enforces 64 KB body limit (413 if exceeded), verifies signature/token and settles atomically.
  server.post('/webhooks/payments/:gateway/:business_token', { bodyLimit: 64 * 1024 }, async (request, reply) => {
    const params = webhookParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const adapter = paymentGateways.get(params.data.gateway);
    if (!adapter) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const gwRow = await findGatewayKeyByWebhookToken(pool, params.data.gateway, params.data.business_token);
    if (!gwRow) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const rawObj = request.body;
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
      return reply.code(400).send({ code: ERROR_CODES.validationFailed });
    }

    const plainKeys = openGatewayKeys(keys, gwRow);
    const time = now();
    const verified = adapter.verifyWebhook(plainKeys, request.headers, rawObj as Record<string, unknown>, time);
    if (!verified.ok) {
      // 3.5.9, 7.6.1 (T-40): wrong signature/token or >300s clock drift -> 401 and write nothing.
      return reply.code(401).send({ code: ERROR_CODES.unauthenticated });
    }

    const outcome = await withAccount(pool, gwRow.accountId, (tx) =>
      settleGatewayPaymentInTx(tx, {
        accountId: gwRow.accountId,
        provider: params.data.gateway,
        invoiceNumber: verified.invoiceNumber,
        status: verified.status,
        paidAmountIdr: verified.paidAmountIdr,
        providerTxnId: verified.providerTxnId,
        sanitizedPayload: verified.sanitizedPayload,
        now: time,
      }),
    );

    await sendSettlementNotifications({ pool, send }, gwRow.accountId, outcome, (err, msg) =>
      request.log.error({ errorName: err.name }, msg),
    );

    return reply.code(200).send({ ok: true });
  });
}
