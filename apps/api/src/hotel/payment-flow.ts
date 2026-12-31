// Payment link creation (outside DB transaction, 3.5.1 to 3.5.7, 4.3.1 to 4.3.12) and settlement notifications (M01, M03, M08, M09, M17).
import { randomUUID } from 'node:crypto';
import {
  accounts,
  guests,
  type Keys,
  listDueQueuedMessagesInTx,
  type Pool,
  paymentGatewayKeys,
  paymentSchedules,
  payments,
  properties,
  recordMessageAttemptOutcomeInTx,
  reservations,
  type SettlePaymentOutcome,
  users,
  withAccount,
} from '@rezervate/db';
import {
  canReuseOpenPaymentLink,
  formatInvoiceNumber,
  MAX_PAYMENT_LINKS_PER_PART,
  paymentLinkExpiry,
} from '@rezervate/domain';
import { formatRupiah } from '@rezervate/i18n';
import {
  defaultPaymentGateways,
  isRecipientRefusedError,
  type PaymentEnvironment,
  type PaymentGatewayRegistry,
  type SendEmail,
  type SendWhatsApp,
} from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { sendStaffEmail } from '../staff/staff-email.ts';
import { openGatewayKeys, openWebhookToken, webhookUrlFor } from './payment-settings-routes.ts';

export interface IssueLinkDeps {
  pool: Pool;
  keys: Keys;
  webUrl: string;
  baseDomain: string;
  paymentGateways?: PaymentGatewayRegistry;
  now: () => Date;
}

export type IssueLinkOutcome =
  | { kind: 'ok'; paymentUrl: string; expiresAt: Date; invoiceNumber: string; reused?: boolean }
  | { kind: 'no_gateway' }
  | { kind: 'provider_down'; bookingToken: string; reference: string; holdExpiresAt: Date | null }
  | { kind: 'error'; status: number; code: string };

/** Builds the guest-facing booking page URL on the hotel's domain (4.3.12, M03, M15). */
export function bookingPageUrl(
  webUrl: string,
  baseDomain: string,
  account: { slug: string; customDomain: string | null },
  bookingToken: string | null,
  returned = false,
): string {
  const base = new URL('/', webUrl);
  base.hostname = account.customDomain ?? `${account.slug}.${baseDomain}`;
  if (!bookingToken) return `${base.origin}/booking/result`;
  return `${base.origin}/booking/result?token=${encodeURIComponent(bookingToken)}${returned ? '&returned=1' : ''}`;
}

/**
 * Issues a payment gateway checkout link for an open payment part (or all open parts) of a booking
 * (3.5.1 to 3.5.7, 4.3.1 to 4.3.3, 4.3.10 to 4.3.12, T-36 to T-38, T-74, T-75, T-95).
 * Commits the pending payment row before calling the external gateway so no DB transaction stays open (3.5.2).
 */
export async function issuePaymentLinkForBooking(
  { pool, keys, webUrl, baseDomain, paymentGateways = defaultPaymentGateways(), now }: IssueLinkDeps,
  input: { accountId: number; reservationId: number; bookingToken: string; payAll?: boolean },
): Promise<IssueLinkOutcome> {
  const time = now();

  const prepared = await withAccount(pool, input.accountId, async (tx) => {
    const [resv] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId)).for('update');
    if (!resv) return { kind: 'error' as const, status: 404, code: ERROR_CODES.linkInvalid };

    if (resv.status === 'hold' && resv.holdExpiresAt && resv.holdExpiresAt <= time) {
      return { kind: 'error' as const, status: 409, code: ERROR_CODES.holdEnded };
    }
    if (resv.status !== 'hold' && resv.status !== 'confirmed' && resv.status !== 'checked_in') {
      return { kind: 'error' as const, status: 409, code: ERROR_CODES.stateNotAllowed };
    }

    const [business] = await tx
      .select({
        slug: accounts.slug,
        customDomain: accounts.customDomain,
        paymentProvider: accounts.paymentProvider,
      })
      .from(accounts);
    if (!business?.paymentProvider) return { kind: 'no_gateway' as const };

    const [gwRow] = await tx
      .select()
      .from(paymentGatewayKeys)
      .where(eq(paymentGatewayKeys.gatewayCode, business.paymentProvider))
      .limit(1);
    if (!gwRow) return { kind: 'no_gateway' as const };

    const openParts = await tx
      .select()
      .from(paymentSchedules)
      .where(and(eq(paymentSchedules.reservationId, resv.id), eq(paymentSchedules.status, 'pending')))
      .orderBy(asc(paymentSchedules.sequence));
    const payable = openParts.filter((part) => part.amountIdr > 0);
    if (!payable.length) return { kind: 'error' as const, status: 409, code: ERROR_CODES.paymentNotDue };

    const isBalance = resv.status === 'confirmed' || resv.status === 'checked_in';
    const payAll = Boolean(input.payAll && payable.length > 1);
    const firstPart = payable[0] as (typeof payable)[number];
    const targetScheduleId = payAll ? null : firstPart.id;
    const targetScheduleIds = payAll ? payable.map((p) => p.id) : [firstPart.id];
    const amountIdr = payAll ? payable.reduce((sum, p) => sum + p.amountIdr, 0) : firstPart.amountIdr;

    const existingRows = await tx
      .select()
      .from(payments)
      .where(eq(payments.reservationId, resv.id))
      .orderBy(desc(payments.id));

    // 4.3.10 (T-95): for balance payments, reuse an open link for the same parts & amount if > 5 minutes remain.
    if (isBalance) {
      const reusable = existingRows.find((row) =>
        canReuseOpenPaymentLink(
          {
            status: row.status,
            checkoutUrl: row.checkoutUrl,
            amountIdr: row.amountIdr,
            coveredScheduleIds:
              row.coveredScheduleIds.length > 0
                ? row.coveredScheduleIds
                : row.paymentScheduleId !== null
                  ? [row.paymentScheduleId]
                  : [],
            expiresAt: row.expiresAt,
          },
          targetScheduleIds,
          amountIdr,
          time,
        ),
      );
      if (reusable?.checkoutUrl && reusable.expiresAt) {
        return {
          kind: 'reused' as const,
          paymentUrl: reusable.checkoutUrl,
          expiresAt: reusable.expiresAt,
          invoiceNumber: reusable.invoiceNumber,
        };
      }
    }

    // 4.3.3 (T-74): balance links work for 24 hours; hold links use 30 minutes clamped to hold expiry (3.5.3).
    const linkExpiresAt = paymentLinkExpiry(
      isBalance ? null : resv.holdExpiresAt,
      time,
      isBalance ? 'balance' : 'hold',
    );
    if (!linkExpiresAt) return { kind: 'error' as const, status: 409, code: ERROR_CODES.holdEnded };

    const matchingAttempts = existingRows.filter((row) => {
      if (targetScheduleId === null) return row.paymentScheduleId === null;
      return row.paymentScheduleId === targetScheduleId;
    });

    // 3.5.6 (T-38): maximum 5 payment links per payment part.
    if (matchingAttempts.length >= MAX_PAYMENT_LINKS_PER_PART) {
      return { kind: 'error' as const, status: 409, code: ERROR_CODES.tooManyAttempts };
    }

    // 3.5.7 & 4.3.11 (T-38, T-95): mark any earlier open pending links covering the same schedule parts as superseded.
    const targetSet = new Set(targetScheduleIds);
    const toSupersedeIds = existingRows
      .filter((row) => {
        if (row.status !== 'pending') return false;
        const rowCovered =
          row.coveredScheduleIds.length > 0
            ? row.coveredScheduleIds
            : row.paymentScheduleId !== null
              ? [row.paymentScheduleId]
              : [];
        return rowCovered.length === 0 || rowCovered.some((id) => targetSet.has(id));
      })
      .map((row) => row.id);

    if (toSupersedeIds.length > 0) {
      await tx.update(payments).set({ status: 'superseded' }).where(inArray(payments.id, toSupersedeIds));
    }

    const invoiceNumber = formatInvoiceNumber(
      resv.reference,
      payAll ? 0 : firstPart.sequence,
      matchingAttempts.length + 1,
    );
    const [inserted] = await tx
      .insert(payments)
      .values({
        accountId: input.accountId,
        reservationId: resv.id,
        paymentScheduleId: targetScheduleId,
        coveredScheduleIds: targetScheduleIds,
        invoiceNumber,
        provider: gwRow.gatewayCode,
        method: 'online',
        amountIdr,
        status: 'pending',
        expiresAt: linkExpiresAt,
        createdAt: time,
      })
      .returning({ id: payments.id });

    const [guest] = await tx
      .select({ fullName: guests.fullName, email: guests.email, whatsappE164: guests.whatsappE164 })
      .from(guests)
      .where(eq(guests.id, resv.guestId));
    const [hotel] = await tx
      .select({ name: properties.name })
      .from(properties)
      .where(eq(properties.id, resv.propertyId));

    // 4.3.12 (T-96): return URL points to the guest's booking page (with returned=1 for balance polling).
    const returnUrl = bookingPageUrl(webUrl, baseDomain, business, input.bookingToken, isBalance);
    const webhookUrl = webhookUrlFor(webUrl, gwRow.gatewayCode, openWebhookToken(keys, gwRow));

    return {
      kind: 'ready' as const,
      paymentId: inserted?.id as number,
      invoiceNumber,
      amountIdr,
      linkExpiresAt,
      holdExpiresAt: isBalance ? null : resv.holdExpiresAt,
      reference: resv.reference,
      gatewayCode: gwRow.gatewayCode,
      environment: gwRow.environment as PaymentEnvironment,
      plainKeys: openGatewayKeys(keys, gwRow),
      guestName: guest?.fullName ?? 'Guest',
      guestEmail: guest?.email ?? '',
      guestPhone: guest?.whatsappE164 ?? '',
      description: `${hotel?.name ?? 'Hotel'} booking ${resv.reference}`,
      returnUrl,
      webhookUrl,
    };
  });

  if (prepared.kind === 'reused') {
    return {
      kind: 'ok',
      paymentUrl: prepared.paymentUrl,
      expiresAt: prepared.expiresAt,
      invoiceNumber: prepared.invoiceNumber,
      reused: true,
    };
  }
  if (prepared.kind !== 'ready') return prepared;

  const adapter = paymentGateways.get(prepared.gatewayCode);
  if (!adapter) {
    return {
      kind: 'provider_down',
      bookingToken: input.bookingToken,
      reference: prepared.reference,
      holdExpiresAt: prepared.holdExpiresAt,
    };
  }

  // 3.5.1 & 3.5.2: external gateway call strictly outside any DB transaction.
  const durationSeconds = Math.max(120, Math.floor((prepared.linkExpiresAt.getTime() - time.getTime()) / 1000));
  try {
    const link = await adapter.createPaymentLink(
      prepared.environment,
      prepared.plainKeys,
      {
        invoiceNumber: prepared.invoiceNumber,
        amountIdr: prepared.amountIdr,
        durationSeconds,
        guestName: prepared.guestName,
        guestEmail: prepared.guestEmail,
        guestPhone: prepared.guestPhone,
        description: prepared.description,
        returnUrl: prepared.returnUrl,
        webhookUrl: prepared.webhookUrl,
      },
      time,
    );

    // Clamp link expiry so it never outlives the room hold (3.5.3).
    const finalExpiry =
      prepared.holdExpiresAt && link.expiresAt.getTime() > prepared.holdExpiresAt.getTime()
        ? prepared.holdExpiresAt
        : link.expiresAt;

    await withAccount(pool, input.accountId, (tx) =>
      tx
        .update(payments)
        .set({
          checkoutUrl: link.checkoutUrl,
          providerTxnId: link.providerTxnId,
          expiresAt: finalExpiry,
        })
        .where(eq(payments.id, prepared.paymentId)),
    );

    return {
      kind: 'ok',
      paymentUrl: link.checkoutUrl,
      expiresAt: finalExpiry,
      invoiceNumber: prepared.invoiceNumber,
    };
  } catch {
    // 3.5.5 (T-37): gateway down or timeout -> keep the room hold intact and mark this attempt failed.
    await withAccount(pool, input.accountId, (tx) =>
      tx.update(payments).set({ status: 'failed' }).where(eq(payments.id, prepared.paymentId)),
    );
    return {
      kind: 'provider_down',
      bookingToken: input.bookingToken,
      reference: prepared.reference,
      holdExpiresAt: prepared.holdExpiresAt,
    };
  }
}

/** Delivers queued outbox messages for a reservation outside DB transactions; failures never block bookings (23.2.9). */
export async function flushQueuedMessagesForReservation(
  {
    pool,
    send,
    sendWhatsApp,
    now = () => new Date(),
  }: { pool: Pool; send: SendEmail; sendWhatsApp?: SendWhatsApp | undefined; now?: () => Date },
  accountId: number,
  reservationId: number,
  logError: (err: Error, msg: string) => void = () => {},
): Promise<void> {
  const time = now();
  const due = await withAccount(pool, accountId, (tx) =>
    listDueQueuedMessagesInTx(tx, accountId, time, 50, reservationId),
  );
  for (const item of due) {
    if (item.channel === 'email' && item.guestEmailBounced) continue;
    try {
      let providerMessageId = `msg-${randomUUID()}`;
      if (item.channel === 'whatsapp') {
        if (!sendWhatsApp) throw Object.assign(new Error('WhatsApp provider unavailable'), { refusedAddress: true });
        const res = await sendWhatsApp({
          to: item.recipient,
          templateCode: item.templateKey,
          locale: item.locale,
          text: item.body,
        });
        if (res?.providerMessageId) providerMessageId = res.providerMessageId;
      } else {
        const res = await send({
          to: item.recipient,
          subject: item.subject,
          text: item.body,
          fromName: item.hotelName,
          ...(item.hotelEmail ? { replyTo: item.hotelEmail } : {}),
          ...(item.isMarketing && item.stopLink ? { listUnsubscribeUrl: item.stopLink } : {}),
        });
        if (res?.providerMessageId) providerMessageId = res.providerMessageId;
      }
      await withAccount(pool, accountId, (tx) =>
        recordMessageAttemptOutcomeInTx(tx, {
          accountId,
          item,
          outcome: { kind: 'sent', providerMessageId },
          now: time,
        }),
      );
    } catch (error) {
      const err = error as Error;
      logError(err, `${item.templateKey} delivery failed; scheduled for retry`);
      await withAccount(pool, accountId, (tx) =>
        recordMessageAttemptOutcomeInTx(tx, {
          accountId,
          item,
          outcome: isRecipientRefusedError(err)
            ? { kind: 'refused', reason: err.message || 'Recipient refused' }
            : { kind: 'transient_error', reason: err.message || err.name || 'Send failed' },
          now: time,
        }),
      );
    }
  }
}

/** Sends M01/M03/M17/M08/M09 emails outside the database transaction after payment settlement (3.5.12, 3.5.16, 3.5.17, 4.3.4, 23.2.1, 23.2.9). */
export async function sendSettlementNotifications(
  {
    pool,
    send,
    sendWhatsApp,
    now = () => new Date(),
  }: {
    pool: Pool;
    send: SendEmail;
    sendWhatsApp?: SendWhatsApp | undefined;
    keys?: Keys;
    webUrl?: string;
    baseDomain?: string;
    now?: () => Date;
  },
  accountId: number,
  outcome: SettlePaymentOutcome,
  logError: (err: Error, msg: string) => void = () => {},
): Promise<void> {
  if (
    outcome.kind === 'unknown_invoice' ||
    outcome.kind === 'already_paid' ||
    outcome.kind === 'updated_non_paid' ||
    outcome.kind === 'payment_on_cancelled' ||
    outcome.kind === 'duplicate_payment_refund'
  ) {
    return;
  }

  // 4.3.4 & 23.2.1 (T-76, T-400): M03 was queued atomically inside settleGatewayPaymentInTx; deliver outside tx.
  if (outcome.kind === 'payment_recorded') {
    await flushQueuedMessagesForReservation(
      { pool, send, sendWhatsApp, now },
      accountId,
      outcome.reservationId,
      logError,
    );
    return;
  }

  const staffRows = await withAccount(pool, accountId, (tx) =>
    tx
      .select({ email: users.email, role: users.role, locale: users.preferredLocale })
      .from(users)
      .where(eq(users.isActive, true)),
  );

  if (outcome.kind === 'amount_mismatch') {
    const receivers = staffRows.filter((u) => u.email && ['owner', 'manager', 'accountant'].includes(u.role));
    for (const staff of receivers) {
      await sendStaffEmail({ pool, send }, accountId, 'M09', {
        to: staff.email as string,
        subject: `Payment amount mismatch for ${outcome.reference}`,
        text: `Booking ${outcome.reference} requested ${formatRupiah(outcome.requestedIdr)}, but the gateway reported ${formatRupiah(outcome.receivedIdr)}. The payment was kept pending for review.`,
      }).catch((err: Error) => logError(err, 'M09 email failed'));
    }
    return;
  }

  if (outcome.kind === 'paid_needs_rebooking') {
    const receivers = staffRows.filter((u) => u.email && ['owner', 'manager'].includes(u.role));
    for (const staff of receivers) {
      await sendStaffEmail({ pool, send }, accountId, 'M08', {
        to: staff.email as string,
        subject: `Room needed for paid booking ${outcome.reference}`,
        text: `${outcome.guestName} paid ${formatRupiah(outcome.paidAmountIdr)} (receipt ${outcome.receiptNumber ?? '-'}) after the room hold expired, and no room is free for those dates. Contact the guest to arrange a room or refund.`,
      }).catch((err: Error) => logError(err, 'M08 email failed'));
    }
    return;
  }

  if (outcome.kind === 'confirmed') {
    await sendConfirmedNotifications({ pool, send, sendWhatsApp, now }, accountId, outcome, logError);
  }
}

/** Sends the queued M01 to the guest and M17 to the staff for a booking that just became Confirmed (3.5.17). */
export async function sendConfirmedNotifications(
  {
    pool,
    send,
    sendWhatsApp,
    now = () => new Date(),
  }: { pool: Pool; send: SendEmail; sendWhatsApp?: SendWhatsApp | undefined; now?: () => Date },
  accountId: number,
  booking: {
    reservationId: number;
    reference: string;
    guestName: string;
    totalIdr: number;
    paidAmountIdr?: number;
    receiptNumber?: string | null;
  },
  logError: (err: Error, msg: string) => void = () => {},
): Promise<void> {
  // M01 (email and WhatsApp) was queued in the transaction that confirmed the booking (23.2.1).
  await flushQueuedMessagesForReservation(
    { pool, send, sendWhatsApp, now },
    accountId,
    booking.reservationId,
    logError,
  );

  const receivers = await withAccount(pool, accountId, (tx) =>
    tx
      .select({ email: users.email })
      .from(users)
      .where(and(eq(users.isActive, true), inArray(users.role, ['owner', 'manager', 'reservations']))),
  );
  for (const staff of receivers) {
    if (!staff.email) continue;
    await sendStaffEmail({ pool, send }, accountId, 'M17', {
      to: staff.email,
      subject: `New booking ${booking.reference}`,
      text: `${booking.guestName} booked ${booking.reference}. Total: ${formatRupiah(booking.totalIdr)}, paid: ${formatRupiah(booking.paidAmountIdr ?? 0)} (Receipt ${booking.receiptNumber ?? '-'}).`,
    }).catch((err: Error) => logError(err, 'M17 email failed'));
  }
}
