// Public cart quote (A04) and atomic room hold / booking creation (A05) for section 3.3 and 3.4.
import { createHash } from 'node:crypto';
import {
  accounts,
  activityLogs,
  addons,
  consents,
  createBookingLinkToken,
  dateOverrides,
  deriveLinkSigningKey,
  guests,
  idempotencyKeys,
  type Keys,
  lockHotel,
  paymentSchedules,
  policies,
  promoCodes,
  properties,
  queueBookingMessageInTx,
  type RoomTexts,
  ratePlanDateOverrides,
  ratePlans,
  referenceNumbers,
  releaseExpiredHoldsInTx,
  releaseItemNights,
  reservationAddons,
  reservationItemNights,
  reservationItems,
  reservations,
  seasonRates,
  seasons,
  type Transaction,
  takeNights,
  unitLinks,
  unitNights,
  unitRatePlans,
  units,
  unitTypes,
  weekdayRules,
} from '@rezervate/db';
import {
  addDays,
  allocateRoomDiscounts,
  BOOKING_MAX_ROOMS,
  type CalendarOverride,
  type Change,
  cancelSchedule,
  coveringSeason,
  formatBookingReference,
  freeCancelUntil,
  guestAges,
  HOLD_MINUTES,
  MAX_ACTIVE_HOLDS_PER_EMAIL,
  MIN_NIGHT_PRICE_IDR,
  mergeDateOverride,
  type NightInput,
  nightCount,
  nightPrice,
  nightsBetween,
  normalizePhone,
  paymentParts,
  percentValue,
  placeGuests,
  planRoomMove,
  type RoomMove,
  saleFault,
  scrubCardNumbers,
  searchDateFault,
  stayTotal,
  type TaxRules,
  todayIn,
  type UnitSpan,
  voucherValid,
  weekdayOf,
} from '@rezervate/domain';
import { type Language, STANDARD_TEXT_VERSION } from '@rezervate/i18n';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, between, eq, gt, gte, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { latestTexts } from './text-routes.ts';

const NO_CHANGE: Change = { type: 'none', value: 0 };
const EMPTY_DAY = { stopSell: false, closedToArrival: false, closedToDeparture: false };

const pickText = (locale: Language, english: string | null | undefined, indonesian: string | undefined) =>
  (locale === 'id' && indonesian?.trim() ? indonesian : english) ?? '';

const parseOfferId = (raw: string): { kind: 'type' | 'room'; id: number } | null => {
  const match = /^(type|room):([1-9]\d*)$/.exec(raw);
  if (!match) return null;
  const id = Number(match[2]);
  return Number.isSafeInteger(id) ? { kind: match[1] as 'type' | 'room', id } : null;
};

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => number): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

export interface CartRoomInput {
  offer_id: string;
  rate_plan_id: number;
}

export interface CartExtraInput {
  addon_id: number;
  quantity: number;
}

export interface PublicQuoteRequest {
  propertyId: number;
  takesBookings: boolean;
  checkIn: string;
  checkOut: string;
  adults: number;
  childAges: number[];
  rooms: CartRoomInput[];
  extras: CartExtraInput[];
  voucherCode?: string | undefined;
  payFull: boolean;
  locale: Language;
  now: Date;
}

export interface AvailableExtra {
  addon_id: number;
  name: string;
  description: string;
  pricing_mode: 'per_stay' | 'per_night' | 'per_guest';
  unit_price_idr: number;
  max_quantity: number;
}

export interface QuoteRoomLine {
  offer_id: string;
  rate_plan_id: number;
  room_name: string;
  rate_name: string;
  meals: string;
  guests: number;
  extra_guests: number;
  accommodation_idr: number;
  extra_guest_idr: number;
  cleaning_idr: number;
  discount_idr: number;
  nightly_breakdown: { date: string; price_idr: number }[];
}

export interface QuoteExtraLine {
  addon_id: number;
  name: string;
  pricing_mode: 'per_stay' | 'per_night' | 'per_guest';
  unit_price_idr: number;
  quantity: number;
  total_idr: number;
}

export interface PublicQuoteAnswer {
  nights: number;
  rooms: QuoteRoomLine[];
  extras: QuoteExtraLine[];
  available_extras: AvailableExtra[];
  accommodation_idr: number;
  extra_guest_idr: number;
  cleaning_idr: number;
  subtotal_idr: number;
  discount_idr: number;
  extras_idr: number;
  service_charge_idr: number;
  tax_idr: number;
  total_idr: number;
  payment_parts: { kind: string; label: string; amount_idr: number; due_date: string }[];
  pay_now_idr: number;
  can_choose_deposit: boolean;
  cancel_rule: {
    policy_id: number;
    name: string;
    text: string;
    free_cancel_until: string | null;
    deposit_percent: number;
    balance_due_days: number;
    schedule: { from: string | null; until: string | null; refund_percent: number }[];
  };
  voucher?: { code: string; valid: boolean };
}

interface AllocatedRoom {
  offerId: string;
  unitId: number;
  unitTypeId: number;
  ratePlanId: number;
  roomName: string;
  rateName: string;
  meals: string;
  guests: number;
  extraGuests: number;
  adults: number;
  children: number;
  childAges: number[];
  accommodationIdr: number;
  extraGuestIdr: number;
  cleaningIdr: number;
  discountIdr: number;
  nightlyBreakdown: { date: string; price_idr: number }[];
}

interface InternalQuote {
  answer: PublicQuoteAnswer;
  today: string;
  timeZone: string;
  referencePrefix: string;
  policySnapshot: Record<string, unknown>;
  promoCodeId: number | null;
  allocated: AllocatedRoom[];
  moves: RoomMove[];
  originalRefundDeadline: string | null;
}

const PART_LABELS: Record<'at_hotel' | 'full' | 'deposit' | 'balance', string> = {
  at_hotel: 'Pay at hotel',
  full: 'Full payment',
  deposit: 'Deposit',
  balance: 'Balance',
};

/**
 * Releases expired room holds for one hotel inside an open transaction under lockHotel (3.4.26, 3.4.28, T-34).
 * Delegates to the shared DB helper so open payment links and voucher uses are closed consistently (3.5.19).
 */
export async function releaseExpiredHolds(tx: Transaction, propertyId: number, now: Date): Promise<number> {
  const { releasedIds } = await releaseExpiredHoldsInTx(tx, propertyId, now);
  return releasedIds.length;
}

/** Evaluates a cart quote (A04) or prepares an atomic room allocation for booking creation (A05). */
async function evaluateCart(
  tx: Transaction,
  input: PublicQuoteRequest,
  opts: { forBooking: boolean },
): Promise<{ fault: string } | InternalQuote> {
  if (!input.takesBookings) return { fault: ERROR_CODES.notSoldOnline };
  if (input.rooms.length < 1 || input.rooms.length > BOOKING_MAX_ROOMS) {
    return { fault: ERROR_CODES.validationFailed };
  }

  const [business] = await tx
    .select({
      timezone: accounts.timezone,
      referencePrefix: accounts.referencePrefix,
      roundingStepIdr: accounts.roundingStepIdr,
      roundingMode: accounts.roundingMode,
      serviceChargePercent: accounts.serviceChargePercent,
      taxPercent: accounts.taxPercent,
      taxMode: accounts.taxMode,
      taxCompoundsOnService: accounts.taxCompoundsOnService,
      settings: accounts.settings,
    })
    .from(accounts);

  const timeZone = business?.timezone ?? 'Asia/Makassar';
  const today = todayIn(timeZone, input.now);
  const dateFault = searchDateFault(today, input.checkIn, input.checkOut);
  if (dateFault) return { fault: dateFault };
  if (input.adults < input.rooms.length) return { fault: ERROR_CODES.tooFewAdults };

  const rounding: Pick<NightInput, 'step' | 'rounding'> = {
    step: business?.roundingStepIdr ?? 1000,
    rounding: (business?.roundingMode ?? 'nearest') as NightInput['rounding'],
  };
  const tax: TaxRules = {
    serviceCharge: percentValue(business?.serviceChargePercent ?? '0') ?? 0,
    tax: percentValue(business?.taxPercent ?? '0') ?? 0,
    mode: (business?.taxMode ?? 'added') as TaxRules['mode'],
    taxOnService: business?.taxCompoundsOnService ?? true,
  };
  const freeChildMaxAge = guestAges(business?.settings ?? {}).free_child_max_age;
  const nights = nightCount(input.checkIn, input.checkOut);
  const stayNights = nightsBetween(input.checkIn, input.checkOut);

  const unitRows = await tx
    .select({
      unitId: units.id,
      unitName: units.name,
      floorRateIdr: units.floorRateIdr,
      ceilingRateIdr: units.ceilingRateIdr,
      unitTypeId: unitTypes.id,
      typeName: unitTypes.name,
      inventoryMode: unitTypes.inventoryMode,
      guestsIncluded: unitTypes.guestsIncluded,
      maxGuests: unitTypes.maxGuests,
      baseRateIdr: unitTypes.baseRateIdr,
      extraGuestFeeIdr: unitTypes.extraGuestFeeIdr,
      cleaningFeeIdr: unitTypes.cleaningFeeIdr,
      defaultMinNights: unitTypes.defaultMinNights,
      translations: unitTypes.translations,
    })
    .from(units)
    .innerJoin(unitTypes, eq(unitTypes.id, units.unitTypeId))
    .where(
      and(
        eq(units.propertyId, input.propertyId),
        eq(units.isActive, true),
        eq(units.bookableOnline, true),
        eq(unitTypes.isActive, true),
      ),
    )
    .orderBy(asc(unitTypes.id), asc(units.id));

  const addonRows = await tx
    .select()
    .from(addons)
    .where(and(eq(addons.propertyId, input.propertyId), eq(addons.isActive, true), eq(addons.isPublic, true)))
    .orderBy(asc(addons.id));

  const availableExtras: AvailableExtra[] = addonRows.map((row) => ({
    addon_id: row.id,
    name: pickText(input.locale, row.name, row.translations?.id?.name),
    description: pickText(input.locale, row.description, row.translations?.id?.description),
    pricing_mode: row.pricingMode as AvailableExtra['pricing_mode'],
    unit_price_idr: row.priceIdr,
    max_quantity: row.maxQuantity,
  }));
  const addonsById = new Map(availableExtras.map((item) => [item.addon_id, item]));

  // Validate requested extras (3.3.6, A04).
  const mergedExtras = new Map<number, number>();
  for (const extra of input.extras) {
    const qty = (mergedExtras.get(extra.addon_id) ?? 0) + extra.quantity;
    const found = addonsById.get(extra.addon_id);
    if (!found || qty < 1 || qty > found.max_quantity) return { fault: ERROR_CODES.extraInvalid };
    mergedExtras.set(extra.addon_id, qty);
  }

  if (!unitRows.length) return { fault: ERROR_CODES.notSoldOnline };
  const unitIds = unitRows.map((u) => u.unitId);

  const planRows = await tx
    .select({
      unitId: unitRatePlans.unitId,
      id: ratePlans.id,
      policyId: ratePlans.policyId,
      name: ratePlans.name,
      translations: ratePlans.translations,
      mealsIncluded: ratePlans.mealsIncluded,
      derivationType: ratePlans.derivationType,
      derivationValue: ratePlans.derivationValue,
      minNights: ratePlans.minNights,
      maxNights: ratePlans.maxNights,
      advanceDays: ratePlans.advancePurchaseMinDays,
      bookingFrom: ratePlans.bookingFrom,
      bookingUntil: ratePlans.bookingUntil,
      stayFrom: ratePlans.stayFrom,
      stayUntil: ratePlans.stayUntil,
      policyName: policies.name,
      policyDescription: policies.description,
      policyTranslations: policies.translations,
      refundBasis: policies.refundBasis,
      depositPercent: policies.depositPercent,
      balanceDueDays: policies.balanceDueDays,
      windows: policies.windows,
    })
    .from(unitRatePlans)
    .innerJoin(ratePlans, eq(ratePlans.id, unitRatePlans.ratePlanId))
    .innerJoin(policies, eq(policies.id, ratePlans.policyId))
    .where(
      and(
        eq(ratePlans.propertyId, input.propertyId),
        eq(ratePlans.isActive, true),
        eq(ratePlans.isPublic, true),
        inArray(unitRatePlans.unitId, unitIds),
      ),
    );

  const seasonRows = await tx
    .select({
      unitId: seasonRates.unitId,
      price: seasonRates.nightlyRateIdr,
      minNights: seasonRates.minNights,
      id: seasons.id,
      name: seasons.name,
      priority: seasons.priority,
      start: seasons.startDate,
      end: seasons.endDate,
    })
    .from(seasonRates)
    .innerJoin(seasons, eq(seasons.id, seasonRates.seasonId))
    .where(
      and(
        eq(seasons.propertyId, input.propertyId),
        inArray(seasonRates.unitId, unitIds),
        lte(seasons.startDate, input.checkOut),
        gte(seasons.endDate, input.checkIn),
      ),
    );

  const overrideRows = await tx
    .select()
    .from(dateOverrides)
    .where(
      and(inArray(dateOverrides.unitId, unitIds), between(dateOverrides.nightDate, input.checkIn, input.checkOut)),
    );

  const planOverrideRows = await tx
    .select()
    .from(ratePlanDateOverrides)
    .where(
      and(
        inArray(ratePlanDateOverrides.unitId, unitIds),
        between(ratePlanDateOverrides.nightDate, input.checkIn, input.checkOut),
      ),
    );

  const weekdayRows = await tx.select().from(weekdayRules).where(inArray(weekdayRules.unitId, unitIds));

  // Active linked units (a room with unit_links cannot safely be shuffled blindly without checking links).
  const linkRows = await tx.select().from(unitLinks).where(eq(unitLinks.propertyId, input.propertyId));
  const linkedUnitSet = new Set<number>();
  for (const link of linkRows) {
    linkedUnitSet.add(link.wholeUnitId);
    linkedUnitSet.add(link.partUnitId);
  }

  // Active bookings that overlap a date range, for pooled room moves (3.4.27).
  const itemsBetween = (from: string, to: string) =>
    tx
      .select({
        id: reservationItems.id,
        unitId: reservationItems.unitId,
        unitTypeId: reservationItems.unitTypeId,
        roomAssignedAt: reservationItems.roomAssignedAt,
        roomLocked: reservationItems.roomLocked,
        checkIn: reservationItems.checkIn,
        checkOut: reservationItems.checkOut,
        reservationStatus: reservations.status,
        holdExpiresAt: reservations.holdExpiresAt,
      })
      .from(reservationItems)
      .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
      .where(
        and(
          eq(reservations.propertyId, input.propertyId),
          eq(reservationItems.status, 'active'),
          lt(reservationItems.checkIn, to),
          gt(reservationItems.checkOut, from),
          or(
            eq(reservations.status, 'confirmed'),
            eq(reservations.status, 'checked_in'),
            and(eq(reservations.status, 'hold'), gt(reservations.holdExpiresAt, input.now)),
          ),
        ),
      );

  // A booking that moves must fit in its new room for all of its own nights, also those outside
  // the new stay. So first find the longest reach of the bookings in the way, then load that range.
  const inTheWay = await itemsBetween(input.checkIn, input.checkOut);
  const from = [input.checkIn, ...inTheWay.map((item) => item.checkIn)].sort()[0] as string;
  const to = [input.checkOut, ...inTheWay.map((item) => item.checkOut)].sort().at(-1) as string;
  const activeItemRows = await itemsBetween(from, to);

  // Unexpired occupancy nights across the same range.
  const activeNightRows = await tx
    .select({
      unitId: unitNights.unitId,
      date: unitNights.nightDate,
      kind: unitNights.kind,
      linkedUnitId: unitNights.linkedUnitId,
      reservationItemId: unitNights.reservationItemId,
    })
    .from(unitNights)
    .where(
      and(
        inArray(unitNights.unitId, unitIds),
        between(unitNights.nightDate, from, addDays(to, -1)),
        or(ne(unitNights.kind, 'hold'), gt(unitNights.holdExpiresAt, input.now)),
      ),
    );

  // Lock promo_codes row when creating a hold so 2 guests cannot consume the last use concurrently (3.4.18, T-30).
  const normalizedCode = input.voucherCode?.trim().toUpperCase() || '';
  const voucherRow = normalizedCode
    ? ((
        await (opts.forBooking
          ? tx
              .select()
              .from(promoCodes)
              .where(and(eq(promoCodes.propertyId, input.propertyId), eq(promoCodes.code, normalizedCode)))
              .limit(1)
              .for('update')
          : tx
              .select()
              .from(promoCodes)
              .where(and(eq(promoCodes.propertyId, input.propertyId), eq(promoCodes.code, normalizedCode)))
              .limit(1))
      )[0] ?? null)
    : null;

  const plansByUnit = groupBy(planRows, (row) => row.unitId);
  const seasonsByUnit = groupBy(seasonRows, (row) => row.unitId);
  const overridesByUnit = groupBy(overrideRows, (row) => row.unitId);
  const planOverridesByUnitPlan = new Map<string, Map<string, CalendarOverride>>();
  for (const row of planOverrideRows) {
    const mapKey = `${row.unitId}:${row.ratePlanId}`;
    let byDate = planOverridesByUnitPlan.get(mapKey);
    if (!byDate) {
      byDate = new Map();
      planOverridesByUnitPlan.set(mapKey, byDate);
    }
    byDate.set(row.nightDate, {
      nightlyRateIdr: row.nightlyRateIdr,
      minNights: row.minNights,
      minStayThrough: row.minStayThrough,
      maxNights: row.maxNights,
      closedToArrival: row.closedToArrival,
      closedToDeparture: row.closedToDeparture,
      stopSell: row.stopSell,
    });
  }
  const weekdaysByUnit = groupBy(weekdayRows, (row) => row.unitId);

  // Resolve each cart room offer + rate plan and verify single cancellation policy (3.3.4, T-17).
  let sharedPolicy: (typeof planRows)[number] | null = null;
  const resolvedRequests: {
    offerId: string;
    ratePlanId: number;
    candidateUnits: (typeof unitRows)[number][];
    sampleUnit: (typeof unitRows)[number];
    plan: (typeof planRows)[number];
    isPooled: boolean;
  }[] = [];

  for (const reqRoom of input.rooms) {
    const parsed = parseOfferId(reqRoom.offer_id);
    if (!parsed) return { fault: ERROR_CODES.notSoldOnline };
    const matching = unitRows.filter((row) =>
      parsed.kind === 'type' ? row.unitTypeId === parsed.id : row.unitId === parsed.id,
    );
    if (!matching.length) return { fault: ERROR_CODES.notSoldOnline };
    const sample = matching[0] as (typeof unitRows)[number];
    const withPlan = matching.filter((u) =>
      (plansByUnit.get(u.unitId) ?? []).some((p) => p.id === reqRoom.rate_plan_id),
    );
    if (!withPlan.length) return { fault: ERROR_CODES.planNotAvailable };
    const plan = (plansByUnit.get(withPlan[0]?.unitId as number) ?? []).find(
      (p) => p.id === reqRoom.rate_plan_id,
    ) as (typeof planRows)[number];

    if (sharedPolicy === null) sharedPolicy = plan;
    else if (sharedPolicy.policyId !== plan.policyId) return { fault: ERROR_CODES.policyMismatch };

    resolvedRequests.push({
      offerId: reqRoom.offer_id,
      ratePlanId: reqRoom.rate_plan_id,
      candidateUnits: withPlan,
      sampleUnit: sample,
      plan,
      isPooled: parsed.kind === 'type' && sample.inventoryMode === 'pooled',
    });
  }

  const policy = sharedPolicy as (typeof planRows)[number];

  // Distribute adults & countable children across cart rooms (3.8.10 to 3.8.12).
  const placement = placeGuests(
    resolvedRequests.map((r) => ({ included: r.sampleUnit.guestsIncluded, most: r.sampleUnit.maxGuests })),
    input.adults,
    input.childAges,
    freeChildMaxAge,
  );
  if (placement.fault) return { fault: placement.fault };

  // Build mutable span list for availability + pooled defragmentation across all rooms in this cart.
  const allSpans: UnitSpan[] = [];
  const itemUnitMap = new Map<number, number>();
  for (const item of activeItemRows) {
    itemUnitMap.set(item.id, item.unitId);
    allSpans.push({
      reservationItemId: item.id,
      unitId: item.unitId,
      checkIn: item.checkIn,
      checkOut: item.checkOut,
      // Movable only if room is not fixed/locked by staff and unit has no linked-room constraints (3.4.27, IMP-3.6).
      movable: item.roomAssignedAt === null && !item.roomLocked && !linkedUnitSet.has(item.unitId),
    });
  }
  // Add non-item nights (blocks & linked shadow nights) as immovable 1-night spans.
  for (const night of activeNightRows) {
    if (night.reservationItemId !== null && night.linkedUnitId === null && itemUnitMap.has(night.reservationItemId)) {
      continue;
    }
    allSpans.push({
      reservationItemId: null,
      unitId: night.unitId,
      checkIn: night.date,
      checkOut: addDays(night.date, 1),
      movable: false,
    });
  }

  const plannedMoves: RoomMove[] = [];
  const allocatedRooms: AllocatedRoom[] = [];
  const roomCharges: { nightPrices: number[]; extraGuests: number; extraGuestFee: number; cleaningFee: number }[] = [];
  const roomSubtotals: number[] = [];

  // Allocate per-room adults/children counts cleanly for reservation_items metadata.
  let remainingAdults = input.adults - resolvedRequests.length;
  const sortedChildren = [...input.childAges].sort((a, b) => b - a);
  let childCursor = 0;

  for (let i = 0; i < resolvedRequests.length; i++) {
    const req = resolvedRequests[i] as (typeof resolvedRequests)[number];
    const guestSlot = placement.rooms[i] as { guests: number; extra: number };
    const plan = req.plan;

    // First filter candidate units that pass all non-occupancy sale rules (rules 1 to 12 of Figure 9).
    const rulePassing: {
      unit: (typeof unitRows)[number];
      nightPrices: number[];
      breakdown: { date: string; price_idr: number }[];
    }[] = [];
    let firstRuleFault: string | null = null;

    for (const unit of req.candidateUnits) {
      const overrides = new Map<string, CalendarOverride>();
      for (const row of overridesByUnit.get(unit.unitId) ?? []) {
        overrides.set(row.nightDate, {
          nightlyRateIdr: row.nightlyRateIdr,
          minNights: row.minNights,
          minStayThrough: row.minStayThrough,
          maxNights: row.maxNights,
          closedToArrival: row.closedToArrival,
          closedToDeparture: row.closedToDeparture,
          stopSell: row.stopSell,
        });
      }
      const planOverrides = planOverridesByUnitPlan.get(`${unit.unitId}:${plan.id}`);
      const overrideAt = (date: string) => mergeDateOverride(overrides.get(date), planOverrides?.get(date));
      const weekdays = new Map<number, Change & { arrivalAllowed: boolean }>();
      for (const row of weekdaysByUnit.get(unit.unitId) ?? []) {
        weekdays.set(row.weekday, {
          type: row.adjustmentType,
          value: row.adjustmentValue,
          arrivalAllowed: row.arrivalAllowed,
        });
      }
      const unitSeasons = seasonsByUnit.get(unit.unitId) ?? [];
      const arrivalOverride = overrideAt(input.checkIn);
      const departureOverride = overrideAt(input.checkOut);
      const arrivalWeekday = weekdays.get(weekdayOf(input.checkIn));
      const arrivalSeason = coveringSeason(unitSeasons, input.checkIn);
      const arrivalMinNights = arrivalOverride?.minNights ?? arrivalSeason?.minNights ?? unit.defaultMinNights;
      const nightDays = stayNights.map((date) => {
        const own = overrideAt(date);
        return own
          ? {
              stopSell: own.stopSell,
              closedToArrival: own.closedToArrival,
              closedToDeparture: own.closedToDeparture,
              minStayThrough: own.minStayThrough ?? null,
              maxNights: own.maxNights ?? null,
            }
          : EMPTY_DAY;
      });
      const departureDay = departureOverride
        ? {
            stopSell: departureOverride.stopSell,
            closedToArrival: departureOverride.closedToArrival,
            closedToDeparture: departureOverride.closedToDeparture,
          }
        : EMPTY_DAY;

      const fault = saleFault({
        today,
        arrival: input.checkIn,
        departure: input.checkOut,
        soldOnline: true,
        plan: {
          offered: true,
          minNights: plan.minNights,
          maxNights: plan.maxNights,
          advanceDays: plan.advanceDays,
          bookingFrom: plan.bookingFrom,
          bookingUntil: plan.bookingUntil,
          stayFrom: plan.stayFrom,
          stayUntil: plan.stayUntil,
        },
        nights: nightDays,
        departureDay,
        weekdayArrivalAllowed: arrivalWeekday?.arrivalAllowed ?? true,
        arrivalMinNights,
        roomFree: true,
      });
      if (fault) {
        if (!firstRuleFault) firstRuleFault = fault;
        continue;
      }

      const nightPrices: number[] = [];
      const breakdown: { date: string; price_idr: number }[] = [];
      let belowMin = false;
      for (const date of stayNights) {
        const own = overrideAt(date);
        const weekday = weekdays.get(weekdayOf(date));
        const weekdayChange: Change = weekday ? { type: weekday.type, value: weekday.value } : NO_CHANGE;
        const computed = nightPrice({
          ...rounding,
          date,
          base: unit.baseRateIdr,
          datePrice: own?.nightlyRateIdr ?? null,
          seasons: unitSeasons,
          weekday: weekdayChange,
          rate: { type: plan.derivationType as Change['type'], value: plan.derivationValue },
          floor: unit.floorRateIdr,
          ceiling: unit.ceilingRateIdr,
        }).price;
        if (computed < MIN_NIGHT_PRICE_IDR) {
          belowMin = true;
          break;
        }
        nightPrices.push(computed);
        breakdown.push({ date, price_idr: computed });
      }
      if (belowMin) {
        if (!firstRuleFault) firstRuleFault = ERROR_CODES.planNotAvailable;
        continue;
      }
      rulePassing.push({ unit, nightPrices, breakdown });
    }

    if (!rulePassing.length) return { fault: firstRuleFault ?? ERROR_CODES.planNotAvailable };

    // Choose a free unit (or defragment movable stays in the same pooled room type, 3.4.27).
    const eligibleIds = rulePassing.map((entry) => entry.unit.unitId);
    const allocation = req.isPooled
      ? planRoomMove(eligibleIds, allSpans, input.checkIn, input.checkOut)
      : planRoomMove(
          eligibleIds,
          allSpans.map((span) => ({ ...span, movable: false })),
          input.checkIn,
          input.checkOut,
        );
    if (!allocation) return { fault: opts.forBooking ? ERROR_CODES.roomTaken : ERROR_CODES.noRooms };

    // Apply any planned moves to the in-memory span list so later cart items see the updated layout.
    for (const move of allocation.moves) {
      plannedMoves.push(move);
      for (const span of allSpans) {
        if (span.reservationItemId === move.reservationItemId) span.unitId = move.toUnitId;
      }
    }
    // Reserve this slot virtually for subsequent rooms in the same cart.
    allSpans.push({
      reservationItemId: null,
      unitId: allocation.unitId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      movable: false,
    });

    const chosen = rulePassing.find((entry) => entry.unit.unitId === allocation.unitId) as (typeof rulePassing)[number];
    const accommodationIdr = chosen.nightPrices.reduce((sum, p) => sum + p, 0);
    const extraGuestIdr = guestSlot.extra * chosen.unit.extraGuestFeeIdr * nights;
    const cleaningIdr = chosen.unit.cleaningFeeIdr;

    const addAdults = Math.min(remainingAdults, Math.max(0, guestSlot.guests - 1));
    remainingAdults -= addAdults;
    const roomAdults = 1 + addAdults;
    const neededCountedChildren = Math.max(0, guestSlot.guests - roomAdults);
    const roomChildAges: number[] = [];
    for (let c = 0; c < neededCountedChildren && childCursor < sortedChildren.length; c++) {
      roomChildAges.push(sortedChildren[childCursor++] as number);
    }
    if (i === resolvedRequests.length - 1) {
      while (childCursor < sortedChildren.length) roomChildAges.push(sortedChildren[childCursor++] as number);
    }

    const texts = chosen.unit.translations as RoomTexts;
    const isUnique = !req.isPooled;
    allocatedRooms.push({
      offerId: req.offerId,
      unitId: chosen.unit.unitId,
      unitTypeId: chosen.unit.unitTypeId,
      ratePlanId: plan.id,
      roomName: pickText(input.locale, isUnique ? chosen.unit.unitName : chosen.unit.typeName, texts?.id?.name),
      rateName: pickText(input.locale, plan.name, plan.translations?.id?.name),
      meals: plan.mealsIncluded,
      guests: guestSlot.guests,
      extraGuests: guestSlot.extra,
      adults: roomAdults,
      children: roomChildAges.length,
      childAges: roomChildAges,
      accommodationIdr,
      extraGuestIdr,
      cleaningIdr,
      discountIdr: 0,
      nightlyBreakdown: chosen.breakdown,
    });
    roomCharges.push({
      nightPrices: chosen.nightPrices,
      extraGuests: guestSlot.extra,
      extraGuestFee: chosen.unit.extraGuestFeeIdr,
      cleaningFee: cleaningIdr,
    });
    roomSubtotals.push(accommodationIdr + extraGuestIdr + cleaningIdr);
  }

  // Evaluate voucher across all allocated room units (3.8.18, 3.4.18).
  const allocatedIds = allocatedRooms.map((r) => r.unitId);
  const voucherApplies =
    voucherRow !== null &&
    voucherValid(
      {
        active: voucherRow.isActive,
        uses: voucherRow.usesCount,
        maxUses: voucherRow.maxUses,
        rooms: voucherRow.roomIds,
        validFrom: voucherRow.validFrom,
        validUntil: voucherRow.validUntil,
        stayFrom: voucherRow.stayFrom,
        stayUntil: voucherRow.stayUntil,
        minNights: voucherRow.minNights,
      },
      { today, arrival: input.checkIn, departure: input.checkOut, rooms: allocatedIds },
    );

  if (opts.forBooking && normalizedCode && !voucherApplies) {
    return { fault: ERROR_CODES.voucherInvalid };
  }

  const countedGuests = input.adults + input.childAges.filter((age) => age > freeChildMaxAge).length;
  const extraLines: QuoteExtraLine[] = [...mergedExtras.entries()].map(([addonId, quantity]) => {
    const addon = addonsById.get(addonId) as AvailableExtra;
    const multiplier = { per_stay: 1, per_night: nights, per_guest: countedGuests }[addon.pricing_mode];
    return {
      addon_id: addon.addon_id,
      name: addon.name,
      pricing_mode: addon.pricing_mode,
      unit_price_idr: addon.unit_price_idr,
      quantity,
      total_idr: addon.unit_price_idr * quantity * multiplier,
    };
  });

  const totals = stayTotal({
    rooms: roomCharges,
    voucher:
      voucherApplies && voucherRow
        ? { type: voucherRow.discountType as 'percent' | 'fixed_idr', value: voucherRow.discountValue }
        : null,
    extras: extraLines.map((e) => ({ price: e.unit_price_idr, quantity: e.quantity, mode: e.pricing_mode })),
    guests: countedGuests,
    tax,
  });

  const roomDiscounts = allocateRoomDiscounts(roomSubtotals, totals.discount);
  for (let i = 0; i < allocatedRooms.length; i++) {
    (allocatedRooms[i] as AllocatedRoom).discountIdr = roomDiscounts[i] ?? 0;
  }

  const parts = paymentParts({
    total: totals.total,
    depositPercent: policy.depositPercent,
    balanceDueDays: policy.balanceDueDays,
    payFull: input.payFull,
    today,
    arrival: input.checkIn,
  });
  const depositParts = paymentParts({
    total: totals.total,
    depositPercent: policy.depositPercent,
    balanceDueDays: policy.balanceDueDays,
    payFull: false,
    today,
    arrival: input.checkIn,
  });
  const canChooseDeposit = depositParts.length > 1;
  const payNowIdr = parts[0]?.kind === 'at_hotel' ? 0 : (parts[0]?.amount ?? totals.total);
  const schedule = cancelSchedule(policy.windows, input.checkIn, today);
  const freeUntil = freeCancelUntil(policy.windows, input.checkIn, today);
  const cancelText = pickText(input.locale, policy.policyDescription, policy.policyTranslations?.id?.description);

  const accommodationTotal = allocatedRooms.reduce((sum, r) => sum + r.accommodationIdr, 0);
  const extraGuestTotal = allocatedRooms.reduce((sum, r) => sum + r.extraGuestIdr, 0);
  const cleaningTotal = allocatedRooms.reduce((sum, r) => sum + r.cleaningIdr, 0);

  const answer: PublicQuoteAnswer = {
    nights,
    rooms: allocatedRooms.map((r) => ({
      offer_id: r.offerId,
      rate_plan_id: r.ratePlanId,
      room_name: r.roomName,
      rate_name: r.rateName,
      meals: r.meals,
      guests: r.guests,
      extra_guests: r.extraGuests,
      accommodation_idr: r.accommodationIdr,
      extra_guest_idr: r.extraGuestIdr,
      cleaning_idr: r.cleaningIdr,
      discount_idr: r.discountIdr,
      nightly_breakdown: r.nightlyBreakdown,
    })),
    extras: extraLines,
    available_extras: availableExtras,
    accommodation_idr: accommodationTotal,
    extra_guest_idr: extraGuestTotal,
    cleaning_idr: cleaningTotal,
    subtotal_idr: totals.rooms,
    discount_idr: totals.discount,
    extras_idr: totals.extras,
    service_charge_idr: totals.serviceCharge,
    tax_idr: totals.tax,
    total_idr: totals.total,
    payment_parts: parts.map((p) => ({
      kind: p.kind,
      label: PART_LABELS[p.kind],
      amount_idr: p.amount,
      due_date: p.due,
    })),
    pay_now_idr: payNowIdr,
    can_choose_deposit: canChooseDeposit,
    cancel_rule: {
      policy_id: policy.policyId,
      name: policy.policyName,
      text: cancelText,
      free_cancel_until: freeUntil,
      deposit_percent: policy.depositPercent,
      balance_due_days: policy.balanceDueDays,
      schedule: schedule.map((w) => ({
        from: w.from,
        until: w.until,
        refund_percent: w.refundPercent,
      })),
    },
    ...(normalizedCode ? { voucher: { code: normalizedCode, valid: voucherApplies } } : {}),
  };

  return {
    answer,
    today,
    timeZone,
    referencePrefix: business?.referencePrefix ?? 'RZV',
    policySnapshot: {
      policy_id: policy.policyId,
      name: policy.policyName,
      description: cancelText,
      refund_basis: policy.refundBasis,
      deposit_percent: policy.depositPercent,
      balance_due_days: policy.balanceDueDays,
      windows: policy.windows,
      schedule: answer.cancel_rule.schedule,
    },
    promoCodeId: voucherApplies && voucherRow ? voucherRow.id : null,
    allocated: allocatedRooms,
    moves: plannedMoves,
    originalRefundDeadline: freeUntil,
  };
}

/** Public quote (A04 POST /public/quote): reads rates and rules only, reserves nothing (3.3.2). */
export async function quotePublicCart(
  tx: Transaction,
  input: PublicQuoteRequest,
): Promise<{ fault: string } | { answer: PublicQuoteAnswer }> {
  const result = await evaluateCart(tx, input, { forBooking: false });
  if ('fault' in result) return result;
  return { answer: result.answer };
}

export interface CreateBookingInput extends PublicQuoteRequest {
  accountId: number;
  idempotencyKey: string;
  fullName: string;
  email: string;
  phone: string;
  countryCode?: string | undefined;
  arrivalTime?: string | undefined;
  specialRequests?: string | undefined;
  marketingOptIn: boolean;
  whatsappOptIn: boolean;
  expectedTotalIdr: number;
  displayCurrency: string;
  sourceTags: Record<string, string>;
  visitId?: string | undefined;
  ipAddress: string | null;
  keys?: Keys | undefined;
  linkSigningKey?: string | undefined;
  /** For the booking link in the confirmation email. */
  webUrl: string;
  baseDomain: string;
}

export type CreateBookingOutcome =
  | {
      status: number;
      body: Record<string, unknown>;
      /** Set only when this request confirmed a new booking, so a repeated request sends nothing again. */
      confirmed?: { reservationId: number; reference: string; guestName: string; totalIdr: number };
    }
  | {
      holdExists: {
        reference: string;
        holdExpiresAt: Date;
        amountDueNowIdr: number;
        guestEmail: string;
        guestName: string;
        locale: Language;
      };
    };

/** Stable SHA-256 fingerprint of a booking request for idempotency conflict checks (3.4.21). */
export function bookingRequestHash(input: Omit<CreateBookingInput, 'now' | 'ipAddress' | 'idempotencyKey'>): string {
  const canonical = {
    propertyId: input.propertyId,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    adults: input.adults,
    childAges: input.childAges,
    rooms: input.rooms,
    extras: input.extras,
    voucherCode: input.voucherCode?.trim().toUpperCase() ?? '',
    payFull: input.payFull,
    fullName: input.fullName.trim(),
    email: input.email.trim().toLowerCase(),
    phone: normalizePhone(input.phone) ?? input.phone.trim(),
    expectedTotalIdr: input.expectedTotalIdr,
  };
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

/**
 * Atomically creates a 45-minute room hold or confirmed pay-at-hotel booking (A05, 3.4.10 to 3.4.28).
 * Runs inside ONE database transaction under lockHotel.
 */
export async function createPublicBooking(tx: Transaction, input: CreateBookingInput): Promise<CreateBookingOutcome> {
  await lockHotel(tx, input.propertyId);

  const reqHash = bookingRequestHash(input);
  const [existingKey] = await tx
    .select()
    .from(idempotencyKeys)
    .where(and(eq(idempotencyKeys.endpoint, 'A05'), eq(idempotencyKeys.key, input.idempotencyKey)));
  if (existingKey) {
    if (existingKey.requestHash !== reqHash) {
      return { status: 409, body: { code: ERROR_CODES.idempotencyConflict } };
    }
    if (existingKey.responseStatus !== null && existingKey.responseBody !== null) {
      return { status: existingKey.responseStatus, body: existingKey.responseBody };
    }
  }

  // 3.4.26: release any expired holds for this hotel before checking availability or hold limits.
  await releaseExpiredHolds(tx, input.propertyId, input.now);

  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedPhone = normalizePhone(input.phone) as string;
  const [existingGuest] = await tx
    .select()
    .from(guests)
    .where(and(sql`lower(${guests.email}) = ${normalizedEmail}`, isNull(guests.mergedIntoId)))
    .orderBy(asc(guests.id))
    .limit(1);

  // 3.4.10: refuse do_not_book guests without reserving any room.
  if (existingGuest?.status === 'do_not_book') {
    return { status: 403, body: { code: ERROR_CODES.bookingNotAllowed } };
  }

  // 3.4.11 & 3.4.12: check existing unexpired unpaid holds for this email.
  if (existingGuest) {
    const activeHolds = await tx
      .select({
        id: reservations.id,
        reference: reservations.reference,
        holdExpiresAt: reservations.holdExpiresAt,
        amountDueNowIdr: reservations.amountDueNowIdr,
      })
      .from(reservations)
      .where(
        and(
          eq(reservations.propertyId, input.propertyId),
          eq(reservations.guestId, existingGuest.id),
          eq(reservations.status, 'hold'),
          eq(reservations.paymentStatus, 'unpaid'),
          gt(reservations.holdExpiresAt, input.now),
        ),
      );

    if (activeHolds.length > 0) {
      const holdIds = activeHolds.map((h) => h.id);
      const holdItems = await tx
        .select({
          reservationId: reservationItems.reservationId,
          unitId: reservationItems.unitId,
          unitTypeId: reservationItems.unitTypeId,
          checkIn: reservationItems.checkIn,
          checkOut: reservationItems.checkOut,
        })
        .from(reservationItems)
        .where(and(inArray(reservationItems.reservationId, holdIds), eq(reservationItems.status, 'active')));

      for (const hold of activeHolds) {
        const itemsOfHold = holdItems.filter((item) => item.reservationId === hold.id);
        const sameDates =
          itemsOfHold.length === input.rooms.length &&
          itemsOfHold.every((item) => item.checkIn === input.checkIn && item.checkOut === input.checkOut);
        if (!sameDates) continue;
        // Exact multiset match so mixed pooled (type:X) and unique (room:Y) carts compare accurately.
        const remaining = [...itemsOfHold];
        const poolMatch = input.rooms.every((req) => {
          const idx = remaining.findIndex(
            (it) => `type:${it.unitTypeId}` === req.offer_id || `room:${it.unitId}` === req.offer_id,
          );
          if (idx < 0) return false;
          remaining.splice(idx, 1);
          return true;
        });
        if (poolMatch && hold.holdExpiresAt) {
          return {
            holdExists: {
              reference: hold.reference,
              holdExpiresAt: hold.holdExpiresAt,
              amountDueNowIdr: hold.amountDueNowIdr,
              guestEmail: normalizedEmail,
              guestName: existingGuest.fullName,
              locale: input.locale,
            },
          };
        }
      }

      if (activeHolds.length >= MAX_ACTIVE_HOLDS_PER_EMAIL) {
        return { status: 409, body: { code: ERROR_CODES.tooManyHolds } };
      }
    }
  }

  // 3.4.13 & 3.4.18: recalculate live price under voucher row lock.
  const quoted = await evaluateCart(tx, input, { forBooking: true });
  if ('fault' in quoted) {
    const status =
      quoted.fault === ERROR_CODES.roomTaken ||
      quoted.fault === ERROR_CODES.noRooms ||
      quoted.fault === ERROR_CODES.policyMismatch
        ? 409
        : 400;
    return { status, body: { code: quoted.fault } };
  }

  // 3.4.14: refuse if total changed since review page loaded; send the new total back to the guest.
  if (quoted.answer.total_idr !== input.expectedTotalIdr) {
    return {
      status: 409,
      body: {
        code: ERROR_CODES.priceChanged,
        new_total_idr: quoted.answer.total_idr,
        quote: quoted.answer,
      },
    };
  }

  // 3.4.27: execute any planned pooled defragmentation moves cleanly (re-taking nights on destination unit).
  if (quoted.moves.length > 0) {
    const moveIds = quoted.moves.map((m) => m.reservationItemId);
    const moveMeta = await tx
      .select({
        id: reservationItems.id,
        checkIn: reservationItems.checkIn,
        checkOut: reservationItems.checkOut,
        status: reservations.status,
        holdKind: reservations.holdKind,
        holdExpiresAt: reservations.holdExpiresAt,
      })
      .from(reservationItems)
      .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
      .where(inArray(reservationItems.id, moveIds));
    const metaById = new Map(moveMeta.map((row) => [row.id, row]));

    await releaseItemNights(tx, moveIds);
    for (const move of quoted.moves) {
      const info = metaById.get(move.reservationItemId);
      // Throw, never return: a return would commit the freed nights of every moved booking.
      if (!info) throw Object.assign(new Error('Room taken'), { code: 'RZV_ROOM_TAKEN' });
      await tx
        .update(reservationItems)
        .set({ unitId: move.toUnitId })
        .where(eq(reservationItems.id, move.reservationItemId));
      await tx
        .update(reservationItemNights)
        .set({ unitId: move.toUnitId })
        .where(eq(reservationItemNights.reservationItemId, move.reservationItemId));
      const use =
        info.status === 'hold' && info.holdExpiresAt
          ? {
              kind: 'hold' as const,
              holdKind: info.holdKind ?? ('web' as const),
              reservationItemId: move.reservationItemId,
              holdExpiresAt: info.holdExpiresAt,
            }
          : { kind: 'confirmed' as const, reservationItemId: move.reservationItemId };
      const clash = await takeNights(tx, {
        accountId: input.accountId,
        propertyId: input.propertyId,
        unitId: move.toUnitId,
        from: info.checkIn,
        to: info.checkOut,
        use,
      });
      if (clash) throw Object.assign(new Error('Room taken'), { code: 'RZV_ROOM_TAKEN' });
    }
  }

  // Upsert guest record.
  let guestId: number;
  if (existingGuest) {
    guestId = existingGuest.id;
    await tx
      .update(guests)
      .set({
        fullName: input.fullName.trim(),
        whatsappE164: normalizedPhone,
        countryCode: input.countryCode?.trim().toUpperCase() || existingGuest.countryCode,
        preferredLocale: input.locale,
        marketingOptIn: existingGuest.marketingOptIn || input.marketingOptIn,
        updatedAt: input.now,
      })
      .where(eq(guests.id, guestId));
  } else {
    const [inserted] = await tx
      .insert(guests)
      .values({
        accountId: input.accountId,
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        whatsappE164: normalizedPhone,
        countryCode: input.countryCode?.trim().toUpperCase() || null,
        preferredLocale: input.locale,
        marketingOptIn: input.marketingOptIn,
      })
      .returning({ id: guests.id });
    guestId = inserted?.id as number;
  }

  // 3.4.19: generate sequential booking reference PREFIX-YYYY-00001.
  const refYear = Number(input.checkIn.slice(0, 4));
  const [seqRow] = await tx
    .insert(referenceNumbers)
    .values({ accountId: input.accountId, year: refYear, lastSequence: 1 })
    .onConflictDoUpdate({
      target: [referenceNumbers.accountId, referenceNumbers.year],
      set: { lastSequence: sql`${referenceNumbers.lastSequence} + 1` },
    })
    .returning({ lastSequence: referenceNumbers.lastSequence });
  const reference = formatBookingReference(quoted.referencePrefix, refYear, seqRow?.lastSequence ?? 1);

  // 3.4.15 & 3.4.22: 45-minute hold if pay_now > 0, or immediate confirmed if pay-at-hotel (0 due today).
  const isPayAtHotel = quoted.answer.pay_now_idr === 0;
  const bookingStatus = isPayAtHotel ? 'confirmed' : 'hold';
  const holdExpiresAt = isPayAtHotel ? null : new Date(input.now.getTime() + HOLD_MINUTES * 60 * 1000);
  // 4.1.2 & 4.1.3 (T-69): Derive token deterministically with HMAC-SHA256; store ONLY its SHA-256 hash.
  const signingKey = input.keys
    ? deriveLinkSigningKey(input.keys, input.linkSigningKey)
    : (input.linkSigningKey ?? 'dev-booking-link-key');
  const portal = createBookingLinkToken(signingKey, input.accountId, reference, 1);

  const texts = await latestTexts(tx, input.propertyId);
  const textVersions = {
    terms: texts.terms.body ? `own-${texts.terms.version}` : STANDARD_TEXT_VERSION,
    refund: texts.refund.body ? `own-${texts.refund.version}` : STANDARD_TEXT_VERSION,
    privacy: texts.privacy.body ? `own-${texts.privacy.version}` : STANDARD_TEXT_VERSION,
  };

  const [reservation] = await tx
    .insert(reservations)
    .values({
      accountId: input.accountId,
      propertyId: input.propertyId,
      guestId,
      promoCodeId: quoted.promoCodeId,
      reference,
      source: 'website',
      status: bookingStatus,
      paymentStatus: 'unpaid',
      holdKind: isPayAtHotel ? null : 'web',
      holdExpiresAt,
      currency: 'IDR',
      displayCurrency: input.displayCurrency.toUpperCase().slice(0, 3),
      subtotalIdr: quoted.answer.subtotal_idr,
      discountIdr: quoted.answer.discount_idr,
      addonsIdr: quoted.answer.extras_idr,
      serviceChargeIdr: quoted.answer.service_charge_idr,
      taxIdr: quoted.answer.tax_idr,
      totalIdr: quoted.answer.total_idr,
      amountDueNowIdr: quoted.answer.pay_now_idr,
      priceSnapshot: quoted.answer as unknown as Record<string, unknown>,
      policySnapshot: quoted.policySnapshot,
      originalRefundDeadlineAt: quoted.originalRefundDeadline
        ? new Date(`${quoted.originalRefundDeadline}T23:59:59Z`)
        : null,
      arrivalTime: input.arrivalTime?.trim() || null,
      specialRequests: input.specialRequests?.trim() ? scrubCardNumbers(input.specialRequests.trim()) : null,
      stayPortalTokenHash: portal.hash,
      linkVersion: 1,
      confirmedAt: isPayAtHotel ? input.now : null,
      sourceTags: input.sourceTags,
      visitId: input.visitId ?? null,
      guestTextVersions: textVersions,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning({ id: reservations.id });
  const reservationId = reservation?.id as number;

  // Insert reservation_items + take nights (direct + linked rooms via takeNights, 3.4.16 & 3.4.23).
  for (const room of quoted.allocated) {
    const [item] = await tx
      .insert(reservationItems)
      .values({
        accountId: input.accountId,
        reservationId,
        unitId: room.unitId,
        unitTypeId: room.unitTypeId,
        ratePlanId: room.ratePlanId,
        status: 'active',
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        nights: quoted.answer.nights,
        adults: room.adults,
        children: room.children,
        childAges: room.childAges,
        accommodationIdr: room.accommodationIdr,
        extraGuestIdr: room.extraGuestIdr,
        cleaningIdr: room.cleaningIdr,
        discountIdr: room.discountIdr,
        nightlyBreakdown: room.nightlyBreakdown,
      })
      .returning({ id: reservationItems.id });
    const itemId = item?.id as number;

    // Persist per-night stay details for mid-stay rate/occupancy edits and scheduled room moves (IMP-3.1).
    if (room.nightlyBreakdown.length > 0) {
      const perNightExtra = quoted.answer.nights > 0 ? Math.trunc(room.extraGuestIdr / quoted.answer.nights) : 0;
      const extraRemainder = room.extraGuestIdr - perNightExtra * room.nightlyBreakdown.length;
      await tx.insert(reservationItemNights).values(
        room.nightlyBreakdown.map((nightRow, index) => ({
          accountId: input.accountId,
          reservationItemId: itemId,
          nightDate: nightRow.date,
          unitId: room.unitId,
          unitTypeId: room.unitTypeId,
          ratePlanId: room.ratePlanId,
          adults: room.adults,
          children: room.children,
          rateIdr: nightRow.price_idr,
          extraGuestIdr: perNightExtra + (index === room.nightlyBreakdown.length - 1 ? extraRemainder : 0),
        })),
      );
    }

    const use =
      !isPayAtHotel && holdExpiresAt
        ? { kind: 'hold' as const, holdKind: 'web' as const, reservationItemId: itemId, holdExpiresAt }
        : { kind: 'confirmed' as const, reservationItemId: itemId };

    const clash = await takeNights(tx, {
      accountId: input.accountId,
      propertyId: input.propertyId,
      unitId: room.unitId,
      from: input.checkIn,
      to: input.checkOut,
      use,
    });
    if (clash) {
      // Throw to roll back the whole transaction so no half-written booking remains.
      throw Object.assign(new Error('Room taken'), { code: 'RZV_ROOM_TAKEN' });
    }
  }

  // Insert reservation_addons.
  if (quoted.answer.extras.length > 0) {
    await tx.insert(reservationAddons).values(
      quoted.answer.extras.map((extra) => ({
        accountId: input.accountId,
        reservationId,
        addonId: extra.addon_id,
        nameSnapshot: extra.name,
        pricingMode: extra.pricing_mode,
        unitPriceIdr: extra.unit_price_idr,
        quantity: extra.quantity,
        totalIdr: extra.total_idr,
      })),
    );
  }

  // Insert payment_schedules.
  await tx.insert(paymentSchedules).values(
    quoted.answer.payment_parts.map((part, index) => ({
      accountId: input.accountId,
      reservationId,
      sequence: index + 1,
      label: part.label,
      amountIdr: part.amount_idr,
      dueDate: part.due_date,
      status: 'pending' as const,
    })),
  );

  // 3.4.18: increment voucher uses under the already-held FOR UPDATE lock.
  if (quoted.promoCodeId !== null) {
    await tx
      .update(promoCodes)
      .set({ usesCount: sql`${promoCodes.usesCount} + 1` })
      .where(eq(promoCodes.id, quoted.promoCodeId));
  }

  // 3.4.20: record accepted terms consent + optional marketing and WhatsApp consents.
  const consentRows: (typeof consents.$inferInsert)[] = [
    {
      accountId: input.accountId,
      guestId,
      reservationId,
      propertyId: input.propertyId,
      type: 'terms',
      textVersion: textVersions.terms,
      ipAddress: input.ipAddress,
      source: 'booking_page',
    },
  ];
  if (input.marketingOptIn) {
    consentRows.push({
      accountId: input.accountId,
      guestId,
      reservationId,
      propertyId: input.propertyId,
      type: 'marketing',
      textVersion: textVersions.privacy,
      ipAddress: input.ipAddress,
      source: 'booking_page',
    });
  }
  if (input.whatsappOptIn) {
    consentRows.push({
      accountId: input.accountId,
      guestId,
      reservationId,
      propertyId: input.propertyId,
      type: 'whatsapp',
      textVersion: textVersions.privacy,
      ipAddress: input.ipAddress,
      source: 'booking_page',
    });
  }
  await tx.insert(consents).values(consentRows);

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: null,
    action: isPayAtHotel ? 'guest.booking_confirmed' : 'guest.booking_held',
    subjectType: 'reservation',
    subjectId: reservationId,
    ipAddress: input.ipAddress,
  });

  // Ensure property exists for sanity (already locked by lockHotel above).
  void properties;

  const responseBody = {
    booking_token: portal.token,
    reference,
    status: bookingStatus,
    hold_expires_at: holdExpiresAt ? holdExpiresAt.toISOString() : null,
    // Build 08 wires the payment gateway checkout URL here.
    payment_url: null,
    total_idr: quoted.answer.total_idr,
    pay_now_idr: quoted.answer.pay_now_idr,
  };

  await tx
    .insert(idempotencyKeys)
    .values({
      accountId: input.accountId,
      endpoint: 'A05',
      key: input.idempotencyKey,
      requestHash: reqHash,
      responseStatus: 201,
      responseBody,
    })
    .onConflictDoUpdate({
      target: [idempotencyKeys.accountId, idempotencyKeys.endpoint, idempotencyKeys.key],
      set: { responseStatus: 201, responseBody },
    });

  if (!isPayAtHotel) return { status: 201, body: responseBody };

  // 3.5.17 and 3.4.22: a pay at hotel booking is confirmed now, so its confirmation is queued now.
  const totalIdr = quoted.answer.total_idr;
  await queueBookingMessageInTx(tx, {
    code: 'M01',
    sendKey: `M01:${reservationId}`,
    accountId: input.accountId,
    reservationId,
    amountPaidIdr: 0,
    receiptNumber: '-',
    totalIdr,
    balanceIdr: totalIdr,
    encKeys: input.keys,
    linkSigningKey: input.linkSigningKey,
    webUrl: input.webUrl,
    baseDomain: input.baseDomain,
    now: input.now,
  });
  return {
    status: 201,
    body: responseBody,
    confirmed: { reservationId, reference, guestName: input.fullName.trim(), totalIdr },
  };
}
