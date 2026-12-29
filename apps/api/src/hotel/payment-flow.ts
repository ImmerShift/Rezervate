// Payment link creation (outside DB transaction, 3.5.1 to 3.5.7) and settlement notifications (M01, M08, M09, M17).
import {
  accounts,
  guests,
  type Keys,
  type Pool,
  paymentGatewayKeys,
  paymentSchedules,
  payments,
  properties,
  reservations,
  type SettlePaymentOutcome,
  users,
  withAccount,
} from '@rezervate/db';
import { formatInvoiceNumber, MAX_PAYMENT_LINKS_PER_PART, paymentLinkExpiry } from '@rezervate/domain';
import { formatRupiah, toLanguage } from '@rezervate/i18n';
import {
  defaultPaymentGateways,
  type PaymentEnvironment,
  type PaymentGatewayRegistry,
  type SendEmail,
} from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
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
  | { kind: 'ok'; paymentUrl: string; expiresAt: Date; invoiceNumber: string }
  | { kind: 'no_gateway' }
  | { kind: 'provider_down'; bookingToken: string; reference: string; holdExpiresAt: Date | null }
  | { kind: 'error'; status: number; code: string };

/**
 * Issues a payment gateway checkout link for an open payment part of a booking (3.5.1 to 3.5.7, T-36 to T-38).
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

    const payAll = Boolean(input.payAll && payable.length > 1);
    const firstPart = payable[0] as (typeof payable)[number];
    const targetScheduleId = payAll ? null : firstPart.id;
    const amountIdr = payAll ? payable.reduce((sum, p) => sum + p.amountIdr, 0) : firstPart.amountIdr;

    const linkExpiresAt = paymentLinkExpiry(resv.status === 'hold' ? resv.holdExpiresAt : null, time);
    if (!linkExpiresAt) return { kind: 'error' as const, status: 409, code: ERROR_CODES.holdEnded };

    const priorPayments = await tx
      .select({ id: payments.id, status: payments.status })
      .from(payments)
      .where(
        and(
          eq(payments.reservationId, resv.id),
          targetScheduleId === null
            ? isNull(payments.paymentScheduleId)
            : eq(payments.paymentScheduleId, targetScheduleId),
        ),
      );

    // 3.5.6 (T-38): maximum 5 payment links per payment part.
    if (priorPayments.length >= MAX_PAYMENT_LINKS_PER_PART) {
      return { kind: 'error' as const, status: 409, code: ERROR_CODES.tooManyAttempts };
    }

    // 3.5.7 (T-38): mark any earlier open pending link for the same part as superseded.
    await tx
      .update(payments)
      .set({ status: 'superseded' })
      .where(
        and(
          eq(payments.reservationId, resv.id),
          targetScheduleId === null
            ? isNull(payments.paymentScheduleId)
            : eq(payments.paymentScheduleId, targetScheduleId),
          eq(payments.status, 'pending'),
        ),
      );

    const invoiceNumber = formatInvoiceNumber(
      resv.reference,
      payAll ? 0 : firstPart.sequence,
      priorPayments.length + 1,
    );
    const [inserted] = await tx
      .insert(payments)
      .values({
        accountId: input.accountId,
        reservationId: resv.id,
        paymentScheduleId: targetScheduleId,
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

    const returnBase = new URL('/', webUrl);
    returnBase.hostname = business.customDomain ?? `${business.slug}.${baseDomain}`;
    const returnUrl = `${returnBase.origin}/booking/result?token=${encodeURIComponent(input.bookingToken)}`;
    const webhookUrl = webhookUrlFor(webUrl, gwRow.gatewayCode, openWebhookToken(keys, gwRow));

    return {
      kind: 'ready' as const,
      paymentId: inserted?.id as number,
      invoiceNumber,
      amountIdr,
      linkExpiresAt,
      holdExpiresAt: resv.holdExpiresAt,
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

/** Sends M01/M17/M08/M09 emails outside the database transaction after payment settlement (3.5.12, 3.5.16, 3.5.17). */
export async function sendSettlementNotifications(
  { pool, send }: { pool: Pool; send: SendEmail },
  accountId: number,
  outcome: SettlePaymentOutcome,
  logError: (err: Error, msg: string) => void = () => {},
): Promise<void> {
  if (outcome.kind === 'unknown_invoice' || outcome.kind === 'already_paid' || outcome.kind === 'updated_non_paid') {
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
        text: `${outcome.guestName} paid ${formatRupiah(outcome.paidAmountIdr)} (receipt ${outcome.receiptNumber}) after the room hold expired, and no room is free for those dates. Contact the guest to arrange a room or refund.`,
      }).catch((err: Error) => logError(err, 'M08 email failed'));
    }
    return;
  }

  if (outcome.kind === 'confirmed') {
    // 3.5.17 (T-43): M01 to guest, M17 to owner, manager and front desk.
    if (outcome.guestEmail) {
      const isId = toLanguage(outcome.guestLocale) === 'id';
      await sendStaffEmail({ pool, send }, accountId, 'M01', {
        to: outcome.guestEmail,
        subject: isId ? `Reservasi dikonfirmasi: ${outcome.reference}` : `Booking confirmed: ${outcome.reference}`,
        text: isId
          ? `Halo ${outcome.guestName},\n\nReservasi Anda ${outcome.reference} telah dikonfirmasi.\nDibayar: ${formatRupiah(outcome.paidAmountIdr)} (Kwitansi ${outcome.receiptNumber}).\nTotal: ${formatRupiah(outcome.totalIdr)}.`
          : `Hi ${outcome.guestName},\n\nYour booking ${outcome.reference} is confirmed.\nPaid: ${formatRupiah(outcome.paidAmountIdr)} (Receipt ${outcome.receiptNumber}).\nTotal: ${formatRupiah(outcome.totalIdr)}.`,
      }).catch((err: Error) => logError(err, 'M01 email failed'));
    }

    const receivers = staffRows.filter((u) => u.email && ['owner', 'manager', 'reservations'].includes(u.role));
    for (const staff of receivers) {
      await sendStaffEmail({ pool, send }, accountId, 'M17', {
        to: staff.email as string,
        subject: `New booking ${outcome.reference}`,
        text: `${outcome.guestName} booked ${outcome.reference}. Total: ${formatRupiah(outcome.totalIdr)}, paid: ${formatRupiah(outcome.paidAmountIdr)} (Receipt ${outcome.receiptNumber}).`,
      }).catch((err: Error) => logError(err, 'M17 email failed'));
    }
  }
}
