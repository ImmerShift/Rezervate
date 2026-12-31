// Guest booking page (A06), retry/balance payment (A07), receipt PDF (A08), cancel preview (A09),
// cancel/change requests (A10), and payment gateway webhook (H01) (3.5, 4.1 to 4.6, 4.11).
import { createHash } from 'node:crypto';
import {
  accounts,
  activityLogs,
  bookingRequests,
  computeBookingMoneyInTx,
  computeCancelPreviewInTx,
  findAccountByHost,
  findGatewayKeyByWebhookToken,
  folioLines,
  guests,
  hashLinkSecret,
  idempotencyKeys,
  type Keys,
  listActiveStaffEmailsInTx,
  matchesLinkSecret,
  type Pool,
  paymentGatewayKeys,
  paymentSchedules,
  payments,
  properties,
  queueGuestMessageInTx,
  ratePlans,
  refunds,
  releaseUnpaidHoldInTx,
  reservationAddons,
  reservationItems,
  reservations,
  settleGatewayPaymentInTx,
  units,
  unitTypes,
  upsertGuestBookingRequestInTx,
  withAccount,
} from '@rezervate/db';
import {
  BOOKING_STATUS_ACTIONS,
  type BookingStatus,
  buildReceiptPdf,
  cancelSchedule,
  canGuestCancelBooking,
  formatMessageDate,
  formatMessageRupiah,
  isBookingLinkExpired,
  MAX_PAYMENT_LINKS_PER_PART,
  maskEmail,
  paymentLinkExpiry,
  type ReceiptPdfInput,
  type RefundStep,
  todayIn,
} from '@rezervate/domain';
import { formatRupiah, toLanguage } from '@rezervate/i18n';
import {
  defaultPaymentGateways,
  type PaymentGatewayRegistry,
  type SendEmail,
  type SendWhatsApp,
} from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { sendStaffEmail } from '../staff/staff-email.ts';
import {
  isCrossSiteMutation,
  readGuestSessionInTx,
  setPrivateGuestHeaders,
  takeRateLimitSlot,
} from './guest-auth-routes.ts';
import {
  flushQueuedMessagesForReservation,
  issuePaymentLinkForBooking,
  sendSettlementNotifications,
} from './payment-flow.ts';
import { openGatewayKeys } from './payment-settings-routes.ts';
import { fieldsOf, sendInvalid } from './shared.ts';

const WRONG_TOKEN_LIMIT_PER_MIN = 30;
const REQUEST_LIMIT_PER_MIN = 5;

const ipAddress = z.union([z.ipv4(), z.ipv6()]).nullable().catch(null);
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
  redis: Redis;
  keys: Keys;
  linkSigningKey?: string | undefined;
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

function extractSavedCancelRule(
  snapshot: Record<string, unknown> | null | undefined,
  checkIn: string | null,
  createdAt: Date,
  timeZone: string,
) {
  const data = snapshot ?? {};
  const rawWindows = Array.isArray(data.windows) ? data.windows : [];
  const windows: RefundStep[] = rawWindows
    .filter((w): w is { days_before: number; refund_percent: number } =>
      Boolean(w && typeof w === 'object' && typeof (w as { days_before?: unknown }).days_before === 'number'),
    )
    .map((w) => ({ days_before: w.days_before, refund_percent: w.refund_percent }));

  const rawSchedule = Array.isArray(data.schedule) ? data.schedule : null;
  const schedule =
    rawSchedule !== null
      ? rawSchedule
          .filter((row): row is { from?: string | null; until?: string | null; refund_percent: number } =>
            Boolean(row && typeof row === 'object'),
          )
          .map((row) => ({
            from: typeof row.from === 'string' ? row.from : null,
            until: typeof row.until === 'string' ? row.until : null,
            refund_percent: Number(row.refund_percent ?? 0),
          }))
      : checkIn
        ? cancelSchedule(windows, checkIn, todayIn(timeZone, createdAt)).map((w) => ({
            from: w.from,
            until: w.until,
            refund_percent: w.refundPercent,
          }))
        : [];

  return {
    name: typeof data.name === 'string' ? data.name : '',
    description: typeof data.description === 'string' ? data.description : '',
    refund_basis: data.refund_basis === 'percent_of_total' ? 'percent_of_total' : 'percent_of_paid',
    deposit_percent: typeof data.deposit_percent === 'number' ? data.deposit_percent : 0,
    balance_due_days: typeof data.balance_due_days === 'number' ? data.balance_due_days : 0,
    windows,
    schedule,
  };
}

export function paymentRoutes(
  server: FastifyInstance,
  {
    pool,
    redis,
    keys,
    linkSigningKey,
    send,
    sendWhatsApp,
    baseDomain,
    webUrl,
    now,
    paymentGateways = defaultPaymentGateways(),
    renderReceiptPdf = buildReceiptPdf,
  }: PaymentRouteDeps,
) {
  /**
   * 4.1.11 (T-90): After 30 wrong link tokens in 1 minute from an IP, refuse EVERY link request
   * from that IP (including valid tokens) with 429.
   */
  async function isLinkIpBlocked(request: FastifyRequest): Promise<boolean> {
    const ip = ipAddress.parse(request.ip) ?? 'unknown';
    const raw = await redis.get(`rl:link_miss:${ip}`);
    return Number(raw ?? '0') >= WRONG_TOKEN_LIMIT_PER_MIN;
  }

  async function rejectInvalidLink(request: FastifyRequest, reply: FastifyReply) {
    const ip = ipAddress.parse(request.ip) ?? 'unknown';
    const key = `rl:link_miss:${ip}`;
    const replies = await redis.multi().incr(key).expire(key, 60, 'NX').exec();
    const count = Number(replies?.[0]?.[1] ?? 1);
    if (count > WRONG_TOKEN_LIMIT_PER_MIN) {
      return reply.code(429).send({ code: ERROR_CODES.rateLimited });
    }
    return reply.code(404).send({ code: ERROR_CODES.linkInvalid });
  }

  // A06: returns full guest booking page data with saved prices/rules, added charges, open request & refund status
  // (3.5.23 to 3.5.27, 4.1, 4.2, 4.3, 4.4, 4.5.14, 4.5.17, T-49, T-69 to T-75, T-78, T-90 to T-94, T-98).
  server.get('/public/bookings/:token', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    if (await isLinkIpBlocked(request)) return reply.code(429).send({ code: ERROR_CODES.rateLimited });

    const params = tokenParams.safeParse(request.params);
    if (!params.success) return rejectInvalidLink(request, reply);

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return rejectInvalidLink(request, reply);

    const tokenHash = hashLinkSecret(params.data.token);
    const time = now();

    const found = await withAccount(pool, accountId, async (tx) => {
      const [resv] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      // 4.1.9 (T-90): constant-time SHA-256 hash comparison.
      if (!resv?.stayPortalTokenHash || !matchesLinkSecret(params.data.token, resv.stayPortalTokenHash)) {
        return null;
      }

      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
      const timeZone = business?.timezone ?? 'Asia/Makassar';
      const today = todayIn(timeZone, time);

      const items = await tx
        .select({
          id: reservationItems.id,
          checkIn: reservationItems.checkIn,
          checkOut: reservationItems.checkOut,
          nights: reservationItems.nights,
          adults: reservationItems.adults,
          children: reservationItems.children,
          accommodationIdr: reservationItems.accommodationIdr,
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

      const lastCheckOut = items.reduce<string | null>(
        (latest, item) => (!latest || item.checkOut > latest ? item.checkOut : latest),
        null,
      );
      // 4.1.4 (T-70): link stops working after 90 days past departure date.
      if (isBookingLinkExpired(lastCheckOut, today)) return null;

      // Release an expired unpaid hold immediately if the 60s worker has not reached it yet.
      let status = resv.status as BookingStatus;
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

      const [hotel] = await tx.select().from(properties).where(eq(properties.id, resv.propertyId)).limit(1);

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

      const allRefunds = await tx
        .select()
        .from(refunds)
        .where(eq(refunds.reservationId, resv.id))
        .orderBy(desc(refunds.id));

      const requestRows = await tx
        .select()
        .from(bookingRequests)
        .where(eq(bookingRequests.reservationId, resv.id))
        .orderBy(desc(bookingRequests.createdAt), desc(bookingRequests.id));

      const processedRefunds = allRefunds.filter((r) => r.status === 'processed').reverse();
      const pendingRefund = allRefunds.find((r) => r.status === 'pending' || r.status === 'approved');
      const latestProcessedRefund = allRefunds.find((r) => r.status === 'processed');

      // 4.5.17 (T-83): refund status on cancelled booking: waiting, sent with date, or not due.
      const refundSummary = pendingRefund
        ? {
            state: 'waiting' as const,
            amount_idr: pendingRefund.approvedAmountIdr ?? pendingRefund.calculatedRefundableIdr,
            sent_at: null,
            reference_note: null,
          }
        : latestProcessedRefund
          ? {
              state: 'sent' as const,
              amount_idr: latestProcessedRefund.approvedAmountIdr ?? latestProcessedRefund.calculatedRefundableIdr,
              sent_at: (latestProcessedRefund.processedAt ?? latestProcessedRefund.createdAt).toISOString(),
              reference_note: latestProcessedRefund.referenceNote ?? '',
            }
          : {
              state: 'not_due' as const,
              amount_idr: 0,
              sent_at: null,
              reference_note: null,
            };

      const receiptLines = allFolioLines.filter((line) => line.lineType === 'payment' && Boolean(line.receiptNumber));
      // 4.2.7 (T-92): list each charge that staff added to the bill after the booking, with date and amount.
      // A reversed line and its reversing line cancel out (a removed or moved charge), so the guest sees neither.
      const reversedIds = new Set(allFolioLines.map((line) => line.reversesFolioLineId));
      const addedCharges = allFolioLines
        .filter(
          (line) =>
            line.createdBy !== null &&
            line.lineType !== 'payment' &&
            line.lineType !== 'refund' &&
            line.reversesFolioLineId === null &&
            !reversedIds.has(line.id),
        )
        .map((line) => ({
          id: line.id,
          // The day the charge was added. A move to a different part keeps it.
          date: todayIn(timeZone, line.createdAt),
          description: line.description,
          category: line.category,
          amount_idr: line.amountIdr,
        }));

      // 4.2.3 (T-72): paid = sum(payments) - sum(refunds), balance = total - paid.
      const { totalIdr, paidIdr, balanceIdr: dueIdr } = await computeBookingMoneyInTx(tx, resv);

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
      // Without a payment gateway, for example pay at hotel only, a Pay button can only fail.
      const [gateway] = await tx
        .select({ id: paymentGatewayKeys.id })
        .from(paymentGatewayKeys)
        .innerJoin(accounts, eq(accounts.paymentProvider, paymentGatewayKeys.gatewayCode))
        .limit(1);
      const canRetryPayment =
        Boolean(gateway) &&
        Boolean(firstOpenPart) &&
        (status === 'hold' || isBalanceStatus) &&
        attemptsOnPart < MAX_PAYMENT_LINKS_PER_PART &&
        paymentLinkExpiry(status === 'hold' ? resv.holdExpiresAt : null, time, isBalanceStatus ? 'balance' : 'hold') !==
          null;

      // 4.2.2 (T-72): prefer saved room and rate names from priceSnapshot so later edits never rewrite saved bookings.
      const snapshotRooms = Array.isArray((resv.priceSnapshot as { rooms?: unknown })?.rooms)
        ? ((resv.priceSnapshot as { rooms: { room_name?: string; rate_name?: string }[] }).rooms ?? [])
        : [];
      const firstCheckIn = items[0]?.checkIn ?? null;
      const openReq = requestRows.find((r) => r.status === 'open') ?? null;
      const lastClosedReq = requestRows.find((r) => r.status !== 'open') ?? null;
      const hotelAddress = hotel
        ? [hotel.street, hotel.kabupaten, hotel.province, hotel.postalCode].filter(Boolean).join(', ')
        : '';

      return {
        reference: resv.reference,
        status,
        payment_status: resv.paymentStatus,
        booking_language: toLanguage(guest?.preferredLocale),
        check_in: firstCheckIn,
        check_out: lastCheckOut,
        nights: items[0]?.nights ?? 0,
        hotel: {
          name: hotel?.name ?? 'Hotel',
          address: hotelAddress,
          whatsapp: hotel?.whatsappE164 ?? null,
          email: hotel?.email ?? null,
          check_in_time: hotel?.checkInTime?.slice(0, 5) ?? '14:00',
          check_out_time: hotel?.checkOutTime?.slice(0, 5) ?? '11:00',
        },
        rooms: items.map((item, idx) => ({
          id: item.id,
          room_name:
            snapshotRooms[idx]?.room_name ||
            (item.inventoryMode === 'pooled' && item.typeName ? item.typeName : item.unitName),
          rate_name: snapshotRooms[idx]?.rate_name || item.rateName || '',
          nights: item.nights,
          adults: item.adults,
          children: item.children,
          accommodation_idr: item.accommodationIdr,
        })),
        extras: addonsList.map((e) => ({
          id: e.id,
          name: e.nameSnapshot,
          quantity: e.quantity,
          total_idr: e.totalIdr,
        })),
        added_charges: addedCharges,
        cancel_rule: extractSavedCancelRule(resv.policySnapshot, firstCheckIn, resv.createdAt, timeZone),
        actions: [...BOOKING_STATUS_ACTIONS[status]],
        can_cancel: firstCheckIn ? canGuestCancelBooking(status, firstCheckIn, today) : status === 'hold',
        can_request_change: status === 'confirmed',
        open_request: openReq
          ? {
              id: openReq.id,
              type: openReq.type,
              message: openReq.message,
              requested_date: openReq.requestedDate,
              created_at: openReq.createdAt.toISOString(),
            }
          : null,
        last_closed_request: lastClosedReq
          ? {
              id: lastClosedReq.id,
              type: lastClosedReq.type,
              message: lastClosedReq.message,
              status: lastClosedReq.status,
              reply: lastClosedReq.reply,
              closed_at: lastClosedReq.closedAt ? lastClosedReq.closedAt.toISOString() : null,
            }
          : null,
        refund_summary: refundSummary,
        total_idr: totalIdr,
        paid_idr: paidIdr,
        due_idr: dueIdr,
        open_parts_count: openParts.length,
        next_part_amount_idr: firstOpenPart?.amountIdr ?? 0,
        next_part_due_date: firstOpenPart?.dueDate ?? null,
        all_open_amount_idr: allOpenAmountIdr,
        can_pay_balance: isBalanceStatus && openParts.length > 0 && canRetryPayment,
        can_pay_all: Boolean(gateway) && isBalanceStatus && openParts.length >= 2,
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

    if (!found) return rejectInvalidLink(request, reply);
    return reply.send(found);
  });

  // A09: GET /public/bookings/:token/cancel-preview (4.5.1 to 4.5.6, T-79, T-80, T-81, T-99).
  server.get('/public/bookings/:token/cancel-preview', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    if (await isLinkIpBlocked(request)) return reply.code(429).send({ code: ERROR_CODES.rateLimited });

    const params = tokenParams.safeParse(request.params);
    if (!params.success) return rejectInvalidLink(request, reply);

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return rejectInvalidLink(request, reply);

    const tokenHash = hashLinkSecret(params.data.token);
    const time = now();

    const preview = await withAccount(pool, accountId, async (tx) => {
      const [resv] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      if (!resv?.stayPortalTokenHash || !matchesLinkSecret(params.data.token, resv.stayPortalTokenHash)) {
        return null;
      }

      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
      const timeZone = business?.timezone ?? 'Asia/Makassar';
      const today = todayIn(timeZone, time);

      const items = await tx
        .select({ checkOut: reservationItems.checkOut })
        .from(reservationItems)
        .where(eq(reservationItems.reservationId, resv.id));
      const lastCheckOut = items.reduce<string | null>(
        (latest, item) => (!latest || item.checkOut > latest ? item.checkOut : latest),
        null,
      );
      if (isBookingLinkExpired(lastCheckOut, today)) return null;

      return computeCancelPreviewInTx(tx, resv, time);
    });

    if (!preview) return rejectInvalidLink(request, reply);
    return reply.send(preview);
  });

  // A08: returns one immutable receipt as a PDF file in the booking's language (4.1.10, 4.4.1 to 4.4.8, T-78, T-91, T-98).
  server.get('/public/bookings/:token/receipts/:receipt_number', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    if (await isLinkIpBlocked(request)) return reply.code(429).send({ code: ERROR_CODES.rateLimited });

    const params = receiptParams.safeParse(request.params);
    if (!params.success) return rejectInvalidLink(request, reply);

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return rejectInvalidLink(request, reply);

    const tokenHash = hashLinkSecret(params.data.token);
    const time = now();

    const receiptData = await withAccount(pool, accountId, async (tx) => {
      let [resv] = await tx.select().from(reservations).where(eq(reservations.stayPortalTokenHash, tokenHash)).limit(1);

      let authorizedByLink = Boolean(
        resv?.stayPortalTokenHash && matchesLinkSecret(params.data.token, resv.stayPortalTokenHash),
      );

      if (authorizedByLink && resv) {
        const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
        const today = todayIn(business?.timezone ?? 'Asia/Makassar', time);
        const stayItems = await tx
          .select({ checkOut: reservationItems.checkOut })
          .from(reservationItems)
          .where(eq(reservationItems.reservationId, resv.id));
        const lastOut = stayItems.reduce<string | null>(
          (latest, item) => (!latest || item.checkOut > latest ? item.checkOut : latest),
          null,
        );
        if (isBookingLinkExpired(lastOut, today)) authorizedByLink = false;
      }

      // 4.4.5: also permit a signed-in guest session accessing a receipt belonging to their own email.
      if (!authorizedByLink) {
        const guestSession = await readGuestSessionInTx(tx, request.headers.cookie, time);
        if (!guestSession) return { kind: 'invalid_link' as const };
        const [byRef] = resv
          ? [resv]
          : await tx.select().from(reservations).where(eq(reservations.reference, params.data.token)).limit(1);
        if (!byRef) return { kind: 'invalid_link' as const };
        const [ownerGuest] = await tx
          .select({ email: guests.email })
          .from(guests)
          .where(eq(guests.id, byRef.guestId))
          .limit(1);
        if (
          !ownerGuest?.email ||
          ownerGuest.email.trim().toLowerCase() !== guestSession.user.email.trim().toLowerCase()
        ) {
          return { kind: 'invalid_link' as const };
        }
        resv = byRef;
      }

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

      const { totalIdr: bookingTotalIdr, balanceIdr } = await computeBookingMoneyInTx(tx, resv);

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

    if (receiptData.kind === 'invalid_link') return rejectInvalidLink(request, reply);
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
        .header('x-robots-tag', 'noindex, nofollow')
        .header('referrer-policy', 'no-referrer')
        .send(Buffer.from(pdfBytes));
    } catch {
      // 4.4.8 (T-98): if PDF generation fails, tell the UI cleanly so it keeps the payment row and shows the message.
      return reply.code(503).send({ code: ERROR_CODES.fileNotReady });
    }
  });

  // A07: creates (or reuses per 4.3.10) a payment link for an active booking hold or open balance.
  server.post('/public/bookings/:token/pay', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    if (isCrossSiteMutation(request)) return reply.code(403).send({ code: ERROR_CODES.forbidden });
    if (await isLinkIpBlocked(request)) return reply.code(429).send({ code: ERROR_CODES.rateLimited });

    const rawKey = request.headers['idempotency-key'];
    const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!idempotencyKey || idempotencyKey.length > 80) {
      return sendInvalid(reply, ['idempotency-key']);
    }

    const params = tokenParams.safeParse(request.params);
    if (!params.success) return rejectInvalidLink(request, reply);
    const parsed = payBody.safeParse(request.body ?? {});
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return rejectInvalidLink(request, reply);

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
        .select({ id: reservations.id, stayPortalTokenHash: reservations.stayPortalTokenHash })
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      if (!resv?.stayPortalTokenHash || !matchesLinkSecret(params.data.token, resv.stayPortalTokenHash)) {
        return { kind: 'not_found' as const };
      }
      return { kind: 'found' as const, reservationId: resv.id };
    });

    if (lookup.kind === 'conflict') return reply.code(409).send({ code: ERROR_CODES.idempotencyConflict });
    if (lookup.kind === 'replay') return reply.code(lookup.status).send(lookup.body);
    if (lookup.kind === 'not_found') return rejectInvalidLink(request, reply);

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

    return reply.code(200).send(body);
  });

  // A10: cancels an unpaid room hold (3.5.20, T-47) OR creates/replaces the single open cancel/change request
  // on a confirmed booking and sends M07 to owner, manager and front desk (4.5.6 to 4.5.14, 4.6.1, 4.11.3, 4.11.6, T-82, T-100, T-103).
  server.post('/public/bookings/:token/requests', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    // 4.11.6 (T-103): refuse mutating request sent by a different website.
    if (isCrossSiteMutation(request)) return reply.code(403).send({ code: ERROR_CODES.forbidden });
    if (await isLinkIpBlocked(request)) return reply.code(429).send({ code: ERROR_CODES.rateLimited });

    // 4.11.3: at most 5 cancel or change requests per IP per minute.
    const clientIp = ipAddress.parse(request.ip) ?? 'unknown';
    if (!(await takeRateLimitSlot(redis, `rl:a10:${clientIp}`, REQUEST_LIMIT_PER_MIN, 60))) {
      return reply.code(429).send({ code: ERROR_CODES.rateLimited });
    }

    const params = tokenParams.safeParse(request.params);
    if (!params.success) return rejectInvalidLink(request, reply);
    const parsed = requestBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return rejectInvalidLink(request, reply);

    const tokenHash = hashLinkSecret(params.data.token);
    const time = now();

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const [resv] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      if (!resv?.stayPortalTokenHash || !matchesLinkSecret(params.data.token, resv.stayPortalTokenHash)) {
        return { kind: 'invalid_link' as const };
      }

      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
      const timeZone = business?.timezone ?? 'Asia/Makassar';
      const today = todayIn(timeZone, time);

      const stayItems = await tx
        .select({ checkIn: reservationItems.checkIn, checkOut: reservationItems.checkOut })
        .from(reservationItems)
        .where(eq(reservationItems.reservationId, resv.id))
        .orderBy(asc(reservationItems.id));
      const firstCheckIn = stayItems[0]?.checkIn ?? null;
      const lastCheckOut = stayItems.reduce<string | null>(
        (latest, item) => (!latest || item.checkOut > latest ? item.checkOut : latest),
        null,
      );
      if (isBookingLinkExpired(lastCheckOut, today)) return { kind: 'invalid_link' as const };

      // Case 1: Unpaid room hold -> guest cancels it directly (3.5.20, 4.5.6, T-47).
      if (resv.status === 'hold') {
        if (parsed.data.type !== 'cancel' || (firstCheckIn && firstCheckIn <= today)) {
          return { kind: 'error' as const, status: 409 as const, code: ERROR_CODES.stateNotAllowed };
        }
        const released = await releaseUnpaidHoldInTx(tx, {
          reservationId: resv.id,
          nextStatus: 'cancelled',
          cancelReason: parsed.data.message,
          now: time,
        });
        if (!released) return { kind: 'error' as const, status: 409 as const, code: ERROR_CODES.stateNotAllowed };

        const [guest] = await tx.select().from(guests).where(eq(guests.id, resv.guestId)).limit(1);
        const [hotel] = await tx
          .select({ name: properties.name })
          .from(properties)
          .where(eq(properties.id, resv.propertyId))
          .limit(1);
        const locale: 'en' | 'id' = guest?.preferredLocale === 'id' ? 'id' : 'en';
        await queueGuestMessageInTx(tx, {
          accountId,
          propertyId: resv.propertyId,
          reservationId: resv.id,
          guestId: resv.guestId,
          templateCode: 'M04',
          channel: 'email',
          recipientEmail: guest?.email ?? null,
          locale,
          fields: {
            hotel_name: hotel?.name ?? 'Hotel',
            guest_name: guest?.fullName ?? 'Guest',
            booking_number: resv.reference,
            arrival_date: firstCheckIn ? formatMessageDate(firstCheckIn, locale, timeZone) : '',
            departure_date: lastCheckOut ? formatMessageDate(lastCheckOut, locale, timeZone) : '',
            refund_amount: formatMessageRupiah(0, locale),
          },
          sendKey: `M04:hold:${resv.id}:email`,
          respectQuietHours: false,
          now: time,
        });

        await tx.insert(activityLogs).values({
          accountId,
          actorType: 'guest',
          action: 'guest.hold_cancelled',
          subjectType: 'reservation',
          subjectId: resv.id,
          metadata: { reason: parsed.data.message.slice(0, 200) },
        });
        return { kind: 'hold_cancelled' as const, reservationId: resv.id };
      }

      // Case 2: Confirmed booking -> upsert single open cancel/change request without modifying the booking (4.5.7 to 4.5.14, 4.6.1).
      if (resv.status === 'confirmed') {
        const upserted = await upsertGuestBookingRequestInTx(tx, {
          accountId,
          reservationId: resv.id,
          type: parsed.data.type,
          message: parsed.data.message,
          now: time,
        });
        if (upserted.kind === 'not_found') return { kind: 'invalid_link' as const };
        if (upserted.kind === 'state_not_allowed') {
          return { kind: 'error' as const, status: 409 as const, code: ERROR_CODES.stateNotAllowed };
        }
        return { kind: 'request_saved' as const, saved: upserted };
      }

      return { kind: 'error' as const, status: 409 as const, code: ERROR_CODES.stateNotAllowed };
    });

    if (outcome.kind === 'invalid_link') return rejectInvalidLink(request, reply);
    if (outcome.kind === 'error') return reply.code(outcome.status).send({ code: outcome.code });

    if (outcome.kind === 'hold_cancelled') {
      await flushQueuedMessagesForReservation(
        { pool, send, sendWhatsApp, now: () => time },
        accountId,
        outcome.reservationId,
        (err, msg) => request.log.error({ errorName: err.name }, msg),
      );
      return reply.code(200).send({ status: 'cancelled' });
    }

    // 4.5.11 (T-82): send M07 outside DB transaction to owner, manager and front desk (reservations).
    const saved = outcome.saved;
    const staffEmails = await withAccount(pool, accountId, (tx) =>
      listActiveStaffEmailsInTx(tx, ['owner', 'manager', 'reservations']),
    );
    const staffLink = `${webUrl.replace(/\/$/, '')}/admin/bookings/${saved.reservationId}/bill`;
    const refundLine =
      saved.type === 'cancel'
        ? `\nRefund for today (${saved.requestedDate}): ${formatRupiah(saved.refundTodayIdr)}`
        : '';
    for (const to of staffEmails) {
      await sendStaffEmail({ pool, send }, accountId, 'M07', {
        to,
        subject: `Guest ${saved.type} request for ${saved.reference}`,
        text: `Guest: ${saved.guestName}\nStay: ${saved.stayLabel}\nRequest date: ${saved.requestedDate}\nType: ${saved.type}\nMessage: ${saved.message}${refundLine}\nOpen in admin: ${staffLink}`,
      }).catch((err: Error) => request.log.error({ errorName: err.name }, 'M07 guest request email failed'));
    }

    return reply.code(201).send({
      request_id: saved.requestId,
      type: saved.type,
      message: saved.message,
      requested_date: saved.requestedDate,
      status: 'open',
      refund_today_idr: saved.type === 'cancel' ? saved.refundTodayIdr : null,
    });
  });

  // H01: inbound payment gateway webhook (3.5.9 to 3.5.17, 4.3.4, 4.3.15, 4.3.16, 7.6.1 to 7.6.5).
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
        linkSigningKey,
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
