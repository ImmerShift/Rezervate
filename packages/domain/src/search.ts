// Room search, stay pricing, refund deadline and nearby date alternatives (3.2.1 to 3.2.14, 3.8).
import {
  BOOKING_MAX_DAYS_AHEAD,
  BOOKING_MAX_NIGHTS,
  type CalendarOverride,
  type CalendarPlan,
  MIN_NIGHT_PRICE_IDR,
  mergeDateOverride,
  searchDateFault,
} from './calendar.ts';
import { addDays, nightCount, nightsBetween, weekdayOf } from './dates.ts';
import {
  type Change,
  coveringSeason,
  type Discount,
  type NightInput,
  nightPrice,
  paymentParts,
  placeGuests,
  type RefundStep,
  type SeasonPrice,
  stayTotal,
  type VoucherLimits,
  voucherValid,
} from './price.ts';
import { saleFault } from './sale.ts';
import type { TaxRules } from './tax.ts';

const NO_CHANGE: Change = { type: 'none', value: 0 };
const EMPTY_DAY = { stopSell: false, closedToArrival: false, closedToDeparture: false };

/** Order of Figure 9 sale tests (3.8.7). Higher index means the room came closer to being bookable. */
const FAULT_RANK: Record<string, number> = {
  NOT_SOLD_ONLINE: 1,
  PLAN_NOT_AVAILABLE: 2,
  BOOK_EARLIER: 3,
  CLOSED_DATES: 4,
  NO_ARRIVAL: 5,
  NO_DEPARTURE: 6,
  MIN_NIGHTS: 7,
  MAX_NIGHTS: 8,
  NO_ROOMS: 9,
};

export interface SearchPlanInput extends CalendarPlan {
  id: number;
  depositPercent: number;
  balanceDueDays: number;
  refundWindows: readonly RefundStep[];
}

export interface SearchUnitInput {
  id: number;
  floor: number | null;
  ceiling: number | null;
  seasons: readonly (SeasonPrice & { minNights: number | null })[];
  overrides: ReadonlyMap<string, CalendarOverride>;
  weekdays: ReadonlyMap<number, Change & { arrivalAllowed: boolean }>;
  takenDates: ReadonlySet<string>;
  /** The stay that this room can take when other bookings move to equal rooms (3.4.27). */
  freeByMove?: { checkIn: string; checkOut: string };
  plans: readonly SearchPlanInput[];
}

export interface SearchOfferInput {
  offerId: string;
  guestsIncluded: number;
  maxGuests: number;
  baseRateIdr: number;
  extraGuestFeeIdr: number;
  cleaningFeeIdr: number;
  defaultMinNights: number;
  units: readonly SearchUnitInput[];
  /** How many of these rooms one search can have at the same time, after moves (3.4.27). */
  roomsAtOnce?: number;
}

export interface SearchVoucherInput extends VoucherLimits {
  discount: Discount;
}

export interface SearchInput {
  today: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  childAges: readonly number[];
  rooms: number;
  freeChildMaxAge: number;
  rounding: Pick<NightInput, 'step' | 'rounding'>;
  tax: TaxRules;
  offers: readonly SearchOfferInput[];
  voucherCode?: string | null;
  voucher?: SearchVoucherInput | null;
  includeAlternatives?: boolean;
}

export interface EvaluatedPlan {
  ratePlanId: number;
  totalIdr: number;
  perNightIdr: number;
  /** Normal total without voucher, set only when a valid voucher lowered the price (3.2.7). */
  originalTotalIdr: number | null;
  payNowIdr: number;
  freeCancelUntil: string | null;
  voucherApplied: boolean;
}

export interface EvaluatedOffer {
  offerId: string;
  /** 1 to 4; 4 means 4 or more rooms available (3.2.9, A02). */
  roomsLeft: number;
  totalIdr: number;
  perNightIdr: number;
  originalTotalIdr: number | null;
  freeCancelUntil: string | null;
  plans: EvaluatedPlan[];
}

export interface DateAlternative {
  checkIn: string;
  checkOut: string;
  lowestTotalIdr: number;
}

export type SearchResult =
  | { fault: 'DATE_OUT_OF_RANGE' | 'STAY_TOO_LONG' | 'TOO_FEW_ADULTS' | 'VALIDATION_FAILED' }
  | {
      fault?: never;
      nights: number;
      offers: EvaluatedOffer[];
      voucherValid: boolean | null;
      unavailableReason: string | null;
      alternatives: DateAlternative[];
    };

/** Last calendar date on which cancelling still returns 100%, or null when none applies (3.2.10, 3.2.14). */
export function freeCancelUntil(steps: readonly RefundStep[], arrival: string, today: string): string | null {
  const full = steps.filter((step) => step.refund_percent === 100);
  if (!full.length) return null;
  const minDays = Math.min(...full.map((step) => step.days_before));
  const deadline = addDays(arrival, -minDays);
  return deadline >= today ? deadline : null;
}

/** Whole-rupiah per-night average with half rounded up (3.2.6, 3.8.2). */
export function perNightIdr(totalIdr: number, nights: number): number {
  return Number((2n * BigInt(totalIdr) + BigInt(nights)) / (2n * BigInt(nights)));
}

/** Amount due today for a stay total under a policy (3.2.14, 3.8.20). */
export function payNowIdr(input: {
  total: number;
  depositPercent: number;
  balanceDueDays: number;
  today: string;
  arrival: string;
}): number {
  const [first] = paymentParts({ ...input, payFull: false });
  if (!first || first.kind === 'at_hotel') return 0;
  return first.amount;
}

function evaluateForDates(
  input: Omit<SearchInput, 'includeAlternatives'>,
  checkIn: string,
  checkOut: string,
): {
  offers: EvaluatedOffer[];
  voucherApplied: boolean;
  unavailableReason: string | null;
} {
  const { today, adults, childAges, rooms, freeChildMaxAge, rounding, tax, offers, voucher } = input;
  const nights = nightCount(checkIn, checkOut);
  const stayNights = nightsBetween(checkIn, checkOut);
  const evaluated: EvaluatedOffer[] = [];
  const passingUnitsAll = new Set<number>();
  let anyFitGuests = false;
  let bestFault: string | null = null;
  let bestFaultRank = 0;

  const noteFault = (fault: string) => {
    const rank = FAULT_RANK[fault] ?? 0;
    if (rank > bestFaultRank) {
      bestFault = fault;
      bestFaultRank = rank;
    }
  };

  for (const offer of offers) {
    const placement = placeGuests(
      Array.from({ length: rooms }, () => ({ included: offer.guestsIncluded, most: offer.maxGuests })),
      adults,
      childAges,
      freeChildMaxAge,
    );
    if (placement.fault) continue;
    anyFitGuests = true;
    const guestSlot = placement.rooms[0] as { guests: number; extra: number };
    const passingUnits = new Set<number>();
    const bestByPlan = new Map<number, EvaluatedPlan>();

    for (const unit of offer.units) {
      const roomFree =
        !stayNights.some((date) => unit.takenDates.has(date)) ||
        (unit.freeByMove?.checkIn === checkIn && unit.freeByMove.checkOut === checkOut);
      const arrivalWeekday = unit.weekdays.get(weekdayOf(checkIn));
      const arrivalSeason = coveringSeason(unit.seasons, checkIn);

      for (const plan of unit.plans) {
        const arrivalOverride = mergeDateOverride(unit.overrides.get(checkIn), plan.planOverrides?.get(checkIn));
        const departureOverride = mergeDateOverride(unit.overrides.get(checkOut), plan.planOverrides?.get(checkOut));
        const arrivalMinNights = arrivalOverride?.minNights ?? arrivalSeason?.minNights ?? offer.defaultMinNights;
        const nightDays = stayNights.map((date) => {
          const own = mergeDateOverride(unit.overrides.get(date), plan.planOverrides?.get(date));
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
          arrival: checkIn,
          departure: checkOut,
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
          roomFree,
        });
        if (fault) {
          noteFault(fault);
          continue;
        }

        const nightPrices: number[] = [];
        let belowMin = false;
        for (const date of stayNights) {
          const own = mergeDateOverride(unit.overrides.get(date), plan.planOverrides?.get(date));
          const weekday = unit.weekdays.get(weekdayOf(date));
          const weekdayChange: Change = weekday ? { type: weekday.type, value: weekday.value } : NO_CHANGE;
          const computed = nightPrice({
            ...rounding,
            date,
            base: offer.baseRateIdr,
            datePrice: own?.nightlyRateIdr ?? null,
            seasons: unit.seasons,
            weekday: weekdayChange,
            rate: plan.rate,
            floor: unit.floor,
            ceiling: unit.ceiling,
          }).price;
          if (computed < MIN_NIGHT_PRICE_IDR) {
            belowMin = true;
            break;
          }
          nightPrices.push(computed);
        }
        if (belowMin) {
          noteFault('PLAN_NOT_AVAILABLE');
          continue;
        }

        const roomCharge = {
          nightPrices,
          extraGuests: guestSlot.extra,
          extraGuestFee: offer.extraGuestFeeIdr,
          cleaningFee: offer.cleaningFeeIdr,
        };
        const baseTotal = stayTotal({
          rooms: [roomCharge],
          voucher: null,
          extras: [],
          guests: guestSlot.guests,
          tax,
        }).total;
        const canUseVoucher =
          Boolean(voucher) &&
          voucherValid(voucher as SearchVoucherInput, {
            today,
            arrival: checkIn,
            departure: checkOut,
            rooms: [unit.id],
          });
        const finalTotal = canUseVoucher
          ? stayTotal({
              rooms: [roomCharge],
              voucher: (voucher as SearchVoucherInput).discount,
              extras: [],
              guests: guestSlot.guests,
              tax,
            }).total
          : baseTotal;

        const candidate: EvaluatedPlan = {
          ratePlanId: plan.id,
          totalIdr: finalTotal,
          perNightIdr: perNightIdr(finalTotal, nights),
          originalTotalIdr: canUseVoucher && finalTotal < baseTotal ? baseTotal : null,
          payNowIdr: payNowIdr({
            total: finalTotal,
            depositPercent: plan.depositPercent,
            balanceDueDays: plan.balanceDueDays,
            today,
            arrival: checkIn,
          }),
          freeCancelUntil: freeCancelUntil(plan.refundWindows, checkIn, today),
          voucherApplied: canUseVoucher,
        };

        passingUnits.add(unit.id);
        const existing = bestByPlan.get(plan.id);
        if (!existing || candidate.totalIdr < existing.totalIdr) {
          bestByPlan.set(plan.id, candidate);
        }
      }
    }

    if (bestByPlan.size === 0) continue;
    const atOnce = Math.min(passingUnits.size, offer.roomsAtOnce ?? passingUnits.size);
    for (const id of [...passingUnits].slice(0, atOnce)) passingUnitsAll.add(id);
    const plans = [...bestByPlan.values()].sort((a, b) => a.totalIdr - b.totalIdr || a.ratePlanId - b.ratePlanId);
    const lead = plans[0] as EvaluatedPlan;
    evaluated.push({
      offerId: offer.offerId,
      roomsLeft: Math.min(atOnce, 4),
      totalIdr: lead.totalIdr,
      perNightIdr: lead.perNightIdr,
      originalTotalIdr: lead.originalTotalIdr,
      freeCancelUntil: lead.freeCancelUntil,
      plans,
    });
  }

  if (evaluated.length > 0 && passingUnitsAll.size < rooms) {
    return { offers: [], voucherApplied: false, unavailableReason: 'NO_ROOMS' };
  }

  evaluated.sort((a, b) => a.totalIdr - b.totalIdr || a.offerId.localeCompare(b.offerId));
  const voucherApplied = evaluated.some((offer) => offer.plans.some((plan) => plan.voucherApplied));
  const unavailableReason = evaluated.length
    ? null
    : offers.length === 0
      ? 'NOT_SOLD_ONLINE'
      : !anyFitGuests
        ? 'TOO_MANY_GUESTS'
        : (bestFault ?? 'NO_ROOMS');

  return { offers: evaluated, voucherApplied, unavailableReason };
}

/** Finds up to 4 nearby bookable date pairs within 7 days when a search has no rooms (3.2.11). */
function findAlternatives(input: SearchInput, reason: string | null): DateAlternative[] {
  const maxArrival = addDays(input.today, BOOKING_MAX_DAYS_AHEAD);
  const candidates: [string, string][] = [];
  const seen = new Set<string>([`${input.checkIn}:${input.checkOut}`]);
  const push = (from: string, to: string) => {
    const stay = nightCount(from, to);
    if (from < input.today || from > maxArrival || stay < 1 || stay > BOOKING_MAX_NIGHTS) return;
    const key = `${from}:${to}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push([from, to]);
  };

  // When a minimum stay blocked the search, try extending departure from the same arrival first.
  if (reason === 'MIN_NIGHTS') {
    for (let extra = 1; extra <= 7; extra++) push(input.checkIn, addDays(input.checkOut, extra));
  }
  for (const delta of [-1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6, -7, 7]) {
    push(addDays(input.checkIn, delta), addDays(input.checkOut, delta));
  }

  const found: DateAlternative[] = [];
  for (const [altIn, altOut] of candidates) {
    const result = evaluateForDates(input, altIn, altOut);
    const cheapest = result.offers[0];
    if (!cheapest) continue;
    found.push({ checkIn: altIn, checkOut: altOut, lowestTotalIdr: cheapest.totalIdr });
    if (found.length >= 4) break;
  }
  return found;
}

/** Evaluates a guest search using section 3.2 and 3.8 rules. */
export function evaluateSearch(input: SearchInput): SearchResult {
  const dateFault = searchDateFault(input.today, input.checkIn, input.checkOut);
  if (dateFault) return { fault: dateFault };
  if (input.adults < input.rooms) return { fault: 'TOO_FEW_ADULTS' };

  const nights = nightCount(input.checkIn, input.checkOut);
  const { offers, voucherApplied, unavailableReason } = evaluateForDates(input, input.checkIn, input.checkOut);
  const hasCode = Boolean(input.voucherCode?.trim());
  const alternatives =
    offers.length === 0 && input.includeAlternatives !== false ? findAlternatives(input, unavailableReason) : [];

  return {
    nights,
    offers,
    voucherValid: hasCode ? voucherApplied : null,
    unavailableReason,
    alternatives,
  };
}
