// Atomic database operations for guest bills (folio lines), extra charges, reversals and part moves (11.1, C12 to C15).
import {
  type BillChargeCategory,
  type BillPart,
  computeBillTotals,
  percentValue,
  previewExtraCharge,
  scrubCardNumbers,
  type TaxRules,
  todayIn,
} from '@rezervate/domain';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import {
  accounts,
  activityLogs,
  folioLines,
  guests,
  paymentSchedules,
  payments,
  properties,
  reservationAddons,
  reservationItems,
  reservations,
} from './schema.ts';
import type { Transaction } from './tenant.ts';

/**
 * Ensures initial stay folio lines exist once for a booking (11.1.1, T-229).
 * Room charges, voucher discount, service charge and tax go to part A; booking extras go to part B.
 */
export async function ensureStayFolioLinesInTx(
  tx: Transaction,
  accountId: number,
  resv: typeof reservations.$inferSelect,
  businessDate: string,
): Promise<void> {
  // 2 requests at the same time must not both write the stay lines, because a bill line cannot be deleted.
  const [locked] = await tx
    .select({ status: reservations.status })
    .from(reservations)
    .where(eq(reservations.id, resv.id))
    .for('update');
  // Cancelled while this request waited: write nothing.
  if (locked?.status === 'cancelled' && resv.status !== 'cancelled') return;
  const existing = await tx
    .select({ id: folioLines.id })
    .from(folioLines)
    .where(
      and(eq(folioLines.reservationId, resv.id), ne(folioLines.lineType, 'payment'), ne(folioLines.lineType, 'refund')),
    )
    .limit(1);
  if (existing.length > 0) return;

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
      accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      lineType: 'charge',
      category: 'accommodation',
      description: `Accommodation (${resv.reference})`,
      amountIdr: accommodation,
    });
  }
  if (extraGuest > 0) {
    lines.push({
      accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      lineType: 'charge',
      category: 'extra_guest',
      description: 'Extra guests',
      amountIdr: extraGuest,
    });
  }
  if (cleaning > 0) {
    lines.push({
      accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      lineType: 'charge',
      category: 'cleaning',
      description: 'Cleaning fee',
      amountIdr: cleaning,
    });
  }
  if (resv.discountIdr > 0) {
    lines.push({
      accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      lineType: 'discount',
      category: 'voucher',
      description: 'Voucher discount',
      amountIdr: -resv.discountIdr,
    });
  }
  // T-229: extras sit in part B while room charges and online payments sit in part A.
  for (const extra of extras) {
    if (extra.totalIdr > 0) {
      lines.push({
        accountId,
        reservationId: resv.id,
        folioWindow: 'B',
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
      accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      lineType: 'service_charge',
      category: 'service_charge',
      description: 'Service charge',
      amountIdr: resv.serviceChargeIdr,
    });
  }
  if (resv.taxIdr > 0) {
    lines.push({
      accountId,
      reservationId: resv.id,
      folioWindow: 'A',
      businessDate,
      lineType: 'tax',
      category: 'tax',
      description: 'Tax',
      amountIdr: resv.taxIdr,
    });
  }
  if (lines.length > 0) await tx.insert(folioLines).values(lines);
}

async function readHotelTaxInTx(tx: Transaction): Promise<{ timezone: string; tax: TaxRules }> {
  const [business] = await tx
    .select({
      timezone: accounts.timezone,
      taxPercent: accounts.taxPercent,
      serviceChargePercent: accounts.serviceChargePercent,
      taxMode: accounts.taxMode,
      taxCompoundsOnService: accounts.taxCompoundsOnService,
    })
    .from(accounts);
  return {
    timezone: business?.timezone ?? 'Asia/Makassar',
    tax: {
      serviceCharge: percentValue(business?.serviceChargePercent ?? '0') ?? 0,
      tax: percentValue(business?.taxPercent ?? '0') ?? 0,
      mode: (business?.taxMode ?? 'added') as TaxRules['mode'],
      taxOnService: business?.taxCompoundsOnService ?? true,
    },
  };
}

/**
 * Adjusts the next open payment part and supersedes open links covering it when bill charges change (4.3.11, T-95).
 */
async function syncOpenScheduleAndSupersedeLinksInTx(
  tx: Transaction,
  reservationId: number,
  deltaIdr: number,
): Promise<void> {
  if (deltaIdr === 0) return;

  await tx
    .update(reservations)
    .set({ totalIdr: sql`GREATEST(0, ${reservations.totalIdr} + ${deltaIdr})` })
    .where(eq(reservations.id, reservationId));

  const openSchedules = await tx
    .select()
    .from(paymentSchedules)
    .where(and(eq(paymentSchedules.reservationId, reservationId), eq(paymentSchedules.status, 'pending')))
    .orderBy(asc(paymentSchedules.sequence));
  const target = openSchedules[0];
  if (!target) return;

  const nextAmount = Math.max(0, target.amountIdr + deltaIdr);
  await tx.update(paymentSchedules).set({ amountIdr: nextAmount }).where(eq(paymentSchedules.id, target.id));

  // Mark every open pending link covering this part (including pay-all links) as superseded (4.3.11).
  const pendingLinks = await tx
    .select({
      id: payments.id,
      paymentScheduleId: payments.paymentScheduleId,
      coveredScheduleIds: payments.coveredScheduleIds,
    })
    .from(payments)
    .where(and(eq(payments.reservationId, reservationId), eq(payments.status, 'pending')));

  const affectedIds = pendingLinks
    .filter(
      (link) =>
        link.paymentScheduleId === target.id ||
        link.paymentScheduleId === null ||
        link.coveredScheduleIds.includes(target.id),
    )
    .map((link) => link.id);

  if (affectedIds.length > 0) {
    await tx.update(payments).set({ status: 'superseded' }).where(inArray(payments.id, affectedIds));
  }
}

/** Loads the complete bill of one booking (C12, 11.1.1 to 11.1.8, T-229). */
export async function getBookingBillInTx(
  tx: Transaction,
  accountId: number,
  reservationId: number,
  partFilter: BillPart | undefined,
  now: Date,
) {
  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  if (!resv) return null;

  const { timezone, tax } = await readHotelTaxInTx(tx);
  if (resv.status === 'confirmed' || resv.status === 'checked_in' || resv.status === 'checked_out') {
    await ensureStayFolioLinesInTx(tx, accountId, resv, todayIn(timezone, now));
  }

  const [hotel] = await tx
    .select({ id: properties.id, name: properties.name })
    .from(properties)
    .where(eq(properties.id, resv.propertyId));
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

  const allLines = await tx
    .select()
    .from(folioLines)
    .where(eq(folioLines.reservationId, resv.id))
    .orderBy(asc(folioLines.id));

  const reversedIds = new Set<number>();
  for (const line of allLines) {
    if (line.reversesFolioLineId !== null) reversedIds.add(line.reversesFolioLineId);
  }

  const totals = computeBillTotals(
    allLines.map((line) => ({
      folioWindow: line.folioWindow,
      lineType: line.lineType,
      amountIdr: line.amountIdr,
    })),
  );

  const visibleLines = partFilter ? allLines.filter((line) => line.folioWindow === partFilter) : allLines;

  const linkRows = await tx
    .select({
      id: payments.id,
      invoiceNumber: payments.invoiceNumber,
      amountIdr: payments.amountIdr,
      status: payments.status,
      expiresAt: payments.expiresAt,
      checkoutUrl: payments.checkoutUrl,
    })
    .from(payments)
    .where(eq(payments.reservationId, resv.id))
    .orderBy(desc(payments.id));

  return {
    propertyId: resv.propertyId,
    booking: {
      id: resv.id,
      reference: resv.reference,
      status: resv.status,
      hotel_name: hotel?.name ?? '',
      guest_name: guest?.fullName ?? '',
      check_in: firstItem?.checkIn ?? null,
      check_out: firstItem?.checkOut ?? null,
      tax_rules: {
        service_charge_hundredths: tax.serviceCharge,
        tax_hundredths: tax.tax,
        mode: tax.mode,
        tax_on_service: tax.taxOnService,
      },
    },
    lines: visibleLines.map((line) => ({
      id: line.id,
      business_date: line.businessDate,
      line_type: line.lineType,
      category: line.category,
      description: line.description,
      part: line.folioWindow,
      amount_idr: line.amountIdr,
      receipt_number: line.receiptNumber,
      reverses_line_id: line.reversesFolioLineId,
      is_reversed: reversedIds.has(line.id),
      reason: line.reason,
      created_at: line.createdAt.toISOString(),
    })),
    totals: {
      all: {
        charges_idr: totals.all.chargesIdr,
        payments_idr: totals.all.paymentsIdr,
        balance_idr: totals.all.balanceIdr,
      },
      A: {
        charges_idr: totals.A.chargesIdr,
        payments_idr: totals.A.paymentsIdr,
        balance_idr: totals.A.balanceIdr,
      },
      B: {
        charges_idr: totals.B.chargesIdr,
        payments_idr: totals.B.paymentsIdr,
        balance_idr: totals.B.balanceIdr,
      },
      C: {
        charges_idr: totals.C.chargesIdr,
        payments_idr: totals.C.paymentsIdr,
        balance_idr: totals.C.balanceIdr,
      },
    },
    links: linkRows.map((link) => ({
      id: link.id,
      invoice_number: link.invoiceNumber,
      amount_idr: link.amountIdr,
      status: link.status,
      expires_at: link.expiresAt ? link.expiresAt.toISOString() : null,
      checkout_url: link.checkoutUrl,
    })),
  };
}

export interface AddBillChargeInput {
  accountId: number;
  reservationId: number;
  actorUserId: number;
  category: BillChargeCategory;
  amountIdr: number;
  quantity: number;
  note: string;
  part: BillPart;
  noTax: boolean;
  reason?: string | undefined;
  now: Date;
}

/**
 * Adds an extra charge (plus computed service charge and tax) to a booking bill (C13, 11.1.1, 11.1.2, 4.3.11, T-95, T-238).
 */
export async function addBillChargeInTx(
  tx: Transaction,
  input: AddBillChargeInput,
): Promise<
  | { kind: 'not_found' }
  | { kind: 'state_not_allowed'; propertyId: number }
  | { kind: 'ok'; propertyId: number; lineIds: number[]; balanceIdr: number; totalAddedIdr: number }
> {
  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId)).for('update');
  if (!resv) return { kind: 'not_found' };

  if (resv.status === 'cancelled' || resv.status === 'expired') {
    return { kind: 'state_not_allowed', propertyId: resv.propertyId };
  }
  if (resv.status === 'checked_out' && (!input.reason || input.reason.trim().length < 3)) {
    return { kind: 'state_not_allowed', propertyId: resv.propertyId };
  }

  const { timezone, tax } = await readHotelTaxInTx(tx);
  const businessDate = todayIn(timezone, input.now);
  await ensureStayFolioLinesInTx(tx, input.accountId, resv, businessDate);

  const calc = previewExtraCharge({
    amountIdr: input.amountIdr,
    quantity: input.quantity,
    hotelTax: tax,
    noTax: input.noTax,
  });

  const cleanNote = scrubCardNumbers(input.note.trim());
  const cleanReason = input.reason?.trim() ? scrubCardNumbers(input.reason.trim()) : null;
  const description = input.quantity > 1 ? `${cleanNote} x ${input.quantity}` : cleanNote;

  const toInsert: (typeof folioLines.$inferInsert)[] = [
    {
      accountId: input.accountId,
      reservationId: resv.id,
      folioWindow: input.part,
      businessDate,
      lineType: 'charge',
      category: input.category,
      description: description.slice(0, 255),
      amountIdr: calc.price,
      reason: cleanReason,
      createdBy: input.actorUserId,
      createdAt: input.now,
    },
  ];

  if (calc.serviceCharge > 0) {
    toInsert.push({
      accountId: input.accountId,
      reservationId: resv.id,
      folioWindow: input.part,
      businessDate,
      lineType: 'service_charge',
      category: 'service_charge',
      description: `Service charge (${cleanNote})`.slice(0, 255),
      amountIdr: calc.serviceCharge,
      createdBy: input.actorUserId,
      createdAt: input.now,
    });
  }
  if (calc.tax > 0) {
    toInsert.push({
      accountId: input.accountId,
      reservationId: resv.id,
      folioWindow: input.part,
      businessDate,
      lineType: 'tax',
      category: 'tax',
      description: `Tax (${cleanNote})`.slice(0, 255),
      amountIdr: calc.tax,
      createdBy: input.actorUserId,
      createdAt: input.now,
    });
  }

  const inserted = await tx.insert(folioLines).values(toInsert).returning({ id: folioLines.id });
  const lineIds = inserted.map((row) => row.id);

  // 4.3.11 (T-95): update the open balance part amount and supersede any open payment link for it.
  await syncOpenScheduleAndSupersedeLinksInTx(tx, resv.id, calc.total);

  const allLines = await tx
    .select({ folioWindow: folioLines.folioWindow, lineType: folioLines.lineType, amountIdr: folioLines.amountIdr })
    .from(folioLines)
    .where(eq(folioLines.reservationId, resv.id));
  const totals = computeBillTotals(allLines);

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: 'bill.charge_added',
    subjectType: 'reservation',
    subjectId: resv.id,
    metadata: {
      line_ids: lineIds,
      category: input.category,
      part: input.part,
      quantity: input.quantity,
      total_idr: calc.total,
      no_tax: input.noTax,
    },
  });

  return {
    kind: 'ok',
    propertyId: resv.propertyId,
    lineIds,
    balanceIdr: totals.all.balanceIdr,
    totalAddedIdr: calc.total,
  };
}

/**
 * Adds a reversing line for an existing bill line (C14, 11.1.5, 11.1.6, T-228). A charge that staff
 * added also gets reversing lines for its service charge and tax.
 * Refuses reversing an already-reversed line or reversing a reversal line.
 */
export async function reverseBillLineInTx(
  tx: Transaction,
  input: {
    accountId: number;
    lineId: number;
    actorUserId: number;
    reason: string;
    now: Date;
  },
): Promise<
  | { kind: 'not_found' }
  | { kind: 'state_not_allowed'; propertyId: number }
  | { kind: 'ok'; propertyId: number; reservationId: number; lineId: number }
> {
  const [target] = await tx.select().from(folioLines).where(eq(folioLines.id, input.lineId)).limit(1);
  if (!target) return { kind: 'not_found' };

  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, target.reservationId)).for('update');
  if (!resv) return { kind: 'not_found' };

  if (target.reversesFolioLineId !== null) {
    return { kind: 'state_not_allowed', propertyId: resv.propertyId };
  }

  const [alreadyReversed] = await tx
    .select({ id: folioLines.id })
    .from(folioLines)
    .where(eq(folioLines.reversesFolioLineId, target.id))
    .limit(1);
  if (alreadyReversed) {
    return { kind: 'state_not_allowed', propertyId: resv.propertyId };
  }

  const { timezone } = await readHotelTaxInTx(tx);
  const businessDate = todayIn(timezone, input.now);
  const cleanReason = scrubCardNumbers(input.reason.trim());

  // A charge that staff added takes its service charge and tax with it, also from another part.
  const reversing = [target, ...(await ownTaxLinesInTx(tx, target, 'any part'))];
  const inserted = await tx
    .insert(folioLines)
    .values(
      reversing.map((line) => ({
        accountId: input.accountId,
        reservationId: line.reservationId,
        folioWindow: line.folioWindow,
        businessDate,
        ledgerType: line.ledgerType,
        lineType: line.lineType === 'payment' || line.lineType === 'refund' ? line.lineType : ('adjustment' as const),
        category: line.category,
        description: `Reversal: ${line.description}`.slice(0, 255),
        amountIdr: -line.amountIdr,
        method: line.method,
        reversesFolioLineId: line.id,
        reason: cleanReason,
        createdBy: input.actorUserId,
        createdAt: input.now,
      })),
    )
    .returning({ id: folioLines.id });
  const lineId = inserted[0]?.id as number;
  const reversedIdr = reversing.reduce((sum, line) => sum + line.amountIdr, 0);

  // If reversing a charge/service/tax/discount/adjustment, adjust open schedule and supersede open links (4.3.11).
  if (target.lineType !== 'payment' && target.lineType !== 'refund') {
    await syncOpenScheduleAndSupersedeLinksInTx(tx, target.reservationId, -reversedIdr);
  }

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: 'bill.line_reversed',
    subjectType: 'folio_line',
    subjectId: target.id,
    metadata: {
      reservation_id: target.reservationId,
      reversal_line_ids: inserted.map((row) => row.id),
      amount_idr: -reversedIdr,
    },
  });

  return {
    kind: 'ok',
    propertyId: resv.propertyId,
    reservationId: target.reservationId,
    lineId,
  };
}

/** The service charge and tax lines that were written together with a charge that staff added. */
async function ownTaxLinesInTx(
  tx: Transaction,
  charge: typeof folioLines.$inferSelect,
  scope: 'same part' | 'any part',
) {
  if (charge.lineType !== 'charge' || charge.createdBy === null) return [];
  // The description of the charge can end with the quantity. Its tax lines carry the note only.
  const notes = [charge.description, charge.description.replace(/ x \d+$/, '')];
  const names = notes.flatMap((note) =>
    [`Service charge (${note})`, `Tax (${note})`].map((name) => name.slice(0, 255)),
  );
  const same = await tx
    .select()
    .from(folioLines)
    .where(
      and(
        eq(folioLines.reservationId, charge.reservationId),
        scope === 'same part' ? eq(folioLines.folioWindow, charge.folioWindow) : undefined,
        eq(folioLines.createdBy, charge.createdBy),
        eq(folioLines.createdAt, charge.createdAt),
        inArray(folioLines.lineType, ['service_charge', 'tax']),
        inArray(folioLines.description, names),
      ),
    )
    .orderBy(asc(folioLines.id));
  if (!same.length) return [];
  // A line that was moved away or reversed already has a minus line. Only a line that still counts can move.
  const used = await tx
    .select({ id: folioLines.reversesFolioLineId })
    .from(folioLines)
    .where(
      inArray(
        folioLines.reversesFolioLineId,
        same.map((line) => line.id),
      ),
    );
  const live = same.filter((line) => !used.some((row) => row.id === line.id));
  // Prefer the line written after the charge. A line that staff moved on its own before is older.
  return ['service_charge', 'tax'].flatMap((type) => {
    const ofType = live.filter((line) => line.lineType === type);
    return ofType.find((line) => line.id > charge.id) ?? ofType[0] ?? [];
  });
}

/**
 * Moves a bill line to a different part (A, B or C) by appending a minus line and a plus line (C15, 11.1.3).
 * A charge that staff added takes its own service charge and tax with it. The charges of the booking
 * share 1 service charge line and 1 tax line, so those lines stay where they are.
 */
export async function moveBillLineInTx(
  tx: Transaction,
  input: {
    accountId: number;
    lineId: number;
    targetPart: BillPart;
    actorUserId: number;
    now: Date;
  },
): Promise<
  | { kind: 'not_found' }
  | { kind: 'state_not_allowed'; propertyId: number }
  | { kind: 'ok'; propertyId: number; reservationId: number; lineIds: number[] }
> {
  const [target] = await tx.select().from(folioLines).where(eq(folioLines.id, input.lineId)).limit(1);
  if (!target) return { kind: 'not_found' };

  const [resv] = await tx.select().from(reservations).where(eq(reservations.id, target.reservationId)).for('update');
  if (!resv) return { kind: 'not_found' };

  if (target.folioWindow === input.targetPart || target.reversesFolioLineId !== null) {
    return { kind: 'state_not_allowed', propertyId: resv.propertyId };
  }

  const [alreadyReversed] = await tx
    .select({ id: folioLines.id })
    .from(folioLines)
    .where(eq(folioLines.reversesFolioLineId, target.id))
    .limit(1);
  if (alreadyReversed) {
    return { kind: 'state_not_allowed', propertyId: resv.propertyId };
  }

  const { timezone } = await readHotelTaxInTx(tx);
  const businessDate = todayIn(timezone, input.now);

  const moving = [target, ...(await ownTaxLinesInTx(tx, target, 'same part'))];
  const inserted = await tx
    .insert(folioLines)
    .values([
      ...moving.map((line) => ({
        accountId: input.accountId,
        reservationId: line.reservationId,
        folioWindow: line.folioWindow,
        businessDate,
        ledgerType: line.ledgerType,
        lineType: line.lineType === 'payment' || line.lineType === 'refund' ? line.lineType : ('adjustment' as const),
        category: line.category,
        description: `Moved to part ${input.targetPart}: ${line.description}`.slice(0, 255),
        amountIdr: -line.amountIdr,
        method: line.method,
        createdBy: input.actorUserId,
        createdAt: input.now,
        // Marks the old line as used, so it cannot be moved or reversed a second time.
        reversesFolioLineId: line.id,
      })),
      ...moving.map((line) => ({
        accountId: input.accountId,
        reservationId: line.reservationId,
        folioWindow: input.targetPart,
        businessDate,
        ledgerType: line.ledgerType,
        lineType: line.lineType,
        category: line.category,
        description: line.description,
        amountIdr: line.amountIdr,
        method: line.method,
        // Keeps who added the charge and when. The guest page and the next move use both.
        createdBy: line.createdBy,
        createdAt: line.createdAt,
      })),
    ])
    .returning({ id: folioLines.id });

  const lineIds = inserted.map((row) => row.id);

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: 'bill.line_moved',
    subjectType: 'folio_line',
    subjectId: target.id,
    metadata: {
      reservation_id: target.reservationId,
      from_part: target.folioWindow,
      to_part: input.targetPart,
      line_ids: lineIds,
    },
  });

  return { kind: 'ok', propertyId: resv.propertyId, reservationId: target.reservationId, lineIds };
}
