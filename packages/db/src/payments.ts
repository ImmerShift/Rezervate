// Shared atomic database operations for hold release, cancellation and payment settlement (3.5, 7.6).
// Used identically by API routes (A05, A07, A10, H01) and background worker jobs.
import {
  type BookingStatus,
  canTransitionBooking,
  defaultLedgerForPayment,
  formatReceiptNumber,
  nextStatusCheckDueAt,
  PAYMENT_REMINDER_AFTER_MINUTES,
  PAYMENT_STATUS_CHECK_OFFSETS_MINUTES,
  todayIn,
} from '@rezervate/domain';
import { and, asc, desc, eq, gt, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import { type Keys, openValue } from './encryption.ts';
import { lockHotel, releaseItemNights, takeNights } from './nights.ts';
import {
  accounts,
  activityLogs,
  folioLines,
  guests,
  messageLogs,
  paymentGatewayKeys,
  paymentSchedules,
  payments,
  promoCodes,
  receiptNumbers,
  reservationAddons,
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
  status: 'paid' | 'expired' | 'failed';
  paidAmountIdr: number;
  providerTxnId: string;
  sanitizedPayload: Record<string, unknown>;
  now: Date;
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
      kind: 'confirmed' | 'payment_recorded' | 'paid_needs_rebooking' | 'payment_on_cancelled';
      propertyId: number;
      reservationId: number;
      reference: string;
      receiptNumber: string;
      paidAmountIdr: number;
      totalIdr: number;
      guestName: string;
      guestEmail: string | null;
      guestLocale: string;
    };

/**
 * Atomically settles a verified payment message or gateway status poll (3.5.10 to 3.5.17, 7.6.2, 7.6.3).
 * Locks payment and reservation rows, checks amount, confirms nights, writes folio lines and receipt number.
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
    if (payment.status === 'pending') {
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
    .select({ timezone: accounts.timezone, referencePrefix: accounts.referencePrefix })
    .from(accounts);
  const timeZone = business?.timezone ?? 'Asia/Makassar';
  const businessDate = todayIn(timeZone, input.now);
  const receiptYear = Number(businessDate.slice(0, 4));

  const [guest] = await tx
    .select({ fullName: guests.fullName, email: guests.email, preferredLocale: guests.preferredLocale })
    .from(guests)
    .where(eq(guests.id, resv.guestId));

  // Mark payment paid and close sibling pending links on the same schedule part.
  await tx
    .update(payments)
    .set({
      status: 'paid',
      paidAt: input.now,
      providerTxnId: input.providerTxnId || payment.providerTxnId,
      rawWebhookPayload: input.sanitizedPayload,
    })
    .where(eq(payments.id, payment.id));

  if (payment.paymentScheduleId !== null) {
    await tx
      .update(payments)
      .set({ status: 'superseded' })
      .where(
        and(
          eq(payments.reservationId, resv.id),
          eq(payments.paymentScheduleId, payment.paymentScheduleId),
          eq(payments.status, 'pending'),
          ne(payments.id, payment.id),
        ),
      );
    await tx
      .update(paymentSchedules)
      .set({ status: 'paid', paidAt: input.now })
      .where(eq(paymentSchedules.id, payment.paymentScheduleId));
  } else {
    await tx
      .update(paymentSchedules)
      .set({ status: 'paid', paidAt: input.now })
      .where(and(eq(paymentSchedules.reservationId, resv.id), eq(paymentSchedules.status, 'pending')));
  }

  // Re-open cancelled schedules if this is a late payment on an expired hold.
  const allSchedules = await tx
    .select()
    .from(paymentSchedules)
    .where(eq(paymentSchedules.reservationId, resv.id))
    .orderBy(asc(paymentSchedules.sequence));
  if (resv.status === 'expired') {
    for (const sched of allSchedules) {
      if (sched.id !== payment.paymentScheduleId && sched.status === 'cancelled') {
        await tx.update(paymentSchedules).set({ status: 'pending' }).where(eq(paymentSchedules.id, sched.id));
        sched.status = 'pending';
      }
    }
  }

  const paidSum = allSchedules
    .filter((s) => s.status === 'paid' || s.id === payment.paymentScheduleId)
    .reduce((sum, s) => sum + s.amountIdr, 0);
  const nextPaymentStatus = paidSum >= resv.totalIdr ? 'paid_in_full' : 'deposit_paid';

  // Generate sequential receipt number (3.5.14, 3.5.24).
  const [rcpRow] = await tx
    .insert(receiptNumbers)
    .values({ accountId: input.accountId, year: receiptYear, lastSequence: 1 })
    .onConflictDoUpdate({
      target: [receiptNumbers.accountId, receiptNumbers.year],
      set: { lastSequence: sql`${receiptNumbers.lastSequence} + 1` },
    })
    .returning({ lastSequence: receiptNumbers.lastSequence });
  const receiptNumber = formatReceiptNumber(business?.referencePrefix ?? 'RZV', receiptYear, rcpRow?.lastSequence ?? 1);

  // Write stay charge folio lines once (on first settlement) + immutable payment folio line (3.5.14, T-43).
  const existingCharges = await tx
    .select({ id: folioLines.id })
    .from(folioLines)
    .where(and(eq(folioLines.reservationId, resv.id), ne(folioLines.lineType, 'payment')))
    .limit(1);

  if (existingCharges.length === 0) {
    const items = await tx
      .select()
      .from(reservationItems)
      .where(eq(reservationItems.reservationId, resv.id))
      .orderBy(asc(reservationItems.id));
    const extras = await tx
      .select()
      .from(reservationAddons)
      .where(eq(reservationAddons.reservationId, resv.id))
      .orderBy(asc(reservationAddons.id));

    const lines: (typeof folioLines.$inferInsert)[] = [];
    const accommodation = items.reduce((sum, item) => sum + item.accommodationIdr, 0);
    const extraGuest = items.reduce((sum, item) => sum + item.extraGuestIdr, 0);
    const cleaning = items.reduce((sum, item) => sum + item.cleaningIdr, 0);

    if (accommodation > 0) {
      lines.push({
        accountId: input.accountId,
        reservationId: resv.id,
        businessDate,
        lineType: 'charge',
        category: 'accommodation',
        description: `Accommodation (${resv.reference})`,
        amountIdr: accommodation,
      });
    }
    if (extraGuest > 0) {
      lines.push({
        accountId: input.accountId,
        reservationId: resv.id,
        businessDate,
        lineType: 'charge',
        category: 'extra_guest',
        description: 'Extra guests',
        amountIdr: extraGuest,
      });
    }
    if (cleaning > 0) {
      lines.push({
        accountId: input.accountId,
        reservationId: resv.id,
        businessDate,
        lineType: 'charge',
        category: 'cleaning',
        description: 'Cleaning fee',
        amountIdr: cleaning,
      });
    }
    if (resv.discountIdr > 0) {
      lines.push({
        accountId: input.accountId,
        reservationId: resv.id,
        businessDate,
        lineType: 'discount',
        category: 'voucher',
        description: 'Voucher discount',
        amountIdr: -resv.discountIdr,
      });
    }
    for (const extra of extras) {
      if (extra.totalIdr > 0) {
        lines.push({
          accountId: input.accountId,
          reservationId: resv.id,
          businessDate,
          lineType: 'charge',
          category: 'extra',
          description: `${extra.nameSnapshot} x ${extra.quantity}`,
          amountIdr: extra.totalIdr,
        });
      }
    }
    if (resv.serviceChargeIdr > 0) {
      lines.push({
        accountId: input.accountId,
        reservationId: resv.id,
        businessDate,
        lineType: 'service_charge',
        category: 'service_charge',
        description: 'Service charge',
        amountIdr: resv.serviceChargeIdr,
      });
    }
    if (resv.taxIdr > 0) {
      lines.push({
        accountId: input.accountId,
        reservationId: resv.id,
        businessDate,
        lineType: 'tax',
        category: 'tax',
        description: 'Tax',
        amountIdr: resv.taxIdr,
      });
    }
    if (lines.length > 0) await tx.insert(folioLines).values(lines);
  }

  await tx.insert(folioLines).values({
    accountId: input.accountId,
    reservationId: resv.id,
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

  const baseInfo = {
    propertyId: resv.propertyId,
    reservationId: resv.id,
    reference: resv.reference,
    receiptNumber,
    paidAmountIdr: input.paidAmountIdr,
    totalIdr: resv.totalIdr,
    guestName: guest?.fullName ?? 'Guest',
    guestEmail: guest?.email ?? null,
    guestLocale: guest?.preferredLocale ?? 'en',
  };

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

    return { kind: 'confirmed', ...baseInfo };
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

      return { kind: 'confirmed', ...baseInfo };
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

  // Case C: payment arrived on a cancelled booking -> alert staff for refund review.
  if (resv.status === 'cancelled') {
    await tx.insert(staffAlerts).values({
      accountId: input.accountId,
      propertyId: resv.propertyId,
      reservationId: resv.id,
      alertType: 'payment_on_cancelled_booking',
      severity: 'critical',
      title: `Payment received on cancelled booking ${resv.reference}`,
      details: { receipt_number: receiptNumber, amount_idr: input.paidAmountIdr },
      createdAt: input.now,
    });
    return { kind: 'payment_on_cancelled', ...baseInfo };
  }

  // Case D: balance payment on an already confirmed / checked-in booking.
  await tx
    .update(reservations)
    .set({ paymentStatus: nextPaymentStatus, updatedAt: input.now })
    .where(eq(reservations.id, resv.id));
  return { kind: 'payment_recorded', ...baseInfo };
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
    recipient: string;
    templateKey: string;
    status: 'sent' | 'failed';
    errorMessage?: string;
  },
): Promise<void> {
  await tx.insert(messageLogs).values({
    accountId: entry.accountId,
    channel: 'email',
    recipient: entry.recipient,
    templateKey: entry.templateKey,
    status: entry.status,
    errorMessage: entry.errorMessage,
  });
}

export async function listActiveStaffEmailsInTx(tx: Transaction, roles: readonly string[]): Promise<string[]> {
  const rows = await tx.select({ email: users.email, role: users.role }).from(users).where(eq(users.isActive, true));
  return rows.filter((r) => r.email && roles.includes(r.role)).map((r) => r.email as string);
}
