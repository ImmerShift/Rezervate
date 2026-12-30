// Guest booking result/status (A06), retry/balance payment (A07), receipt PDF (A08), hold cancel (A10) and gateway webhook (H01).
import { createHash } from 'node:crypto';
import {
  accounts,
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
  properties,
  ratePlans,
  refunds,
  releaseUnpaidHoldInTx,
  reservationAddons,
  reservationItems,
  reservations,
  settleGatewayPaymentInTx,
  units,
  unitTypes,
  withAccount,
} from '@rezervate/db';
import {
  buildReceiptPdf,
  computeBillTotals,
  MAX_PAYMENT_LINKS_PER_PART,
  maskEmail,
  paymentLinkExpiry,
  type ReceiptPdfInput,
} from '@rezervate/domain';
import { toLanguage } from '@rezervate/i18n';
import {
  defaultPaymentGateways,
  type PaymentGatewayRegistry,
  type SendEmail,
  type SendWhatsApp,
} from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import * as z from 'zod';
import { issuePaymentLinkForBooking, sendSettlementNotifications } from './payment-flow.ts';
import { openGatewayKeys } from './payment-settings-routes.ts';
import { fieldsOf, sendInvalid } from './shared.ts';

const tokenParams = z.object({ token: z.string().min(10).max(200) });
const receiptParams = z.object({
  token: z.string().min(10).max(200),
  receipt_number: z.string().min(3).max(64),
});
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
  sendWhatsApp?: SendWhatsApp | undefined;
  baseDomain: string;
  webUrl: string;
  now: () => Date;
  paymentGateways?: PaymentGatewayRegistry;
  renderReceiptPdf?: (input: ReceiptPdfInput) => Uint8Array;
}

function formatMethodLabel(method: string | null | undefined, language: 'en' | 'id'): string {
  const value = (method ?? 'online').toLowerCase();
  if (value === 'xendit') return language === 'id' ? 'Pembayaran online (Xendit)' : 'Online payment (Xendit)';
  if (value === 'midtrans') return language === 'id' ? 'Pembayaran online (Midtrans)' : 'Online payment (Midtrans)';
  if (value === 'cash') return language === 'id' ? 'Tunai' : 'Cash';
  if (value === 'bank_transfer') return language === 'id' ? 'Transfer bank' : 'Bank transfer';
  if (value === 'card_terminal') return language === 'id' ? 'Kartu (EDC)' : 'Card terminal';
  return language === 'id' ? `Pembayaran online (${value})` : `Online payment (${value})`;
}

export function paymentRoutes(
  server: FastifyInstance,
  {
    pool,
    keys,
    send,
    sendWhatsApp,
    baseDomain,
    webUrl,
    now,
    paymentGateways = defaultPaymentGateways(),
    renderReceiptPdf = buildReceiptPdf,
  }: PaymentRouteDeps,
) {
  // A06: returns booking status, masked email, open balance parts, receipts and processed refunds (3.5.23 to 3.5.27, 4.3, 4.4, T-49, T-74, T-75, T-78, T-98).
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
        .select({ fullName: guests.fullName, email: guests.email, preferredLocale: guests.preferredLocale })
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

      const allFolioLines = await tx
        .select()
        .from(folioLines)
        .where(eq(folioLines.reservationId, resv.id))
        .orderBy(asc(folioLines.id));

      // 4.4.7 (T-98): list each refund that staff processed/sent, with its date, amount and bank reference.
      const processedRefunds = await tx
        .select()
        .from(refunds)
        .where(and(eq(refunds.reservationId, resv.id), eq(refunds.status, 'processed')))
        .orderBy(asc(refunds.id));

      const receiptLines = allFolioLines.filter((line) => line.lineType === 'payment' && Boolean(line.receiptNumber));
      const billTotals = computeBillTotals(
        allFolioLines.map((line) => ({
          folioWindow: line.folioWindow,
          lineType: line.lineType,
          amountIdr: line.amountIdr,
        })),
      );

      const hasChargeLines = allFolioLines.some((line) => line.lineType !== 'payment' && line.lineType !== 'refund');
      const totalIdr = hasChargeLines ? billTotals.all.chargesIdr : resv.totalIdr;
      const paidIdr =
        allFolioLines.length > 0
          ? billTotals.all.paymentsIdr
          : paymentRows.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amountIdr, 0);
      const dueIdr = Math.max(0, totalIdr - paidIdr);

      const openParts = schedules.filter((s) => s.status === 'pending' && s.amountIdr > 0);
      const firstOpenPart = openParts[0] ?? null;
      const allOpenAmountIdr = openParts.reduce((sum, part) => sum + part.amountIdr, 0);
      const attemptsOnPart = firstOpenPart
        ? paymentRows.filter((p) => p.paymentScheduleId === firstOpenPart.id).length
        : 0;
      const activePendingLink = paymentRows.find(
        (p) => p.status === 'pending' && p.checkoutUrl && (!p.expiresAt || p.expiresAt > time),
      );
      const isBalanceStatus = status === 'confirmed' || status === 'checked_in';
      const canRetryPayment =
        Boolean(firstOpenPart) &&
        (status === 'hold' || isBalanceStatus) &&
        attemptsOnPart < MAX_PAYMENT_LINKS_PER_PART &&
        paymentLinkExpiry(status === 'hold' ? resv.holdExpiresAt : null, time, isBalanceStatus ? 'balance' : 'hold') !==
          null;

      return {
        reference: resv.reference,
        status,
        payment_status: resv.paymentStatus,
        booking_language: toLanguage(guest?.preferredLocale),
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
        total_idr: totalIdr,
        paid_idr: paidIdr,
        due_idr: dueIdr,
        open_parts_count: openParts.length,
        next_part_amount_idr: firstOpenPart?.amountIdr ?? 0,
        next_part_due_date: firstOpenPart?.dueDate ?? null,
        all_open_amount_idr: allOpenAmountIdr,
        can_pay_balance: isBalanceStatus && openParts.length > 0 && canRetryPayment,
        can_pay_all: isBalanceStatus && openParts.length >= 2,
        payment_parts: schedules.map((s) => ({
          sequence: s.sequence,
          label: s.label,
          amount_idr: s.amountIdr,
          due_date: s.dueDate,
          status: s.status,
          paid_at: s.paidAt ? s.paidAt.toISOString() : null,
        })),
        receipts: receiptLines.map((r) => ({
          receipt_number: r.receiptNumber as string,
          amount_idr: Math.abs(r.amountIdr),
          payment_date: r.businessDate,
          method: r.method ?? 'online',
          issued_at: r.createdAt.toISOString(),
          pdf_url: `/api/public/bookings/${encodeURIComponent(params.data.token)}/receipts/${encodeURIComponent(r.receiptNumber as string)}`,
        })),
        refunds: processedRefunds.map((ref) => ({
          id: ref.id,
          amount_idr: ref.approvedAmountIdr ?? ref.calculatedRefundableIdr,
          processed_at: (ref.processedAt ?? ref.createdAt).toISOString(),
          reference_note: ref.referenceNote ?? '',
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

  // A08: returns one immutable receipt as a PDF file in the booking's language (4.4.1 to 4.4.8, T-78, T-98).
  server.get('/public/bookings/:token/receipts/:receipt_number', async (request, reply) => {
    const params = receiptParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const tokenHash = hashLinkSecret(params.data.token);

    const receiptData = await withAccount(pool, accountId, async (tx) => {
      const [resv] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      if (!resv) return { kind: 'invalid_link' as const };

      // 4.4.5 (T-78): receipt must belong strictly to THIS booking.
      const [line] = await tx
        .select()
        .from(folioLines)
        .where(
          and(
            eq(folioLines.reservationId, resv.id),
            eq(folioLines.lineType, 'payment'),
            eq(folioLines.receiptNumber, params.data.receipt_number),
          ),
        )
        .limit(1);
      if (!line?.receiptNumber) return { kind: 'not_found' as const };

      const [business] = await tx.select({ name: accounts.name }).from(accounts);
      const [hotel] = await tx.select().from(properties).where(eq(properties.id, resv.propertyId));
      const [guest] = await tx
        .select({ fullName: guests.fullName, preferredLocale: guests.preferredLocale })
        .from(guests)
        .where(eq(guests.id, resv.guestId));

      const items = await tx
        .select({
          checkIn: reservationItems.checkIn,
          checkOut: reservationItems.checkOut,
          unitName: units.name,
          typeName: unitTypes.name,
          inventoryMode: unitTypes.inventoryMode,
        })
        .from(reservationItems)
        .innerJoin(units, eq(units.id, reservationItems.unitId))
        .leftJoin(unitTypes, eq(unitTypes.id, reservationItems.unitTypeId))
        .where(eq(reservationItems.reservationId, resv.id))
        .orderBy(asc(reservationItems.id));

      const allLines = await tx
        .select({ folioWindow: folioLines.folioWindow, lineType: folioLines.lineType, amountIdr: folioLines.amountIdr })
        .from(folioLines)
        .where(eq(folioLines.reservationId, resv.id));
      const totals = computeBillTotals(allLines);
      const hasCharges = allLines.some((l) => l.lineType !== 'payment' && l.lineType !== 'refund');
      const bookingTotalIdr = hasCharges ? totals.all.chargesIdr : resv.totalIdr;
      const balanceIdr = Math.max(0, bookingTotalIdr - totals.all.paymentsIdr);

      const [nextOpenPart] = await tx
        .select({ dueDate: paymentSchedules.dueDate })
        .from(paymentSchedules)
        .where(and(eq(paymentSchedules.reservationId, resv.id), eq(paymentSchedules.status, 'pending')))
        .orderBy(asc(paymentSchedules.sequence))
        .limit(1);

      const language = toLanguage(guest?.preferredLocale);
      const hotelAddress = hotel
        ? [hotel.street, hotel.kabupaten, hotel.province, hotel.postalCode].filter(Boolean).join(', ')
        : '';
      const roomNames = items
        .map((item) => (item.inventoryMode === 'pooled' && item.typeName ? item.typeName : item.unitName))
        .join(', ');
      const stayDates = items[0] ? `${items[0].checkIn} to ${items[0].checkOut}` : '';
      const stayLabel = roomNames ? `${stayDates} (${roomNames})` : stayDates;

      const pdfInput: ReceiptPdfInput = {
        language,
        hotelName: hotel?.name ?? 'Hotel',
        businessName: business?.name ?? hotel?.name ?? 'Business',
        hotelAddress,
        receiptNumber: line.receiptNumber,
        paymentDate: line.businessDate,
        guestName: guest?.fullName ?? 'Guest',
        bookingReference: resv.reference,
        stayLabel,
        paymentMethod: formatMethodLabel(line.method, language),
        amountReceivedIdr: Math.abs(line.amountIdr),
        bookingTotalIdr,
        balanceIdr,
        balanceDueDate: balanceIdr > 0 ? (nextOpenPart?.dueDate ?? null) : null,
      };
      return { kind: 'ok' as const, receiptNumber: line.receiptNumber, pdfInput };
    });

    if (receiptData.kind === 'invalid_link') return reply.code(404).send({ code: ERROR_CODES.linkInvalid });
    if (receiptData.kind === 'not_found') return reply.code(404).send({ code: ERROR_CODES.notFound });

    try {
      const pdfBytes = renderReceiptPdf(receiptData.pdfInput);
      const safeFile = receiptData.receiptNumber.replace(/[^A-Za-z0-9._-]/g, '');
      return reply
        .code(200)
        .header('content-type', 'application/pdf')
        .header('content-disposition', `inline; filename="${safeFile}.pdf"`)
        .header('x-content-type-options', 'nosniff')
        .header('cache-control', 'private, no-store')
        .send(Buffer.from(pdfBytes));
    } catch {
      // 4.4.8 (T-98): if PDF generation fails, tell the UI cleanly so it keeps the payment row and shows the message.
      return reply.code(503).header('cache-control', 'no-store').send({ code: ERROR_CODES.fileNotReady });
    }
  });

  // A07: creates (or reuses per 4.3.10) a payment link for an active booking hold or open balance (3.5.3 to 3.5.7, 4.3.1 to 4.3.3, 4.3.10 to 4.3.12).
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

  // H01: inbound payment gateway webhook (3.5.9 to 3.5.17, 4.3.4, 4.3.15, 4.3.16, 7.6.1 to 7.6.5, T-40 to T-45, T-76, T-97).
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
        encKeys: keys,
        webUrl,
        baseDomain,
        now: time,
      }),
    );

    await sendSettlementNotifications(
      { pool, send, sendWhatsApp, keys, webUrl, baseDomain, now },
      gwRow.accountId,
      outcome,
      (err, msg) => request.log.error({ errorName: err.name }, msg),
    );

    return reply.code(200).send({ ok: true });
  });
}
