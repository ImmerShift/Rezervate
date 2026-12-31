// Shared atomic database operations for hold release, cancellation, balance reminders and payment settlement (3.5, 4.3, 7.6).
// Used identically by API routes (A05, A07, A10, H01) and background worker jobs.
import {
  type BookingStatus,
  balanceReminderMilestone,
  canTransitionBooking,
  computeBillTotals,
  defaultLedgerForPayment,
  formatMessageDate,
  formatMessageRupiah,
  formatReceiptNumber,
  hotelLocalClock,
  isOverdueBalanceAlertDue,
  nextStatusCheckDueAt,
  PAYMENT_REMINDER_AFTER_MINUTES,
  PAYMENT_STATUS_CHECK_OFFSETS_MINUTES,
  todayIn,
} from '@rezervate/domain';
import { and, asc, desc, eq, gt, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import { ensureStayFolioLinesInTx } from './bills.ts';
import { type Keys, openValue } from './encryption.ts';
import { createBookingLinkToken, deriveLinkSigningKey } from './link-secret.ts';
import { queueGuestMessageInTx } from './messages.ts';
import { lockHotel, releaseItemNights, takeNights } from './nights.ts';
import {
  accounts,
  activityLogs,
  consents,
  folioLines,
  guests,
  messageLogs,
  paymentGatewayKeys,
  paymentSchedules,
  payments,
  promoCodes,
  properties,
  receiptNumbers,
  refunds,
  reservationItems,
  reservations,
  staffAlerts,
  unitNights,
  units,
  unitTypes,
  users,
} from './schema.ts';
import type { Transaction } from './tenant.ts';

/**
 * Releases a single unpaid hold reservation (expired or guest-cancelled, 3.5.18 to 3.5.20, T-46, T-47).
 * Never releases a booking that already has a paid payment.
 */
export async function releaseUnpaidHoldInTx(
  tx: Transaction,
  input: {
    reservationId: number;
    nextStatus: 'expired' | 'cancelled';
    cancelReason?: string | undefined;
    now: Date;
  },
): Promise<boolean> {
  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId)).for('update');
  if (!resv || !canTransitionBooking(resv.status as BookingStatus, input.nextStatus)) return false;

  const [paidRow] = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.reservationId, resv.id), eq(payments.status, 'paid')))
    .limit(1);
  if (paidRow) return false;

  const items = await tx
    .select({ id: reservationItems.id })
    .from(reservationItems)
    .where(and(eq(reservationItems.reservationId, resv.id), eq(reservationItems.status, 'active')));
  const itemIds = items.map((item) => item.id);

  await releaseItemNights(tx, itemIds);
  if (itemIds.length > 0) {
    await tx.update(reservationItems).set({ status: 'released' }).where(inArray(reservationItems.id, itemIds));
  }

  await tx
    .update(reservations)
    .set({
      status: input.nextStatus,
      ...(input.nextStatus === 'cancelled' ? { cancelledAt: input.now, cancelReason: input.cancelReason ?? null } : {}),
      updatedAt: input.now,
    })
    .where(eq(reservations.id, resv.id));

  await tx
    .update(paymentSchedules)
    .set({ status: 'cancelled' })
    .where(and(eq(paymentSchedules.reservationId, resv.id), eq(paymentSchedules.status, 'pending')));

  // 3.5.19: close open payment links when a room hold is released.
  await tx
    .update(payments)
    .set({ status: 'expired' })
    .where(and(eq(payments.reservationId, resv.id), eq(payments.status, 'pending')));

  // 3.5.19: return voucher use so another guest can use it.
  if (resv.promoCodeId !== null) {
    await tx
      .update(promoCodes)
      .set({ usesCount: sql`GREATEST(0, ${promoCodes.usesCount} - 1)` })
      .where(eq(promoCodes.id, resv.promoCodeId));
  }

  return true;
}

/**
 * Releases all expired unpaid room holds for one property (or all properties of the active account when propertyId is null).
 * Call under lockHotel when running inside a booking transaction (3.4.26, 3.5.18, 3.5.19, T-34, T-46).
 */
export async function releaseExpiredHoldsInTx(
  tx: Transaction,
  propertyId: number | null,
  now: Date,
): Promise<{ releasedIds: number[] }> {
  const candidates = await tx
    .select({ id: reservations.id })
    .from(reservations)
    .where(
      and(
        propertyId !== null ? eq(reservations.propertyId, propertyId) : undefined,
        eq(reservations.status, 'hold'),
        lte(reservations.holdExpiresAt, now),
      ),
    );

  const releasedIds: number[] = [];
  for (const row of candidates) {
    const ok = await releaseUnpaidHoldInTx(tx, { reservationId: row.id, nextStatus: 'expired', now });
    if (ok) releasedIds.push(row.id);
  }
  return { releasedIds };
}

export interface SettlePaymentInput {
  accountId: number;
  provider: string;
  invoiceNumber: string;
  status: 'paid' | 'pending' | 'expired' | 'failed';
  paidAmountIdr: number;
  providerTxnId: string;
  sanitizedPayload: Record<string, unknown>;
  now: Date;
  encKeys?: Keys | undefined;
  linkSigningKey?: string | undefined;
  webUrl?: string | undefined;
  baseDomain?: string | undefined;
}

export type SettlePaymentOutcome =
  | { kind: 'unknown_invoice' }
  | { kind: 'already_paid' }
  | { kind: 'updated_non_paid' }
  | {
      kind: 'amount_mismatch';
      propertyId: number;
      reservationId: number;
      reference: string;
      requestedIdr: number;
      receivedIdr: number;
    }
  | {
      kind:
        | 'confirmed'
        | 'payment_recorded'
        | 'paid_needs_rebooking'
        | 'payment_on_cancelled'
        | 'duplicate_payment_refund';
      propertyId: number;
      reservationId: number;
      reference: string;
      receiptNumber: string | null;
      paidAmountIdr: number;
      totalIdr: number;
      balanceIdr: number;
      guestName: string;
      guestEmail: string | null;
      guestLocale: string;
      queuedMessageId?: number | null;
      accountSlug?: string;
      customDomain?: string | null;
    };

export interface BookingMessageInput {
  code: 'M01' | 'M03';
  /** Makes sure 1 event queues 1 message on each way (23.2.2). */
  sendKey: string;
  accountId: number;
  reservationId: number;
  amountPaidIdr: number;
  /** "-" when no money was paid, for example pay at hotel. */
  receiptNumber: string;
  totalIdr: number;
  balanceIdr: number;
  encKeys?: Keys | undefined;
  linkSigningKey?: string | undefined;
  webUrl?: string | undefined;
  baseDomain?: string | undefined;
  now: Date;
}

/**
 * Queues the booking confirmation (M01) or payment received (M03) message by email, and also by WhatsApp
 * when the guest agreed. Call it in the transaction of the event (23.2.1). Returns the email message id.
 */
export async function queueBookingMessageInTx(tx: Transaction, input: BookingMessageInput): Promise<number | null> {
  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId));
  if (!resv) return null;
  const [business] = await tx
    .select({ slug: accounts.slug, customDomain: accounts.customDomain, timezone: accounts.timezone })
    .from(accounts);
  const timeZone = business?.timezone ?? 'Asia/Makassar';
  const [guest] = await tx
    .select({
      fullName: guests.fullName,
      email: guests.email,
      whatsappE164: guests.whatsappE164,
      preferredLocale: guests.preferredLocale,
    })
    .from(guests)
    .where(eq(guests.id, resv.guestId));
  const [hotel] = await tx.select({ name: properties.name }).from(properties).where(eq(properties.id, resv.propertyId));
  const [firstItem] = await tx
    .select({ checkIn: reservationItems.checkIn, checkOut: reservationItems.checkOut })
    .from(reservationItems)
    .where(eq(reservationItems.reservationId, resv.id))
    .orderBy(asc(reservationItems.id))
    .limit(1);
  const locale: 'en' | 'id' = guest?.preferredLocale === 'id' ? 'id' : 'en';

  let bookingLink = '';
  if (input.webUrl && input.baseDomain && business?.slug) {
    const base = new URL('/', input.webUrl);
    base.hostname = business.customDomain ?? `${business.slug}.${input.baseDomain}`;
    let query = '';
    if (input.encKeys) {
      const signingKey = deriveLinkSigningKey(input.encKeys, input.linkSigningKey);
      const { token } = createBookingLinkToken(signingKey, input.accountId, resv.reference, resv.linkVersion);
      query = `?token=${encodeURIComponent(token)}`;
    }
    bookingLink = `${base.origin}/booking/result${query}`;
  }

  const message = {
    accountId: input.accountId,
    propertyId: resv.propertyId,
    reservationId: resv.id,
    guestId: resv.guestId,
    templateCode: input.code,
    recipientEmail: guest?.email ?? null,
    recipientPhone: guest?.whatsappE164 ?? null,
    locale,
    fields: {
      hotel_name: hotel?.name ?? 'Hotel',
      guest_name: guest?.fullName ?? 'Guest',
      booking_number: resv.reference,
      arrival_date: firstItem?.checkIn ? formatMessageDate(firstItem.checkIn, locale, timeZone) : '',
      departure_date: firstItem?.checkOut ? formatMessageDate(firstItem.checkOut, locale, timeZone) : '',
      total_amount: formatMessageRupiah(input.totalIdr, locale),
      amount_paid: formatMessageRupiah(input.amountPaidIdr, locale),
      balance_due: formatMessageRupiah(input.balanceIdr, locale),
      receipt_number: input.receiptNumber,
      booking_link: bookingLink,
    },
    respectQuietHours: false,
    now: input.now,
  };

  const email = await queueGuestMessageInTx(tx, { ...message, channel: 'email', sendKey: `${input.sendKey}:email` });

  // 23.5.2 (T-400): WhatsApp only when the guest agreed for this booking.
  if (guest?.whatsappE164) {
    const [consent] = await tx
      .select({ id: consents.id })
      .from(consents)
      .where(and(eq(consents.reservationId, resv.id), eq(consents.type, 'whatsapp')))
      .limit(1);
    if (consent) {
      await queueGuestMessageInTx(tx, {
        ...message,
        channel: 'whatsapp',
        sendKey: `${input.sendKey}:whatsapp`,
        noEmailFallback: true,
      });
    }
  }
  return email.kind === 'queued' ? email.logId : null;
}

/**
 * Atomically settles a verified payment message or gateway status poll (3.5.10 to 3.5.17, 4.3.4, 4.3.15, 4.3.16, 7.6.2, 7.6.3).
 * Locks payment and reservation rows, checks amount, handles overpay/cancelled refunds, confirms nights, writes folio lines and queues M03.
 */
export async function settleGatewayPaymentInTx(
  tx: Transaction,
  input: SettlePaymentInput,
): Promise<SettlePaymentOutcome> {
  const [payment] = await tx
    .select()
    .from(payments)
    .where(and(eq(payments.invoiceNumber, input.invoiceNumber), eq(payments.provider, input.provider)))
    .for('update');

  if (!payment) {
    // Section 3.10 H01: an unknown invoice number gets 200 and an alert.
    await tx.insert(staffAlerts).values({
      accountId: input.accountId,
      alertType: 'unknown_payment_invoice',
      severity: 'medium',
      title: `Unknown payment invoice ${input.invoiceNumber}`,
      details: { provider: input.provider, invoice_number: input.invoiceNumber, amount_idr: input.paidAmountIdr },
      createdAt: input.now,
    });
    return { kind: 'unknown_invoice' };
  }

  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, payment.reservationId)).for('update');
  if (!resv) return { kind: 'unknown_invoice' };

  // 3.5.11, 7.6.3 (T-41): a repeated message for a paid payment changes nothing.
  if (payment.status === 'paid') return { kind: 'already_paid' };

  if (input.status !== 'paid') {
    // 3.5.22: a "pending" message keeps the payment open, so the status check still runs.
    if (payment.status === 'pending' && input.status !== 'pending') {
      await tx
        .update(payments)
        .set({
          status: input.status,
          providerTxnId: input.providerTxnId || payment.providerTxnId,
          rawWebhookPayload: input.sanitizedPayload,
        })
        .where(eq(payments.id, payment.id));
    }
    return { kind: 'updated_non_paid' };
  }

  // 3.5.12, 7.6.2 (T-42): paid amount differs from requested amount -> keep payment pending and alert staff (M09).
  if (input.paidAmountIdr !== payment.amountIdr) {
    await tx.update(payments).set({ rawWebhookPayload: input.sanitizedPayload }).where(eq(payments.id, payment.id));
    await tx.insert(staffAlerts).values({
      accountId: input.accountId,
      propertyId: resv.propertyId,
      reservationId: resv.id,
      alertType: 'payment_amount_mismatch',
      severity: 'critical',
      title: `Amount mismatch on ${resv.reference}`,
      details: {
        invoice_number: payment.invoiceNumber,
        requested_idr: payment.amountIdr,
        received_idr: input.paidAmountIdr,
      },
      createdAt: input.now,
    });
    return {
      kind: 'amount_mismatch',
      propertyId: resv.propertyId,
      reservationId: resv.id,
      reference: resv.reference,
      requestedIdr: payment.amountIdr,
      receivedIdr: input.paidAmountIdr,
    };
  }

  const [business] = await tx
    .select({
      slug: accounts.slug,
      customDomain: accounts.customDomain,
      timezone: accounts.timezone,
      referencePrefix: accounts.referencePrefix,
    })
    .from(accounts);
  const timeZone = business?.timezone ?? 'Asia/Makassar';
  const businessDate = todayIn(timeZone, input.now);
  const receiptYear = Number(businessDate.slice(0, 4));

  const [guest] = await tx
    .select({
      id: guests.id,
      fullName: guests.fullName,
      email: guests.email,
      whatsappE164: guests.whatsappE164,
      preferredLocale: guests.preferredLocale,
    })
    .from(guests)
    .where(eq(guests.id, resv.guestId));

  const allSchedules = await tx
    .select()
    .from(paymentSchedules)
    .where(eq(paymentSchedules.reservationId, resv.id))
    .orderBy(asc(paymentSchedules.sequence));

  const coveredIds: number[] =
    payment.coveredScheduleIds.length > 0
      ? [...payment.coveredScheduleIds]
      : payment.paymentScheduleId !== null
        ? [payment.paymentScheduleId]
        : allSchedules.filter((s) => s.status === 'pending').map((s) => s.id);

  // 4.3.16 (T-97): payment arrived on a cancelled booking -> record payment, create pending refund + alert, no receipt.
  if (resv.status === 'cancelled') {
    await tx
      .update(payments)
      .set({
        status: 'paid',
        paidAt: input.now,
        providerTxnId: input.providerTxnId || payment.providerTxnId,
        rawWebhookPayload: input.sanitizedPayload,
      })
      .where(eq(payments.id, payment.id));

    await tx.insert(folioLines).values({
      accountId: input.accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      ledgerType: defaultLedgerForPayment(resv.status as BookingStatus),
      lineType: 'payment',
      category: 'online_payment',
      description: `Online payment on cancelled booking (${payment.provider})`,
      amountIdr: -input.paidAmountIdr,
      method: payment.provider,
      paymentId: payment.id,
      receiptNumber: null,
    });

    await tx.insert(refunds).values({
      accountId: input.accountId,
      reservationId: resv.id,
      paymentId: payment.id,
      calculatedRefundableIdr: input.paidAmountIdr,
      method: 'bank_transfer',
      status: 'pending',
      reason: 'Balance payment received on cancelled booking',
      createdAt: input.now,
    });

    await tx.insert(staffAlerts).values({
      accountId: input.accountId,
      propertyId: resv.propertyId,
      reservationId: resv.id,
      alertType: 'payment_on_cancelled_booking',
      severity: 'critical',
      title: `Payment received on cancelled booking ${resv.reference}`,
      details: { invoice_number: payment.invoiceNumber, amount_idr: input.paidAmountIdr },
      createdAt: input.now,
    });

    return {
      kind: 'payment_on_cancelled',
      propertyId: resv.propertyId,
      reservationId: resv.id,
      reference: resv.reference,
      receiptNumber: null,
      paidAmountIdr: input.paidAmountIdr,
      totalIdr: resv.totalIdr,
      balanceIdr: 0,
      guestName: guest?.fullName ?? 'Guest',
      guestEmail: guest?.email ?? null,
      guestLocale: guest?.preferredLocale ?? 'en',
    };
  }

  // 4.3.15 (T-97): a second payment arrived for a part that is already paid -> record payment, pending refund + alert, NO second receipt.
  const targetSchedules = allSchedules.filter((s) => coveredIds.includes(s.id));
  const alreadyPaidPart =
    (targetSchedules.length > 0 && targetSchedules.some((s) => s.status === 'paid')) ||
    (coveredIds.length === 0 && allSchedules.length > 0 && allSchedules.every((s) => s.status === 'paid'));

  if (alreadyPaidPart) {
    await tx
      .update(payments)
      .set({
        status: 'paid',
        paidAt: input.now,
        providerTxnId: input.providerTxnId || payment.providerTxnId,
        rawWebhookPayload: input.sanitizedPayload,
      })
      .where(eq(payments.id, payment.id));

    await tx.insert(folioLines).values({
      accountId: input.accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      ledgerType: defaultLedgerForPayment(resv.status as BookingStatus),
      lineType: 'payment',
      category: 'online_payment',
      description: `Duplicate online payment (${payment.provider})`,
      amountIdr: -input.paidAmountIdr,
      method: payment.provider,
      paymentId: payment.id,
      receiptNumber: null,
    });

    await tx.insert(refunds).values({
      accountId: input.accountId,
      reservationId: resv.id,
      paymentId: payment.id,
      calculatedRefundableIdr: input.paidAmountIdr,
      method: 'bank_transfer',
      status: 'pending',
      reason: 'Second payment received for an already paid part',
      createdAt: input.now,
    });

    await tx.insert(staffAlerts).values({
      accountId: input.accountId,
      propertyId: resv.propertyId,
      reservationId: resv.id,
      alertType: 'duplicate_payment_on_paid_part',
      severity: 'critical',
      title: `Duplicate payment on paid part for ${resv.reference}`,
      details: { invoice_number: payment.invoiceNumber, amount_idr: input.paidAmountIdr },
      createdAt: input.now,
    });

    return {
      kind: 'duplicate_payment_refund',
      propertyId: resv.propertyId,
      reservationId: resv.id,
      reference: resv.reference,
      receiptNumber: null,
      paidAmountIdr: input.paidAmountIdr,
      totalIdr: resv.totalIdr,
      balanceIdr: 0,
      guestName: guest?.fullName ?? 'Guest',
      guestEmail: guest?.email ?? null,
      guestLocale: guest?.preferredLocale ?? 'en',
    };
  }

  // Mark payment paid and supersede sibling pending links covering any of these parts.
  await tx
    .update(payments)
    .set({
      status: 'paid',
      paidAt: input.now,
      providerTxnId: input.providerTxnId || payment.providerTxnId,
      rawWebhookPayload: input.sanitizedPayload,
    })
    .where(eq(payments.id, payment.id));

  if (coveredIds.length > 0) {
    await tx
      .update(paymentSchedules)
      .set({ status: 'paid', paidAt: input.now })
      .where(inArray(paymentSchedules.id, coveredIds));

    const siblingPending = await tx
      .select({
        id: payments.id,
        paymentScheduleId: payments.paymentScheduleId,
        coveredScheduleIds: payments.coveredScheduleIds,
      })
      .from(payments)
      .where(and(eq(payments.reservationId, resv.id), eq(payments.status, 'pending'), ne(payments.id, payment.id)));

    const coveredSet = new Set(coveredIds);
    const toSupersede = siblingPending
      .filter(
        (p) =>
          (p.paymentScheduleId !== null && coveredSet.has(p.paymentScheduleId)) ||
          p.paymentScheduleId === null ||
          p.coveredScheduleIds.some((id) => coveredSet.has(id)),
      )
      .map((p) => p.id);

    if (toSupersede.length > 0) {
      await tx.update(payments).set({ status: 'superseded' }).where(inArray(payments.id, toSupersede));
    }
  } else {
    await tx
      .update(paymentSchedules)
      .set({ status: 'paid', paidAt: input.now })
      .where(and(eq(paymentSchedules.reservationId, resv.id), eq(paymentSchedules.status, 'pending')));
  }

  // Re-open cancelled schedules if this is a late payment on an expired hold.
  if (resv.status === 'expired') {
    for (const sched of allSchedules) {
      if (!coveredIds.includes(sched.id) && sched.status === 'cancelled') {
        await tx.update(paymentSchedules).set({ status: 'pending' }).where(eq(paymentSchedules.id, sched.id));
        sched.status = 'pending';
      }
    }
  }

  const paidSum = allSchedules
    .filter((s) => s.status === 'paid' || coveredIds.includes(s.id))
    .reduce((sum, s) => sum + s.amountIdr, 0);
  const hasOpenSchedule = allSchedules.some(
    (s) => !coveredIds.includes(s.id) && s.status === 'pending' && s.amountIdr > 0,
  );
  const nextPaymentStatus = !hasOpenSchedule && paidSum >= resv.totalIdr ? 'paid_in_full' : 'deposit_paid';

  // Generate sequential receipt number (3.5.14, 3.5.24, 4.3.4).
  const [rcpRow] = await tx
    .insert(receiptNumbers)
    .values({ accountId: input.accountId, year: receiptYear, lastSequence: 1 })
    .onConflictDoUpdate({
      target: [receiptNumbers.accountId, receiptNumbers.year],
      set: { lastSequence: sql`${receiptNumbers.lastSequence} + 1` },
    })
    .returning({ lastSequence: receiptNumbers.lastSequence });
  const receiptNumber = formatReceiptNumber(business?.referencePrefix ?? 'RZV', receiptYear, rcpRow?.lastSequence ?? 1);

  // Write stay charge folio lines once (part A room/tax, part B extras) + immutable payment folio line in part A.
  await ensureStayFolioLinesInTx(tx, input.accountId, resv, businessDate);

  await tx.insert(folioLines).values({
    accountId: input.accountId,
    reservationId: resv.id,
    folioWindow: 'A',
    businessDate,
    ledgerType: defaultLedgerForPayment(resv.status as BookingStatus),
    lineType: 'payment',
    category: 'online_payment',
    description: `Online payment (${payment.provider})`,
    amountIdr: -input.paidAmountIdr,
    method: payment.provider,
    paymentId: payment.id,
    receiptNumber,
  });

  const allBillLines = await tx
    .select({ folioWindow: folioLines.folioWindow, lineType: folioLines.lineType, amountIdr: folioLines.amountIdr })
    .from(folioLines)
    .where(eq(folioLines.reservationId, resv.id));
  const billTotals = computeBillTotals(allBillLines);
  const balanceIdr = Math.max(0, billTotals.all.balanceIdr);

  const baseInfo = {
    propertyId: resv.propertyId,
    reservationId: resv.id,
    reference: resv.reference,
    receiptNumber,
    paidAmountIdr: input.paidAmountIdr,
    totalIdr: billTotals.all.chargesIdr > 0 ? billTotals.all.chargesIdr : resv.totalIdr,
    balanceIdr,
    guestName: guest?.fullName ?? 'Guest',
    guestEmail: guest?.email ?? null,
    guestLocale: guest?.preferredLocale ?? 'en',
    accountSlug: business?.slug ?? '',
    customDomain: business?.customDomain ?? null,
  };

  // Queues M01 or M03 in the settlement transaction (23.2.1, 23.2.2, 4.3.4).
  const queueSettlementMessages = (code: 'M01' | 'M03') =>
    queueBookingMessageInTx(tx, {
      code,
      sendKey: code === 'M01' ? `M01:${resv.id}` : `M03:${payment.id}`,
      accountId: input.accountId,
      reservationId: resv.id,
      amountPaidIdr: input.paidAmountIdr,
      receiptNumber,
      totalIdr: baseInfo.totalIdr,
      balanceIdr,
      encKeys: input.encKeys,
      linkSigningKey: input.linkSigningKey,
      webUrl: input.webUrl,
      baseDomain: input.baseDomain,
      now: input.now,
    });

  // Case A: normal payment before hold expires (3.5.13, 3.5.14, T-43).
  if (resv.status === 'hold') {
    const items = await tx
      .select({ id: reservationItems.id })
      .from(reservationItems)
      .where(and(eq(reservationItems.reservationId, resv.id), eq(reservationItems.status, 'active')));
    const itemIds = items.map((item) => item.id);

    if (itemIds.length > 0) {
      await tx
        .update(unitNights)
        .set({ kind: 'confirmed', holdKind: null, holdExpiresAt: null })
        .where(inArray(unitNights.reservationItemId, itemIds));
    }

    await tx
      .update(reservations)
      .set({
        status: 'confirmed',
        paymentStatus: nextPaymentStatus,
        holdKind: null,
        holdExpiresAt: null,
        confirmedAt: input.now,
        updatedAt: input.now,
      })
      .where(eq(reservations.id, resv.id));

    await tx.insert(activityLogs).values({
      accountId: input.accountId,
      actorType: 'system',
      action: 'booking.confirmed_by_payment',
      subjectType: 'reservation',
      subjectId: resv.id,
      metadata: { receipt_number: receiptNumber, amount_idr: input.paidAmountIdr },
    });

    const queuedMessageId = await queueSettlementMessages('M01');
    return { kind: 'confirmed', ...baseInfo, queuedMessageId };
  }

  // Case B: late payment after hold expired (3.5.15, 3.5.16, T-44, T-45).
  if (resv.status === 'expired') {
    await lockHotel(tx, resv.propertyId);
    await releaseExpiredHoldsInTx(tx, resv.propertyId, input.now);

    const items = await tx
      .select()
      .from(reservationItems)
      .where(eq(reservationItems.reservationId, resv.id))
      .orderBy(asc(reservationItems.id));

    await tx.execute(sql`SAVEPOINT late_rebook`);
    let allReserved = items.length > 0;
    const assignedUpdates: { itemId: number; unitId: number }[] = [];

    for (const item of items) {
      const candidates: number[] = [item.unitId];
      if (item.unitTypeId !== null) {
        const [ut] = await tx
          .select({ inventoryMode: unitTypes.inventoryMode })
          .from(unitTypes)
          .where(eq(unitTypes.id, item.unitTypeId));
        if (ut?.inventoryMode === 'pooled') {
          const peers = await tx
            .select({ id: units.id })
            .from(units)
            .where(and(eq(units.unitTypeId, item.unitTypeId), eq(units.isActive, true)))
            .orderBy(asc(units.id));
          for (const peer of peers) {
            if (!candidates.includes(peer.id)) candidates.push(peer.id);
          }
        }
      }

      let acquired: number | null = null;
      for (const candidateUnitId of candidates) {
        await tx.execute(sql`SAVEPOINT try_unit`);
        const clash = await takeNights(tx, {
          accountId: input.accountId,
          propertyId: resv.propertyId,
          unitId: candidateUnitId,
          from: item.checkIn,
          to: item.checkOut,
          use: { kind: 'confirmed', reservationItemId: item.id },
        });
        if (!clash) {
          await tx.execute(sql`RELEASE SAVEPOINT try_unit`);
          acquired = candidateUnitId;
          break;
        }
        await tx.execute(sql`ROLLBACK TO SAVEPOINT try_unit`);
      }

      if (acquired === null) {
        allReserved = false;
        break;
      }
      assignedUpdates.push({ itemId: item.id, unitId: acquired });
    }

    if (allReserved) {
      await tx.execute(sql`RELEASE SAVEPOINT late_rebook`);
      for (const update of assignedUpdates) {
        await tx
          .update(reservationItems)
          .set({ status: 'active', unitId: update.unitId })
          .where(eq(reservationItems.id, update.itemId));
      }
      await tx
        .update(reservations)
        .set({
          status: 'confirmed',
          paymentStatus: nextPaymentStatus,
          holdKind: null,
          holdExpiresAt: null,
          confirmedAt: input.now,
          updatedAt: input.now,
        })
        .where(eq(reservations.id, resv.id));

      if (resv.promoCodeId !== null) {
        await tx
          .update(promoCodes)
          .set({ usesCount: sql`${promoCodes.usesCount} + 1` })
          .where(eq(promoCodes.id, resv.promoCodeId));
      }

      await tx.insert(activityLogs).values({
        accountId: input.accountId,
        actorType: 'system',
        action: 'booking.confirmed_late_payment',
        subjectType: 'reservation',
        subjectId: resv.id,
        metadata: { receipt_number: receiptNumber, amount_idr: input.paidAmountIdr },
      });

      const queuedMessageId = await queueSettlementMessages('M01');
      return { kind: 'confirmed', ...baseInfo, queuedMessageId };
    }

    // Room taken after hold expiry -> roll back partial nights, mark paid_needs_rebooking and alert hotel (3.5.16, T-45).
    await tx.execute(sql`ROLLBACK TO SAVEPOINT late_rebook`);
    await tx
      .update(reservations)
      .set({
        status: 'paid_needs_rebooking',
        paymentStatus: nextPaymentStatus,
        updatedAt: input.now,
      })
      .where(eq(reservations.id, resv.id));

    await tx.insert(staffAlerts).values({
      accountId: input.accountId,
      propertyId: resv.propertyId,
      reservationId: resv.id,
      alertType: 'paid_needs_rebooking',
      severity: 'critical',
      title: `Late payment needs room: ${resv.reference}`,
      details: { receipt_number: receiptNumber, amount_idr: input.paidAmountIdr },
      createdAt: input.now,
    });

    await tx.insert(activityLogs).values({
      accountId: input.accountId,
      actorType: 'system',
      action: 'booking.paid_needs_rebooking',
      subjectType: 'reservation',
      subjectId: resv.id,
      metadata: { receipt_number: receiptNumber, amount_idr: input.paidAmountIdr },
    });

    return { kind: 'paid_needs_rebooking', ...baseInfo };
  }

  // Case C (4.3.4, 23.2.1, T-76): balance payment on an already confirmed / checked-in booking.
  // One transaction marks the part, adds the bill line and receipt number, and queues M03.
  await tx
    .update(reservations)
    .set({ paymentStatus: nextPaymentStatus, updatedAt: input.now })
    .where(eq(reservations.id, resv.id));

  const queuedMessageId = await queueSettlementMessages('M03');

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorType: 'system',
    action: 'booking.balance_paid',
    subjectType: 'reservation',
    subjectId: resv.id,
    metadata: { receipt_number: receiptNumber, amount_idr: input.paidAmountIdr, balance_idr: balanceIdr },
  });

  return { kind: 'payment_recorded', ...baseInfo, queuedMessageId };
}

/** Finds unpaid holds older than 3 minutes that have not yet received M02 (3.5.21, T-48). */
export async function listDuePaymentRemindersInTx(tx: Transaction, now: Date) {
  const cutoff = new Date(now.getTime() - PAYMENT_REMINDER_AFTER_MINUTES * 60 * 1000);
  const holds = await tx
    .select({
      id: reservations.id,
      reference: reservations.reference,
      holdExpiresAt: reservations.holdExpiresAt,
      amountDueNowIdr: reservations.amountDueNowIdr,
      guestName: guests.fullName,
      guestEmail: guests.email,
      guestLocale: guests.preferredLocale,
    })
    .from(reservations)
    .innerJoin(guests, eq(guests.id, reservations.guestId))
    .where(
      and(
        eq(reservations.status, 'hold'),
        eq(reservations.paymentStatus, 'unpaid'),
        lte(reservations.createdAt, cutoff),
        gt(reservations.holdExpiresAt, now),
        isNull(reservations.paymentReminderSentAt),
      ),
    )
    .orderBy(asc(reservations.id));

  const results: {
    reservationId: number;
    reference: string;
    holdExpiresAt: Date;
    amountDueNowIdr: number;
    guestName: string;
    guestEmail: string;
    guestLocale: string;
    checkoutUrl: string | null;
  }[] = [];

  for (const hold of holds) {
    if (!hold.guestEmail || !hold.holdExpiresAt) continue;
    const [latestLink] = await tx
      .select({ checkoutUrl: payments.checkoutUrl })
      .from(payments)
      .where(and(eq(payments.reservationId, hold.id), eq(payments.status, 'pending')))
      .orderBy(desc(payments.id))
      .limit(1);
    results.push({
      reservationId: hold.id,
      reference: hold.reference,
      holdExpiresAt: hold.holdExpiresAt,
      amountDueNowIdr: hold.amountDueNowIdr,
      guestName: hold.guestName,
      guestEmail: hold.guestEmail,
      guestLocale: hold.guestLocale,
      checkoutUrl: latestLink?.checkoutUrl ?? null,
    });
  }
  return results;
}

export async function markPaymentReminderSentInTx(tx: Transaction, reservationId: number, now: Date): Promise<void> {
  await tx.update(reservations).set({ paymentReminderSentAt: now }).where(eq(reservations.id, reservationId));
}

/**
 * Finds open balance parts due for M15 at 09:00 hotel time: 3 days before due date and on due date (4.3.5 to 4.3.7, T-77).
 * Strictly skips paid parts and cancelled/non-active bookings.
 */
export async function listDueBalanceRemindersInTx(
  tx: Transaction,
  accountId: number,
  encKeys: Keys,
  now: Date,
  linkSigningKey?: string,
) {
  const [business] = await tx
    .select({ slug: accounts.slug, customDomain: accounts.customDomain, timezone: accounts.timezone })
    .from(accounts);
  if (!business) return [];

  const clock = hotelLocalClock(business.timezone, now);
  if (clock.hour !== 9) return [];

  const rows = await tx
    .select({
      scheduleId: paymentSchedules.id,
      dueDate: paymentSchedules.dueDate,
      amountIdr: paymentSchedules.amountIdr,
      reminder3dSentAt: paymentSchedules.reminder3dSentAt,
      reminderDueSentAt: paymentSchedules.reminderDueSentAt,
      reservationId: reservations.id,
      reference: reservations.reference,
      linkVersion: reservations.linkVersion,
      guestName: guests.fullName,
      guestEmail: guests.email,
      guestLocale: guests.preferredLocale,
    })
    .from(paymentSchedules)
    .innerJoin(reservations, eq(reservations.id, paymentSchedules.reservationId))
    .innerJoin(guests, eq(guests.id, reservations.guestId))
    .where(
      and(
        eq(paymentSchedules.status, 'pending'),
        gt(paymentSchedules.amountIdr, 0),
        inArray(reservations.status, ['confirmed', 'checked_in']),
      ),
    )
    .orderBy(asc(paymentSchedules.id));

  const signingKey = deriveLinkSigningKey(encKeys, linkSigningKey);

  const due: {
    scheduleId: number;
    milestone: '3d' | 'due';
    dueDate: string;
    amountIdr: number;
    reservationId: number;
    reference: string;
    guestName: string;
    guestEmail: string;
    guestLocale: string;
    accountSlug: string;
    customDomain: string | null;
    bookingToken: string | null;
  }[] = [];

  for (const row of rows) {
    if (!row.guestEmail) continue;
    const milestone = balanceReminderMilestone({
      dueDate: row.dueDate,
      hotelDate: clock.date,
      hotelHour: clock.hour,
      reminder3dSentAt: row.reminder3dSentAt,
      reminderDueSentAt: row.reminderDueSentAt,
    });
    if (!milestone) continue;

    const bookingToken = createBookingLinkToken(signingKey, accountId, row.reference, row.linkVersion).token;

    due.push({
      scheduleId: row.scheduleId,
      milestone,
      dueDate: row.dueDate,
      amountIdr: row.amountIdr,
      reservationId: row.reservationId,
      reference: row.reference,
      guestName: row.guestName,
      guestEmail: row.guestEmail,
      guestLocale: row.guestLocale,
      accountSlug: business.slug,
      customDomain: business.customDomain,
      bookingToken,
    });
  }
  return due;
}

export async function markBalanceReminderSentInTx(
  tx: Transaction,
  scheduleId: number,
  milestone: '3d' | 'due',
  now: Date,
): Promise<void> {
  if (milestone === '3d') {
    await tx.update(paymentSchedules).set({ reminder3dSentAt: now }).where(eq(paymentSchedules.id, scheduleId));
  } else {
    await tx.update(paymentSchedules).set({ reminderDueSentAt: now }).where(eq(paymentSchedules.id, scheduleId));
  }
}

/**
 * Creates 1 staff alert per overdue open balance part at 10:00 hotel time on the day after due date (4.3.8, 4.3.9, T-77).
 * Never cancels any booking.
 */
export async function createOverdueBalanceAlertsInTx(
  tx: Transaction,
  accountId: number,
  now: Date,
): Promise<{ alerted: number }> {
  const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
  if (!business) return { alerted: 0 };

  const clock = hotelLocalClock(business.timezone, now);
  if (clock.hour < 10) return { alerted: 0 };

  const rows = await tx
    .select({
      scheduleId: paymentSchedules.id,
      dueDate: paymentSchedules.dueDate,
      amountIdr: paymentSchedules.amountIdr,
      overdueAlertSentAt: paymentSchedules.overdueAlertSentAt,
      reservationId: reservations.id,
      propertyId: reservations.propertyId,
      reference: reservations.reference,
    })
    .from(paymentSchedules)
    .innerJoin(reservations, eq(reservations.id, paymentSchedules.reservationId))
    .where(
      and(
        eq(paymentSchedules.status, 'pending'),
        gt(paymentSchedules.amountIdr, 0),
        isNull(paymentSchedules.overdueAlertSentAt),
        inArray(reservations.status, ['confirmed', 'checked_in']),
      ),
    )
    .orderBy(asc(paymentSchedules.id));

  let alerted = 0;
  for (const row of rows) {
    if (
      !isOverdueBalanceAlertDue({
        dueDate: row.dueDate,
        hotelDate: clock.date,
        hotelHour: clock.hour,
        overdueAlertSentAt: row.overdueAlertSentAt,
      })
    ) {
      continue;
    }

    await tx.insert(staffAlerts).values({
      accountId,
      propertyId: row.propertyId,
      reservationId: row.reservationId,
      alertType: 'balance_overdue',
      severity: 'high',
      title: `Overdue balance on ${row.reference}`,
      details: {
        payment_schedule_id: row.scheduleId,
        due_date: row.dueDate,
        amount_idr: row.amountIdr,
      },
      createdAt: now,
    });
    await tx.update(paymentSchedules).set({ overdueAlertSentAt: now }).where(eq(paymentSchedules.id, row.scheduleId));
    alerted += 1;
  }
  return { alerted };
}

/** Finds expired pending/expired payment links due for a +5m, +30m or +6h gateway status check (3.5.22, T-48). */
export async function listPaymentsDueForStatusCheckInTx(tx: Transaction, accountId: number, encKeys: Keys, now: Date) {
  const rows = await tx
    .select({
      paymentId: payments.id,
      invoiceNumber: payments.invoiceNumber,
      provider: payments.provider,
      amountIdr: payments.amountIdr,
      expiresAt: payments.expiresAt,
      status: payments.status,
      statusChecksDone: payments.statusChecksDone,
    })
    .from(payments)
    .where(
      and(
        lte(payments.expiresAt, now),
        lte(payments.statusChecksDone, PAYMENT_STATUS_CHECK_OFFSETS_MINUTES.length - 1),
      ),
    )
    .orderBy(asc(payments.id));

  const dueRows = rows.filter((row) => {
    if (row.status !== 'pending' && row.status !== 'expired') return false;
    if (!row.expiresAt) return false;
    const dueAt = nextStatusCheckDueAt(row.expiresAt, row.statusChecksDone);
    return dueAt !== null && dueAt <= now;
  });
  if (!dueRows.length) return [];

  const gwRows = await tx.select().from(paymentGatewayKeys);
  const gwByCode = new Map(gwRows.map((g) => [g.gatewayCode, g]));

  return dueRows.flatMap((row) => {
    const gw = gwByCode.get(row.provider);
    if (!gw) return [];
    const plainKeys = JSON.parse(
      openValue(encKeys, gw.keysEnc, {
        table: 'payment_gateway_keys',
        column: 'keys_enc',
        accountId,
        rowId: gw.id,
      }),
    ) as Record<string, string>;
    return [{ ...row, environment: gw.environment, plainKeys }];
  });
}

export async function incrementPaymentStatusChecksInTx(
  tx: Transaction,
  paymentId: number,
  nextCount: number,
): Promise<void> {
  await tx.update(payments).set({ statusChecksDone: nextCount }).where(eq(payments.id, paymentId));
}

export async function logEmailMessageInTx(
  tx: Transaction,
  entry: {
    accountId: number;
    reservationId?: number | null;
    recipient: string;
    templateKey: string;
    status: 'queued' | 'sent' | 'failed';
    errorMessage?: string;
    sendKey?: string;
  },
): Promise<void> {
  await tx
    .insert(messageLogs)
    .values({
      accountId: entry.accountId,
      reservationId: entry.reservationId ?? null,
      channel: 'email',
      recipient: entry.recipient,
      templateKey: entry.templateKey,
      status: entry.status,
      errorMessage: entry.errorMessage,
      sendKey: entry.sendKey,
    })
    .onConflictDoNothing();
}

export async function updateMessageLogStatusInTx(
  tx: Transaction,
  messageLogId: number,
  status: 'sent' | 'failed',
  errorMessage?: string,
): Promise<void> {
  await tx
    .update(messageLogs)
    .set({ status, errorMessage: errorMessage ?? null })
    .where(eq(messageLogs.id, messageLogId));
}

export async function listActiveStaffEmailsInTx(tx: Transaction, roles: readonly string[]): Promise<string[]> {
  const rows = await tx.select({ email: users.email, role: users.role }).from(users).where(eq(users.isActive, true));
  return rows.filter((r) => r.email && roles.includes(r.role)).map((r) => r.email as string);
}
