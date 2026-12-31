// Atomic DB operations for Build 11: guest booking requests, staff cancellation, refund approval/processing and link rotation (4.1.5, 4.5, 4.6).
import {
  calculateCancellationRefund,
  computeBillTotals,
  formatMessageDate,
  formatMessageRupiah,
  type RefundStep,
  scrubCardNumbers,
  todayIn,
} from '@rezervate/domain';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Keys } from './encryption.ts';
import { createBookingLinkToken, deriveLinkSigningKey } from './link-secret.ts';
import { queueGuestMessageInTx } from './messages.ts';
import { releaseItemNights } from './nights.ts';
import {
  accounts,
  activityLogs,
  bookingRequests,
  folioLines,
  guests,
  paymentSchedules,
  payments,
  promoCodes,
  properties,
  refunds,
  reservationItems,
  reservations,
  staffAlerts,
} from './schema.ts';
import type { Transaction } from './tenant.ts';

function readPolicySnapshot(snapshot: Record<string, unknown>): {
  windows: RefundStep[];
  refundBasis: 'percent_of_paid' | 'percent_of_total';
} {
  const rawWindows = Array.isArray(snapshot.windows) ? snapshot.windows : [];
  const windows: RefundStep[] = rawWindows
    .filter((w): w is { days_before: number; refund_percent: number } =>
      Boolean(w && typeof w === 'object' && typeof (w as { days_before?: unknown }).days_before === 'number'),
    )
    .map((w) => ({ days_before: w.days_before, refund_percent: w.refund_percent }));
  const refundBasis =
    snapshot.refund_basis === 'percent_of_total' ? ('percent_of_total' as const) : ('percent_of_paid' as const);
  return { windows, refundBasis };
}

/** Computes net paid amount = sum(payments) - sum(refunds) and live total from immutable folio_lines (4.2.3). */
export async function computeBookingMoneyInTx(
  tx: Transaction,
  resv: typeof reservations.$inferSelect,
): Promise<{ totalIdr: number; paidIdr: number; balanceIdr: number }> {
  const lines = await tx
    .select({ folioWindow: folioLines.folioWindow, lineType: folioLines.lineType, amountIdr: folioLines.amountIdr })
    .from(folioLines)
    .where(eq(folioLines.reservationId, resv.id));

  if (lines.length > 0) {
    const totals = computeBillTotals(lines);
    const hasCharges = lines.some((l) => l.lineType !== 'payment' && l.lineType !== 'refund');
    const totalIdr = hasCharges ? totals.all.chargesIdr : resv.totalIdr;
    const paidIdr = Math.max(0, totals.all.paymentsIdr);
    return { totalIdr, paidIdr, balanceIdr: Math.max(0, totalIdr - paidIdr) };
  }

  const paidRows = await tx
    .select({ amountIdr: payments.amountIdr })
    .from(payments)
    .where(and(eq(payments.reservationId, resv.id), eq(payments.status, 'paid')));
  const processedRefunds = await tx
    .select({ approved: refunds.approvedAmountIdr, calc: refunds.calculatedRefundableIdr })
    .from(refunds)
    .where(and(eq(refunds.reservationId, resv.id), eq(refunds.status, 'processed')));

  const grossPaid = paidRows.reduce((sum, r) => sum + r.amountIdr, 0);
  const totalRefunded = processedRefunds.reduce((sum, r) => sum + (r.approved ?? r.calc), 0);
  const paidIdr = Math.max(0, grossPaid - totalRefunded);
  return { totalIdr: resv.totalIdr, paidIdr, balanceIdr: Math.max(0, resv.totalIdr - paidIdr) };
}

/**
 * 4.5.1 to 4.5.6 (A09, T-79, T-80, T-99): Computes the cancellation refund preview for today in hotel time.
 */
export async function computeCancelPreviewInTx(tx: Transaction, resv: typeof reservations.$inferSelect, now: Date) {
  const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
  const timeZone = business?.timezone ?? 'Asia/Makassar';
  const today = todayIn(timeZone, now);

  const [firstItem] = await tx
    .select({ checkIn: reservationItems.checkIn })
    .from(reservationItems)
    .where(eq(reservationItems.reservationId, resv.id))
    .orderBy(asc(reservationItems.id))
    .limit(1);

  const checkIn = firstItem?.checkIn ?? today;
  const allowed = (resv.status === 'hold' || resv.status === 'confirmed') && checkIn > today;
  const { totalIdr, paidIdr } = await computeBookingMoneyInTx(tx, resv);
  const { windows, refundBasis } = readPolicySnapshot(resv.policySnapshot ?? {});
  const calc = calculateCancellationRefund({
    checkIn,
    today,
    paidIdr,
    totalIdr,
    windows,
    refundBasis,
  });

  return {
    allowed,
    refund_idr: calc.refundIdr,
    percent: calc.percent,
    paid_idr: paidIdr,
    days_left: calc.daysLeft,
    requested_date: today,
  };
}

/**
 * 4.5.7 to 4.5.14, 4.6.1 (A10, T-82, T-100): Upserts the single open cancel/change request on a confirmed booking.
 * Never changes booking status, dates, rooms or price. Creates a staff alert and returns M07 notification data.
 */
export async function upsertGuestBookingRequestInTx(
  tx: Transaction,
  input: {
    accountId: number;
    reservationId: number;
    type: 'cancel' | 'change';
    message: string;
    now: Date;
  },
) {
  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId)).for('update');
  if (!resv) return { kind: 'not_found' as const };
  if (resv.status !== 'confirmed') return { kind: 'state_not_allowed' as const };

  const preview = await computeCancelPreviewInTx(tx, resv, input.now);
  // 4.5.6 & 4.5.13 (T-81, T-100): Cancel only allowed when arrival date is strictly after today in hotel time.
  if (input.type === 'cancel' && !preview.allowed) {
    return { kind: 'state_not_allowed' as const };
  }

  const cleanMessage = scrubCardNumbers(input.message.trim()).slice(0, 1000);
  const [existingOpen] = await tx
    .select()
    .from(bookingRequests)
    .where(and(eq(bookingRequests.reservationId, resv.id), eq(bookingRequests.status, 'open')))
    .limit(1);

  let requestId: number;
  if (existingOpen) {
    // 4.5.10 (T-82): A second request replaces the type and message of the single open request.
    await tx
      .update(bookingRequests)
      .set({
        type: input.type,
        message: cleanMessage,
        requestedDate: preview.requested_date,
        createdAt: input.now,
      })
      .where(eq(bookingRequests.id, existingOpen.id));
    requestId = existingOpen.id;
  } else {
    const [inserted] = await tx
      .insert(bookingRequests)
      .values({
        accountId: input.accountId,
        reservationId: resv.id,
        type: input.type,
        message: cleanMessage,
        status: 'open',
        requestedDate: preview.requested_date,
        createdAt: input.now,
      })
      .returning({ id: bookingRequests.id });
    requestId = inserted?.id as number;
  }

  const [guest] = await tx
    .select({ fullName: guests.fullName, email: guests.email })
    .from(guests)
    .where(eq(guests.id, resv.guestId));
  const [firstItem] = await tx
    .select({ checkIn: reservationItems.checkIn, checkOut: reservationItems.checkOut })
    .from(reservationItems)
    .where(eq(reservationItems.reservationId, resv.id))
    .orderBy(asc(reservationItems.id))
    .limit(1);

  // 4.5.11 (T-82): Create staff alert for every new/updated guest request.
  await tx.insert(staffAlerts).values({
    accountId: input.accountId,
    propertyId: resv.propertyId,
    reservationId: resv.id,
    alertType: 'guest_booking_request',
    severity: 'high',
    title: `Guest ${input.type} request on ${resv.reference}`,
    details: {
      request_id: requestId,
      type: input.type,
      requested_date: preview.requested_date,
      refund_today_idr: input.type === 'cancel' ? preview.refund_idr : null,
    },
    createdAt: input.now,
  });

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorType: 'guest',
    action: `guest.request_${input.type}`,
    subjectType: 'reservation',
    subjectId: resv.id,
    metadata: { request_id: requestId, requested_date: preview.requested_date },
  });

  return {
    kind: 'ok' as const,
    requestId,
    reservationId: resv.id,
    propertyId: resv.propertyId,
    reference: resv.reference,
    type: input.type,
    message: cleanMessage,
    requestedDate: preview.requested_date,
    refundTodayIdr: preview.refund_idr,
    guestName: guest?.fullName ?? 'Guest',
    stayLabel: firstItem ? `${firstItem.checkIn} to ${firstItem.checkOut}` : '',
  };
}

/**
 * 4.5.15, 4.5.16 (T-83): Staff cancels a confirmed booking, frees nights, closes links, returns voucher,
 * creates pending refund if due, and queues M04 atomically.
 */
export async function cancelBookingByStaffInTx(
  tx: Transaction,
  input: {
    accountId: number;
    reservationId: number;
    actorUserId: number;
    reason: string;
    now: Date;
  },
) {
  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId)).for('update');
  if (!resv) return { kind: 'not_found' as const };
  if (resv.status === 'cancelled' || resv.status === 'checked_out' || resv.status === 'expired') {
    return { kind: 'state_not_allowed' as const, propertyId: resv.propertyId };
  }

  const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
  const timeZone = business?.timezone ?? 'Asia/Makassar';
  const today = todayIn(timeZone, input.now);

  // 4.5.12: Use the cancel request's hotel-time date if an open cancel request exists.
  const [openCancelReq] = await tx
    .select()
    .from(bookingRequests)
    .where(and(eq(bookingRequests.reservationId, resv.id), eq(bookingRequests.status, 'open')))
    .limit(1);
  const effectiveDate = openCancelReq?.type === 'cancel' ? openCancelReq.requestedDate : today;

  const items = await tx
    .select()
    .from(reservationItems)
    .where(and(eq(reservationItems.reservationId, resv.id), eq(reservationItems.status, 'active')))
    .orderBy(asc(reservationItems.id));
  const itemIds = items.map((i) => i.id);
  const checkIn = items[0]?.checkIn ?? today;
  const checkOut = items[items.length - 1]?.checkOut ?? today;

  // 4.5.15: Free nights, release items, close payment links & schedules, return voucher use.
  await releaseItemNights(tx, itemIds);
  if (itemIds.length > 0) {
    await tx.update(reservationItems).set({ status: 'released' }).where(inArray(reservationItems.id, itemIds));
  }
  await tx
    .update(payments)
    .set({ status: 'expired' })
    .where(and(eq(payments.reservationId, resv.id), eq(payments.status, 'pending')));
  await tx
    .update(paymentSchedules)
    .set({ status: 'cancelled' })
    .where(and(eq(paymentSchedules.reservationId, resv.id), eq(paymentSchedules.status, 'pending')));

  if (resv.promoCodeId !== null) {
    await tx
      .update(promoCodes)
      .set({ usesCount: sql`GREATEST(0, ${promoCodes.usesCount} - 1)` })
      .where(eq(promoCodes.id, resv.promoCodeId));
  }

  const { totalIdr, paidIdr } = await computeBookingMoneyInTx(tx, resv);
  const { windows, refundBasis } = readPolicySnapshot(resv.policySnapshot ?? {});
  const calc = calculateCancellationRefund({
    checkIn,
    today: effectiveDate,
    paidIdr,
    totalIdr,
    windows,
    refundBasis,
  });

  await tx
    .update(reservations)
    .set({
      status: 'cancelled',
      cancelledAt: input.now,
      cancelReason: scrubCardNumbers(input.reason.trim()).slice(0, 500),
      updatedAt: input.now,
    })
    .where(eq(reservations.id, resv.id));

  if (openCancelReq) {
    await tx
      .update(bookingRequests)
      .set({
        status: 'done',
        reply: scrubCardNumbers(input.reason.trim()).slice(0, 1000),
        closedBy: input.actorUserId,
        closedAt: input.now,
      })
      .where(eq(bookingRequests.id, openCancelReq.id));
  }

  let refundId: number | null = null;
  if (calc.refundIdr > 0) {
    const [refRow] = await tx
      .insert(refunds)
      .values({
        accountId: input.accountId,
        reservationId: resv.id,
        policyTierApplied: `${calc.percent}% (${calc.daysLeft}d before arrival)`,
        calculatedRefundableIdr: calc.refundIdr,
        method: 'bank_transfer',
        status: 'pending',
        reason: scrubCardNumbers(input.reason.trim()),
        createdAt: input.now,
      })
      .returning({ id: refunds.id });
    refundId = refRow?.id ?? null;
  }

  const [guest] = await tx.select().from(guests).where(eq(guests.id, resv.guestId));
  const [hotel] = await tx.select({ name: properties.name }).from(properties).where(eq(properties.id, resv.propertyId));
  const locale: 'en' | 'id' = guest?.preferredLocale === 'id' ? 'id' : 'en';

  // 4.5.16 (T-83): Queue M04 with the refund amount atomically.
  await queueGuestMessageInTx(tx, {
    accountId: input.accountId,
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
      arrival_date: formatMessageDate(checkIn, locale, timeZone),
      departure_date: formatMessageDate(checkOut, locale, timeZone),
      refund_amount: formatMessageRupiah(calc.refundIdr, locale),
    },
    sendKey: `M04:${resv.id}:email`,
    respectQuietHours: false,
    now: input.now,
  });

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: 'booking.cancelled',
    subjectType: 'reservation',
    subjectId: resv.id,
    metadata: { refund_idr: calc.refundIdr, refund_id: refundId, effective_date: effectiveDate },
  });

  return {
    kind: 'ok' as const,
    propertyId: resv.propertyId,
    reservationId: resv.id,
    refundId,
    refundIdr: calc.refundIdr,
    reference: resv.reference,
  };
}

/**
 * 4.5.18 (T-83): Approves and records a refund transfer as paid, appends a refund folio_line and queues M05 atomically.
 */
export async function processRefundInTx(
  tx: Transaction,
  input: {
    accountId: number;
    refundId: number;
    actorUserId: number;
    approvedAmountIdr: number;
    referenceNote: string;
    now: Date;
  },
) {
  const [ref] = await tx.select().from(refunds).where(eq(refunds.id, input.refundId)).for('update');
  if (!ref) return { kind: 'not_found' as const };
  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, ref.reservationId)).for('update');
  if (!resv) return { kind: 'not_found' as const };

  if (ref.status === 'processed' || ref.status === 'rejected') {
    return { kind: 'state_not_allowed' as const, propertyId: resv.propertyId };
  }

  // 4.5.5: a refund is never more than the money the guest paid and did not get back yet.
  // The booking row is locked above, so 2 approvals at the same time cannot both use the same money.
  const money = await tx
    .select({ lineType: folioLines.lineType, amountIdr: folioLines.amountIdr })
    .from(folioLines)
    .where(and(eq(folioLines.reservationId, resv.id), inArray(folioLines.lineType, ['payment', 'refund'])));
  // A payment line is negative and a refund line is positive.
  const notRefundedIdr = -money.reduce((sum, line) => sum + line.amountIdr, 0);
  if (input.approvedAmountIdr > notRefundedIdr) {
    return { kind: 'over_paid' as const, propertyId: resv.propertyId };
  }

  const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
  const timeZone = business?.timezone ?? 'Asia/Makassar';
  const businessDate = todayIn(timeZone, input.now);
  const cleanRef = scrubCardNumbers(input.referenceNote.trim()).slice(0, 190);

  await tx
    .update(refunds)
    .set({
      approvedAmountIdr: input.approvedAmountIdr,
      status: 'processed',
      referenceNote: cleanRef,
      approvedBy: input.actorUserId,
      processedAt: input.now,
    })
    .where(eq(refunds.id, ref.id));

  if (input.approvedAmountIdr > 0) {
    await tx.insert(folioLines).values({
      accountId: input.accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      lineType: 'refund',
      category: 'refund',
      description: `Refund (${cleanRef})`.slice(0, 255),
      amountIdr: input.approvedAmountIdr,
      method: ref.method,
      createdBy: input.actorUserId,
      createdAt: input.now,
    });
  }

  const [guest] = await tx.select().from(guests).where(eq(guests.id, resv.guestId));
  const [hotel] = await tx.select({ name: properties.name }).from(properties).where(eq(properties.id, resv.propertyId));
  const locale: 'en' | 'id' = guest?.preferredLocale === 'id' ? 'id' : 'en';

  // 4.5.18 (T-83): Queue M05 with amount, date and bank reference.
  await queueGuestMessageInTx(tx, {
    accountId: input.accountId,
    propertyId: resv.propertyId,
    reservationId: resv.id,
    guestId: resv.guestId,
    templateCode: 'M05',
    channel: 'email',
    recipientEmail: guest?.email ?? null,
    locale,
    fields: {
      hotel_name: hotel?.name ?? 'Hotel',
      guest_name: guest?.fullName ?? 'Guest',
      booking_number: resv.reference,
      refund_amount: formatMessageRupiah(input.approvedAmountIdr, locale),
      refund_date: formatMessageDate(businessDate, locale, timeZone),
      bank_reference: cleanRef,
    },
    sendKey: `M05:${ref.id}:email`,
    respectQuietHours: false,
    now: input.now,
  });

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: 'refund.processed',
    subjectType: 'refund',
    subjectId: ref.id,
    metadata: { reservation_id: resv.id, amount_idr: input.approvedAmountIdr },
  });

  return { kind: 'ok' as const, propertyId: resv.propertyId, reservationId: resv.id, refundId: ref.id };
}

/**
 * 4.6.2, 4.6.3 (T-84): Staff closes (done or declined) a guest request with an answer and queues M06 atomically.
 * Dates and prices on the booking remain unchanged.
 */
export async function closeBookingRequestInTx(
  tx: Transaction,
  input: {
    accountId: number;
    reservationId: number;
    requestId: number;
    actorUserId: number;
    status: 'done' | 'declined';
    reply: string;
    encKeys: Keys;
    linkSigningKey?: string | undefined;
    webUrl: string;
    baseDomain: string;
    now: Date;
  },
) {
  const [reqRow] = await tx
    .select()
    .from(bookingRequests)
    .where(and(eq(bookingRequests.id, input.requestId), eq(bookingRequests.reservationId, input.reservationId)))
    .for('update');
  if (!reqRow) return { kind: 'not_found' as const };

  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId)).limit(1);
  if (!resv) return { kind: 'not_found' as const };
  if (reqRow.status !== 'open') return { kind: 'state_not_allowed' as const, propertyId: resv.propertyId };

  const cleanReply = scrubCardNumbers(input.reply.trim()).slice(0, 1000);
  await tx
    .update(bookingRequests)
    .set({
      status: input.status,
      reply: cleanReply,
      closedBy: input.actorUserId,
      closedAt: input.now,
    })
    .where(eq(bookingRequests.id, reqRow.id));

  const [business] = await tx.select({ slug: accounts.slug, customDomain: accounts.customDomain }).from(accounts);
  const [guest] = await tx.select().from(guests).where(eq(guests.id, resv.guestId));
  const [hotel] = await tx.select({ name: properties.name }).from(properties).where(eq(properties.id, resv.propertyId));
  const locale: 'en' | 'id' = guest?.preferredLocale === 'id' ? 'id' : 'en';

  const signingKey = deriveLinkSigningKey(input.encKeys, input.linkSigningKey);
  const { token } = createBookingLinkToken(signingKey, input.accountId, resv.reference, resv.linkVersion);
  const base = new URL('/', input.webUrl);
  base.hostname = business?.customDomain ?? `${business?.slug ?? 'hotel'}.${input.baseDomain}`;
  const bookingLink = `${base.origin}/booking/result?token=${encodeURIComponent(token)}`;

  // 4.6.3 (T-84): Queue M06 with staff's answer and booking link.
  await queueGuestMessageInTx(tx, {
    accountId: input.accountId,
    propertyId: resv.propertyId,
    reservationId: resv.id,
    guestId: resv.guestId,
    templateCode: 'M06',
    channel: 'email',
    recipientEmail: guest?.email ?? null,
    locale,
    fields: {
      hotel_name: hotel?.name ?? 'Hotel',
      guest_name: guest?.fullName ?? 'Guest',
      booking_number: resv.reference,
      staff_answer: cleanReply,
      booking_link: bookingLink,
    },
    sendKey: `M06:${reqRow.id}:email`,
    respectQuietHours: false,
    now: input.now,
  });

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: `booking_request.${input.status}`,
    subjectType: 'booking_request',
    subjectId: reqRow.id,
    metadata: { reservation_id: resv.id, type: reqRow.type },
  });

  return { kind: 'ok' as const, propertyId: resv.propertyId, reservationId: resv.id, status: input.status };
}

/**
 * 4.1.5 (T-70): Increases link_version so every earlier booking link stops working immediately.
 */
export async function rotateBookingLinkVersionInTx(
  tx: Transaction,
  input: {
    accountId: number;
    reservationId: number;
    actorUserId: number;
    encKeys: Keys;
    linkSigningKey?: string | undefined;
    now: Date;
  },
) {
  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId)).for('update');
  if (!resv) return { kind: 'not_found' as const };

  const nextVersion = resv.linkVersion + 1;
  const signingKey = deriveLinkSigningKey(input.encKeys, input.linkSigningKey);
  const { token, hash } = createBookingLinkToken(signingKey, input.accountId, resv.reference, nextVersion);

  await tx
    .update(reservations)
    .set({ linkVersion: nextVersion, stayPortalTokenHash: hash, updatedAt: input.now })
    .where(eq(reservations.id, resv.id));

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: 'booking.link_rotated',
    subjectType: 'reservation',
    subjectId: resv.id,
    metadata: { link_version: nextVersion },
  });

  return { kind: 'ok' as const, propertyId: resv.propertyId, linkVersion: nextVersion, token };
}

/** Lists requests of a booking with requested_date first (4.5.12, T-100). */
export async function listBookingRequestsInTx(tx: Transaction, reservationId: number) {
  const [resv] = await tx
    .select({ id: reservations.id, propertyId: reservations.propertyId })
    .from(reservations)
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!resv) return null;

  const rows = await tx
    .select()
    .from(bookingRequests)
    .where(eq(bookingRequests.reservationId, resv.id))
    .orderBy(desc(bookingRequests.createdAt), desc(bookingRequests.id));

  return {
    propertyId: resv.propertyId,
    items: rows.map((row) => ({
      id: row.id,
      requested_date: row.requestedDate,
      type: row.type,
      message: row.message,
      status: row.status,
      reply: row.reply,
      closed_at: row.closedAt ? row.closedAt.toISOString() : null,
      created_at: row.createdAt.toISOString(),
    })),
  };
}
