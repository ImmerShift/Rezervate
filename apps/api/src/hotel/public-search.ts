// Loads rooms, rates, photos, policies and vouchers for requests A02 (GET /public/search) and A03 (GET /public/offers/:id).
import {
  accounts,
  dateOverrides,
  policies,
  promoCodes,
  type RoomTexts,
  ratePlans,
  searchLogs,
  seasonRates,
  seasons,
  type Transaction,
  unitNights,
  unitPhotos,
  unitRatePlans,
  units,
  unitTypes,
  weekdayRules,
} from '@rezervate/db';
import {
  addDays,
  type CalendarOverride,
  type Change,
  type DateAlternative,
  evaluateSearch,
  guestAges,
  type NightInput,
  percentValue,
  planRoomMove,
  type SearchOfferInput,
  type SearchPlanInput,
  type SearchUnitInput,
  type SearchVoucherInput,
  type TaxRules,
  todayIn,
} from '@rezervate/domain';
import type { Language } from '@rezervate/i18n';
import { and, asc, between, eq, gt, gte, inArray, lte, ne, or } from 'drizzle-orm';
import { loadRoomSpans } from './room-spans.ts';

export interface PublicPhoto {
  id: number;
  url_400: string;
  url_800: string;
  url_1600: string;
  alt_text: string;
}

export interface PublicOfferPlan {
  rate_plan_id: number;
  policy_id: number;
  name: string;
  meals: string;
  total_idr: number;
  per_night_idr: number;
  original_total_idr: number | null;
  pay_now_idr: number;
  deposit_percent: number;
  free_cancel_until: string | null;
  cancel_rule_text: string;
}

export interface PublicSearchOffer {
  offer_id: string;
  name: string;
  short_description: string;
  photo: Omit<PublicPhoto, 'url_1600'> | null;
  max_guests: number;
  rooms_left: number;
  total_idr: number;
  per_night_idr: number;
  original_total_idr: number | null;
  free_cancel_until: string | null;
  plans: PublicOfferPlan[];
}

export interface PublicSearchAnswer {
  nights: number;
  offers: PublicSearchOffer[];
  voucher?: { code: string; valid: boolean };
  unavailable_reason: string | null;
  alternatives: { check_in: string; check_out: string; lowest_total_idr: number }[];
}

export interface PublicOfferDetail {
  offer_id: string;
  name: string;
  short_description: string;
  description: string;
  before_you_book_notes: string;
  photos: PublicPhoto[];
  bedrooms: number;
  bed_setup: string;
  bathrooms: number;
  size_sqm: number | null;
  guests_included: number;
  max_guests: number;
  amenities: string[];
  rooms_left: number | null;
  voucher?: { code: string; valid: boolean };
  unavailable_reason: string | null;
  plans: PublicOfferPlan[];
}

export interface PublicSearchRequest {
  accountId: number;
  propertyId: number;
  takesBookings: boolean;
  checkIn: string;
  checkOut: string;
  adults: number;
  childAges: number[];
  rooms: number;
  voucherCode?: string | undefined;
  locale: Language;
  currency?: string | undefined;
  now: Date;
}

export interface PublicOfferRequest {
  propertyId: number;
  takesBookings: boolean;
  offerId: string;
  checkIn?: string | undefined;
  checkOut?: string | undefined;
  adults: number;
  childAges: number[];
  rooms: number;
  voucherCode?: string | undefined;
  locale: Language;
  now: Date;
}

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

/** Picks Indonesian text when requested and non-empty, falling back to English (6.2.12, 34.4.17). */
const pickText = (locale: Language, english: string | null | undefined, indonesian: string | undefined) =>
  (locale === 'id' && indonesian?.trim() ? indonesian : english) ?? '';

const photoOf = (row: { id: number; altText: string }): PublicPhoto => ({
  id: row.id,
  url_400: `/api/public/photos/${row.id}/400`,
  url_800: `/api/public/photos/${row.id}/800`,
  url_1600: `/api/public/photos/${row.id}/1600`,
  alt_text: row.altText,
});

function parseOfferId(raw: string): { kind: 'type' | 'room'; id: number } | null {
  const match = /^(type|room):([1-9]\d*)$/.exec(raw);
  if (!match) return null;
  const id = Number(match[2]);
  return Number.isSafeInteger(id) ? { kind: match[1] as 'type' | 'room', id } : null;
}

async function loadPricingContext(
  tx: Transaction,
  input: {
    propertyId: number;
    from: string;
    to: string;
    locale: Language;
    now: Date;
    filter?: { kind: 'type' | 'room'; id: number } | undefined;
    voucherCode?: string | undefined;
  },
) {
  const [business] = await tx
    .select({
      timezone: accounts.timezone,
      roundingStepIdr: accounts.roundingStepIdr,
      roundingMode: accounts.roundingMode,
      serviceChargePercent: accounts.serviceChargePercent,
      taxPercent: accounts.taxPercent,
      taxMode: accounts.taxMode,
      taxCompoundsOnService: accounts.taxCompoundsOnService,
      settings: accounts.settings,
    })
    .from(accounts);

  const today = todayIn(business?.timezone ?? 'Asia/Makassar', input.now);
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
  const ages = guestAges(business?.settings ?? {});

  const unitRows = await tx
    .select({
      unitId: units.id,
      unitName: units.name,
      floorRateIdr: units.floorRateIdr,
      ceilingRateIdr: units.ceilingRateIdr,
      unitTypeId: unitTypes.id,
      typeName: unitTypes.name,
      inventoryMode: unitTypes.inventoryMode,
      shortDescription: unitTypes.shortDescription,
      description: unitTypes.description,
      beforeYouBookNotes: unitTypes.beforeYouBookNotes,
      bedrooms: unitTypes.bedrooms,
      bathrooms: unitTypes.bathrooms,
      sizeSqm: unitTypes.sizeSqm,
      bedSetup: unitTypes.bedSetup,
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
        input.filter?.kind === 'type' ? eq(unitTypes.id, input.filter.id) : undefined,
        input.filter?.kind === 'room' ? eq(units.id, input.filter.id) : undefined,
      ),
    )
    .orderBy(asc(unitTypes.id), asc(units.id));

  if (!unitRows.length) {
    return {
      today,
      rounding,
      tax,
      freeChildMaxAge: ages.free_child_max_age,
      offers: [] as SearchOfferInput[],
      offerMeta: new Map<string, OfferMeta>(),
      planMeta: new Map<number, PlanMeta>(),
      voucher: null as SearchVoucherInput | null,
    };
  }

  const unitIds = unitRows.map((row) => row.unitId);
  const typeIds = [...new Set(unitRows.map((row) => row.unitTypeId))];

  // Sequential queries on the single transaction client avoid pg pipelining warnings.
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
      depositPercent: policies.depositPercent,
      balanceDueDays: policies.balanceDueDays,
      windows: policies.windows,
      policyDescription: policies.description,
      policyTranslations: policies.translations,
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
        lte(seasons.startDate, input.to),
        gte(seasons.endDate, input.from),
      ),
    );
  const overrideRows = await tx
    .select()
    .from(dateOverrides)
    .where(and(inArray(dateOverrides.unitId, unitIds), between(dateOverrides.nightDate, input.from, input.to)));
  const weekdayRows = await tx.select().from(weekdayRules).where(inArray(weekdayRules.unitId, unitIds));
  const nightRows = await tx
    .select({ unitId: unitNights.unitId, date: unitNights.nightDate })
    .from(unitNights)
    .where(
      and(
        inArray(unitNights.unitId, unitIds),
        between(unitNights.nightDate, input.from, input.to),
        or(ne(unitNights.kind, 'hold'), gt(unitNights.holdExpiresAt, input.now)),
      ),
    );
  const photoRows = await tx
    .select({
      id: unitPhotos.id,
      unitId: unitPhotos.unitId,
      unitTypeId: unitPhotos.unitTypeId,
      altText: unitPhotos.altText,
    })
    .from(unitPhotos)
    .where(eq(unitPhotos.propertyId, input.propertyId))
    .orderBy(asc(unitPhotos.position), asc(unitPhotos.id));
  const voucherRow = input.voucherCode?.trim()
    ? ((
        await tx
          .select()
          .from(promoCodes)
          .where(
            and(
              eq(promoCodes.propertyId, input.propertyId),
              eq(promoCodes.code, input.voucherCode.trim().toUpperCase()),
            ),
          )
          .limit(1)
      )[0] ?? null)
    : null;

  const planMeta = new Map<number, PlanMeta>();
  const plansByUnit = new Map<number, SearchPlanInput[]>();
  for (const row of planRows) {
    if (!planMeta.has(row.id)) {
      planMeta.set(row.id, {
        id: row.id,
        policyId: row.policyId,
        name: pickText(input.locale, row.name, row.translations?.id?.name),
        meals: row.mealsIncluded,
        depositPercent: row.depositPercent,
        cancelRuleText: pickText(input.locale, row.policyDescription, row.policyTranslations?.id?.description),
      });
    }
    const plan: SearchPlanInput = {
      id: row.id,
      rate: { type: row.derivationType as Change['type'], value: row.derivationValue },
      minNights: row.minNights,
      maxNights: row.maxNights,
      advanceDays: row.advanceDays,
      bookingFrom: row.bookingFrom,
      bookingUntil: row.bookingUntil,
      stayFrom: row.stayFrom,
      stayUntil: row.stayUntil,
      depositPercent: row.depositPercent,
      balanceDueDays: row.balanceDueDays,
      refundWindows: row.windows,
    };
    const list = plansByUnit.get(row.unitId);
    if (list) list.push(plan);
    else plansByUnit.set(row.unitId, [plan]);
  }

  const seasonsByUnit = groupBy(seasonRows, (row) => row.unitId);
  const overridesByUnit = groupBy(overrideRows, (row) => row.unitId);
  const weekdaysByUnit = groupBy(weekdayRows, (row) => row.unitId);
  const nightsByUnit = groupBy(nightRows, (row) => row.unitId);

  const photosByUnit = new Map<number, PublicPhoto[]>();
  const photosByType = new Map<number, PublicPhoto[]>();
  for (const row of photoRows) {
    const item = photoOf(row);
    if (row.unitId !== null && unitIds.includes(row.unitId)) {
      const list = photosByUnit.get(row.unitId);
      if (list) list.push(item);
      else photosByUnit.set(row.unitId, [item]);
    } else if (row.unitTypeId !== null && typeIds.includes(row.unitTypeId)) {
      const list = photosByType.get(row.unitTypeId);
      if (list) list.push(item);
      else photosByType.set(row.unitTypeId, [item]);
    }
  }

  const makeSearchUnit = (row: (typeof unitRows)[number]): SearchUnitInput => {
    const overrides = new Map<string, CalendarOverride>();
    for (const item of overridesByUnit.get(row.unitId) ?? []) {
      overrides.set(item.nightDate, {
        nightlyRateIdr: item.nightlyRateIdr,
        minNights: item.minNights,
        minStayThrough: item.minStayThrough,
        maxNights: item.maxNights,
        closedToArrival: item.closedToArrival,
        closedToDeparture: item.closedToDeparture,
        stopSell: item.stopSell,
      });
    }
    const weekdays = new Map<number, Change & { arrivalAllowed: boolean }>();
    for (const item of weekdaysByUnit.get(row.unitId) ?? []) {
      weekdays.set(item.weekday, {
        type: item.adjustmentType,
        value: item.adjustmentValue,
        arrivalAllowed: item.arrivalAllowed,
      });
    }
    return {
      id: row.unitId,
      floor: row.floorRateIdr,
      ceiling: row.ceilingRateIdr,
      seasons: seasonsByUnit.get(row.unitId) ?? [],
      overrides,
      weekdays,
      takenDates: new Set((nightsByUnit.get(row.unitId) ?? []).map((n) => n.date)),
      plans: plansByUnit.get(row.unitId) ?? [],
    };
  };

  const offerBuckets = new Map<string, { meta: OfferMeta; input: SearchOfferInput }>();
  for (const row of unitRows) {
    const isUnique = row.inventoryMode === 'unique' || input.filter?.kind === 'room';
    const offerId = isUnique ? `room:${row.unitId}` : `type:${row.unitTypeId}`;
    const existing = offerBuckets.get(offerId);
    const searchUnit = makeSearchUnit(row);
    if (existing) {
      (existing.input.units as SearchUnitInput[]).push(searchUnit);
      if (!existing.meta.photos.length) {
        const fallback = photosByUnit.get(row.unitId);
        if (fallback?.length) existing.meta.photos = fallback;
      }
      continue;
    }
    const texts = row.translations as RoomTexts;
    const typePhotos = photosByType.get(row.unitTypeId) ?? [];
    const unitPhotosList = photosByUnit.get(row.unitId) ?? [];
    const photos = isUnique
      ? unitPhotosList.length
        ? unitPhotosList
        : typePhotos
      : typePhotos.length
        ? typePhotos
        : unitPhotosList;

    const meta: OfferMeta = {
      offerId,
      name: pickText(input.locale, isUnique ? row.unitName : row.typeName, texts?.id?.name),
      shortDescription: pickText(input.locale, row.shortDescription, texts?.id?.short_description),
      description: pickText(input.locale, row.description, texts?.id?.description),
      beforeYouBookNotes: pickText(input.locale, row.beforeYouBookNotes, texts?.id?.before_you_book_notes),
      photos,
      bedrooms: row.bedrooms,
      bedSetup: row.bedSetup ?? '',
      bathrooms: Number(row.bathrooms),
      sizeSqm: row.sizeSqm,
      guestsIncluded: row.guestsIncluded,
      maxGuests: row.maxGuests,
    };
    offerBuckets.set(offerId, {
      meta,
      input: {
        offerId,
        guestsIncluded: row.guestsIncluded,
        maxGuests: row.maxGuests,
        baseRateIdr: row.baseRateIdr,
        extraGuestFeeIdr: row.extraGuestFeeIdr,
        cleaningFeeIdr: row.cleaningFeeIdr,
        defaultMinNights: row.defaultMinNights,
        units: [searchUnit],
      },
    });
  }

  const voucher: SearchVoucherInput | null = voucherRow
    ? {
        active: voucherRow.isActive,
        uses: voucherRow.usesCount,
        maxUses: voucherRow.maxUses,
        rooms: voucherRow.roomIds,
        validFrom: voucherRow.validFrom,
        validUntil: voucherRow.validUntil,
        stayFrom: voucherRow.stayFrom,
        stayUntil: voucherRow.stayUntil,
        minNights: voucherRow.minNights,
        discount: {
          type: voucherRow.discountType as 'percent' | 'fixed_idr',
          value: voucherRow.discountValue,
        },
      }
    : null;

  return {
    today,
    rounding,
    tax,
    freeChildMaxAge: ages.free_child_max_age,
    offers: [...offerBuckets.values()].map((b) => b.input),
    offerMeta: new Map([...offerBuckets.entries()].map(([k, v]) => [k, v.meta])),
    planMeta,
    voucher,
  };
}

interface OfferMeta {
  offerId: string;
  name: string;
  shortDescription: string;
  description: string;
  beforeYouBookNotes: string;
  photos: PublicPhoto[];
  bedrooms: number;
  bedSetup: string;
  bathrooms: number;
  sizeSqm: number | null;
  guestsIncluded: number;
  maxGuests: number;
}

interface PlanMeta {
  id: number;
  policyId: number;
  name: string;
  meals: string;
  depositPercent: number;
  cancelRuleText: string;
}

const mapPlans = (
  plans: readonly {
    ratePlanId: number;
    totalIdr: number;
    perNightIdr: number;
    originalTotalIdr: number | null;
    payNowIdr: number;
    freeCancelUntil: string | null;
  }[],
  planMeta: ReadonlyMap<number, PlanMeta>,
): PublicOfferPlan[] =>
  plans.map((plan) => {
    const meta = planMeta.get(plan.ratePlanId);
    return {
      rate_plan_id: plan.ratePlanId,
      policy_id: meta?.policyId ?? 0,
      name: meta?.name ?? '',
      meals: meta?.meals ?? 'none',
      total_idr: plan.totalIdr,
      per_night_idr: plan.perNightIdr,
      original_total_idr: plan.originalTotalIdr,
      pay_now_idr: plan.payNowIdr,
      deposit_percent: meta?.depositPercent ?? 0,
      free_cancel_until: plan.freeCancelUntil,
      cancel_rule_text: meta?.cancelRuleText ?? '',
    };
  });

const mapAlternatives = (items: readonly DateAlternative[]) =>
  items.map((item) => ({
    check_in: item.checkIn,
    check_out: item.checkOut,
    lowest_total_idr: item.lowestTotalIdr,
  }));

/** Executes request A02 (GET /public/search) and logs the anonymous search in search_logs (3.2.12). */
export async function runPublicSearch(
  tx: Transaction,
  input: PublicSearchRequest,
): Promise<{ fault: string } | { answer: PublicSearchAnswer }> {
  const from = addDays(input.checkIn, -7);
  const to = addDays(input.checkOut, 7);
  const ctx = await loadPricingContext(tx, {
    propertyId: input.propertyId,
    from,
    to,
    locale: input.locale,
    now: input.now,
    voucherCode: input.voucherCode,
  });

  if (input.takesBookings) await markRoomsFreedByMoves(tx, ctx.offers, input);

  const evaluated = evaluateSearch({
    today: ctx.today,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    adults: input.adults,
    childAges: input.childAges,
    rooms: input.rooms,
    freeChildMaxAge: ctx.freeChildMaxAge,
    rounding: ctx.rounding,
    tax: ctx.tax,
    offers: input.takesBookings ? ctx.offers : [],
    voucherCode: input.voucherCode ?? null,
    voucher: ctx.voucher,
    includeAlternatives: input.takesBookings,
  });

  if ('fault' in evaluated && evaluated.fault) return { fault: evaluated.fault };

  // 3.2.12: record each search without personal data (no name, email or phone).
  await tx.insert(searchLogs).values({
    accountId: input.accountId,
    unitId: null,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights: evaluated.nights,
    adults: input.adults,
    children: input.childAges.length,
    result: evaluated.offers.length > 0 ? 'available' : 'none_available',
    locale: input.locale,
    displayCurrency: input.currency?.toUpperCase().slice(0, 3) ?? null,
  });

  const normalizedCode = input.voucherCode?.trim().toUpperCase();
  const offers: PublicSearchOffer[] = evaluated.offers.map((offer) => {
    const meta = ctx.offerMeta.get(offer.offerId) as OfferMeta;
    const firstPhoto = meta.photos[0];
    return {
      offer_id: offer.offerId,
      name: meta.name,
      short_description: meta.shortDescription,
      photo: firstPhoto
        ? {
            id: firstPhoto.id,
            url_400: firstPhoto.url_400,
            url_800: firstPhoto.url_800,
            alt_text: firstPhoto.alt_text,
          }
        : null,
      max_guests: meta.maxGuests,
      rooms_left: offer.roomsLeft,
      total_idr: offer.totalIdr,
      per_night_idr: offer.perNightIdr,
      original_total_idr: offer.originalTotalIdr,
      free_cancel_until: offer.freeCancelUntil,
      plans: mapPlans(offer.plans, ctx.planMeta),
    };
  });

  const answer: PublicSearchAnswer = {
    nights: evaluated.nights,
    offers,
    ...(normalizedCode ? { voucher: { code: normalizedCode, valid: evaluated.voucherValid === true } } : {}),
    unavailable_reason: evaluated.unavailableReason,
    alternatives: mapAlternatives(evaluated.alternatives),
  };
  return { answer };
}

/**
 * A pooled type is not sold out when moving other bookings frees a room (3.4.27). This marks each room
 * that the planner of booking can free, so the sale rules then decide which of them the guest can have.
 * It also counts how many rooms of the type the guest can have at the same time.
 */
async function markRoomsFreedByMoves(
  tx: Transaction,
  offers: readonly SearchOfferInput[],
  stay: { propertyId: number; checkIn: string; checkOut: string; now: Date },
) {
  const pooled = offers.filter((offer) => offer.offerId.startsWith('type:') && offer.units.length > 1);
  if (!pooled.length || stay.checkOut <= stay.checkIn) return;
  const unitIds = pooled.flatMap((offer) => offer.units.map((unit) => unit.id));
  const spans = await loadRoomSpans(tx, { ...stay, unitIds });

  for (const offer of pooled) {
    const ids = offer.units.map((unit) => unit.id);
    for (const unit of offer.units) {
      if (planRoomMove([unit.id], spans, stay.checkIn, stay.checkOut, ids)) {
        unit.freeByMove = { checkIn: stay.checkIn, checkOut: stay.checkOut };
      }
    }

    // 1 by 1, as booking does, until no room is left.
    const working = spans.map((span) => ({ ...span }));
    let atOnce = 0;
    for (let found = planRoomMove(ids, working, stay.checkIn, stay.checkOut); found; atOnce++) {
      for (const move of found.moves) {
        for (const span of working) {
          if (span.reservationItemId === move.reservationItemId) span.unitId = move.toUnitId;
        }
      }
      const { unitId } = found;
      working.push({ reservationItemId: null, unitId, checkIn: stay.checkIn, checkOut: stay.checkOut, movable: false });
      found = planRoomMove(ids, working, stay.checkIn, stay.checkOut);
    }
    offer.roomsAtOnce = atOnce;
  }
}

/** Executes request A03 (GET /public/offers/:offer_id). Returns null when the offer is not found or offline. */
export async function loadPublicOffer(
  tx: Transaction,
  input: PublicOfferRequest,
): Promise<{ fault: string } | { detail: PublicOfferDetail } | null> {
  if (!input.takesBookings) return null;
  const parsed = parseOfferId(input.offerId);
  if (!parsed) return null;

  const hasDates = Boolean(input.checkIn && input.checkOut);
  const from = hasDates ? (input.checkIn as string) : '1970-01-01';
  const to = hasDates ? (input.checkOut as string) : '1970-01-01';
  const ctx = await loadPricingContext(tx, {
    propertyId: input.propertyId,
    from,
    to,
    locale: input.locale,
    now: input.now,
    filter: parsed,
    voucherCode: input.voucherCode,
  });

  const meta = ctx.offerMeta.get(input.offerId);
  if (!meta) return null;

  let plans: PublicOfferPlan[] = [];
  let roomsLeft: number | null = null;
  let voucherValidFlag: boolean | null = null;
  let unavailableReason: string | null = null;

  if (hasDates) {
    await markRoomsFreedByMoves(tx, ctx.offers, {
      propertyId: input.propertyId,
      checkIn: input.checkIn as string,
      checkOut: input.checkOut as string,
      now: input.now,
    });
    const evaluated = evaluateSearch({
      today: ctx.today,
      checkIn: input.checkIn as string,
      checkOut: input.checkOut as string,
      adults: input.adults,
      childAges: input.childAges,
      rooms: input.rooms,
      freeChildMaxAge: ctx.freeChildMaxAge,
      rounding: ctx.rounding,
      tax: ctx.tax,
      offers: ctx.offers,
      voucherCode: input.voucherCode ?? null,
      voucher: ctx.voucher,
      includeAlternatives: false,
    });
    if ('fault' in evaluated && evaluated.fault) return { fault: evaluated.fault };
    const matched = evaluated.offers[0];
    if (matched) {
      plans = mapPlans(matched.plans, ctx.planMeta);
      roomsLeft = matched.roomsLeft;
    } else {
      unavailableReason = evaluated.unavailableReason;
    }
    voucherValidFlag = evaluated.voucherValid;
  }

  const normalizedCode = input.voucherCode?.trim().toUpperCase();
  return {
    detail: {
      offer_id: meta.offerId,
      name: meta.name,
      short_description: meta.shortDescription,
      description: meta.description,
      before_you_book_notes: meta.beforeYouBookNotes,
      photos: meta.photos,
      bedrooms: meta.bedrooms,
      bed_setup: meta.bedSetup,
      bathrooms: meta.bathrooms,
      size_sqm: meta.sizeSqm,
      guests_included: meta.guestsIncluded,
      max_guests: meta.maxGuests,
      amenities: [],
      rooms_left: roomsLeft,
      ...(hasDates && normalizedCode ? { voucher: { code: normalizedCode, valid: voucherValidFlag === true } } : {}),
      unavailable_reason: unavailableReason,
      plans,
    },
  };
}
