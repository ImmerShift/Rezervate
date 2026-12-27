// The price rules of section 3.8. The web pages, chat and staff screens use only this code. Money is a whole
// number of rupiah (3.8.1), and a half rounds up (3.8.2).
import { addDays, nightCount } from './dates.ts';
import { type TaxRules, withTax } from './tax.ts';

/** A change of a price: a weekday rule or a rate plan. A percent is a whole number, such as -10. */
export interface Change {
  type: 'none' | 'percent' | 'fixed_idr';
  value: number;
}

export interface SeasonPrice {
  /** A later season has a higher number (6.4.11). */
  id: number;
  name: string;
  priority: number;
  start: string;
  end: string;
  /** 0 means the base price (6.4.21). */
  price: number;
}

export interface NightInput {
  date: string;
  /** The night price of the room type. */
  base: number;
  datePrice: number | null;
  /** The seasons that have a price for this room. */
  seasons: readonly SeasonPrice[];
  weekday: Change;
  rate: Change;
  step: number;
  rounding: 'nearest' | 'up' | 'down' | 'none';
  floor: number | null;
  ceiling: number | null;
}

export type PriceSource = 'date' | 'season' | 'base';

/** The season of a night: the highest priority, then the one made last (6.4.10, 6.4.11). */
export const coveringSeason = <T extends Pick<SeasonPrice, 'id' | 'priority' | 'start' | 'end'>>(
  seasons: readonly T[],
  date: string,
): T | undefined =>
  seasons
    .filter((season) => season.start <= date && date <= season.end)
    .sort((a, b) => b.priority - a.priority || b.id - a.id)[0];

/** `amount` in ten-thousandths of a rupiah, so 2 percent changes lose nothing before the rounding. */
const changed = (amount: bigint, unit: bigint, change: Change): bigint => {
  if (change.type === 'percent') return amount * BigInt(100 + change.value);
  return (amount + (change.type === 'fixed_idr' ? BigInt(change.value) * unit : 0n)) * 100n;
};

/** The base price of one night: date price, season with the highest priority, room (3.8.4). */
function baseOf({ date, base, datePrice, seasons }: NightInput) {
  if (datePrice !== null) return { price: datePrice, source: 'date' as const, season: null };
  const covering = coveringSeason(seasons, date);
  if (covering?.price) return { price: covering.price, source: 'season' as const, season: covering.name };
  return { price: base, source: 'base' as const, season: null };
}

export function nightPrice(input: NightInput): { price: number; source: PriceSource; season: string | null } {
  const { price: base, source, season } = baseOf(input);
  // Hundredths after the weekday rule, ten-thousandths after the rate (3.8.5).
  const exact = changed(changed(BigInt(base), 1n, input.weekday), 100n, input.rate);
  const step = BigInt(input.rounding === 'none' ? 1 : input.step);
  const unit = step * 10_000n;
  const extra = { nearest: unit / 2n, none: unit / 2n, up: unit - 1n, down: 0n }[input.rounding];
  let price = Number(exact > 0n ? ((exact + extra) / unit) * step : 0n);
  if (input.floor !== null) price = Math.max(price, input.floor);
  if (input.ceiling !== null) price = Math.min(price, input.ceiling);
  return { price, source, season };
}

export interface RoomLimits {
  /** Guests in the price. */
  included: number;
  most: number;
}

/**
 * Puts 1 adult in each room, then the other adults, then the children with the oldest first (3.8.11, 3.8.12).
 * A child up to `freeUpToAge` does not count (3.8.10).
 */
export function placeGuests(
  rooms: readonly RoomLimits[],
  adults: number,
  childAges: readonly number[],
  freeUpToAge: number,
):
  | { rooms: { guests: number; extra: number }[]; fault?: never }
  | { fault: 'TOO_FEW_ADULTS' | 'TOO_MANY_GUESTS'; rooms?: never } {
  if (adults < rooms.length) return { fault: 'TOO_FEW_ADULTS' };
  const guests = rooms.map(() => 1);
  const counted = childAges.filter((age) => age > freeUpToAge).length;
  for (let left = adults - rooms.length + counted; left > 0; left--) {
    let at = rooms.findIndex((room, index) => (guests[index] as number) < room.included);
    if (at < 0) at = rooms.findIndex((room, index) => (guests[index] as number) < room.most);
    if (at < 0) return { fault: 'TOO_MANY_GUESTS' };
    guests[at] = (guests[at] as number) + 1;
  }
  return {
    rooms: rooms.map((room, index) => {
      const here = guests[index] as number;
      return { guests: here, extra: Math.max(0, here - room.included) };
    }),
  };
}

export interface Discount {
  type: 'percent' | 'fixed_idr';
  value: number;
}

/** A voucher lowers the rooms subtotal only, by at most 80 percent or by not more than the subtotal (3.8.16). */
export function voucherDiscount(subtotal: number, { type, value }: Discount): number {
  if (type === 'fixed_idr') return Math.min(value, subtotal);
  return Number((BigInt(subtotal) * BigInt(Math.min(value, 80)) + 50n) / 100n);
}

export interface VoucherLimits {
  active: boolean;
  uses: number;
  maxUses: number | null;
  /** Empty means all rooms. */
  rooms: readonly number[];
  validFrom: string | null;
  validUntil: string | null;
  stayFrom: string | null;
  stayUntil: string | null;
  minNights: number;
}

/** 3.8.18 */
export function voucherValid(
  voucher: VoucherLimits,
  { today, arrival, departure, rooms }: { today: string; arrival: string; departure: string; rooms: number[] },
): boolean {
  const lastNight = addDays(departure, -1);
  return (
    voucher.active &&
    (voucher.maxUses === null || voucher.uses < voucher.maxUses) &&
    (!voucher.rooms.length || rooms.every((room) => voucher.rooms.includes(room))) &&
    (voucher.validFrom === null || voucher.validFrom <= today) &&
    (voucher.validUntil === null || today <= voucher.validUntil) &&
    (voucher.stayFrom === null || voucher.stayFrom <= arrival) &&
    (voucher.stayUntil === null || lastNight <= voucher.stayUntil) &&
    nightCount(arrival, departure) >= voucher.minNights
  );
}

export interface Extra {
  price: number;
  quantity: number;
  mode: 'per_stay' | 'per_night' | 'per_guest';
}

export interface Cart {
  rooms: readonly { nightPrices: number[]; extraGuests: number; extraGuestFee: number; cleaningFee: number }[];
  voucher: Discount | null;
  extras: readonly Extra[];
  /** The guests that count, for a price per guest. */
  guests: number;
  tax: TaxRules;
}

/** 3.8.14 to 3.8.19 */
export function stayTotal({ rooms, voucher, extras, guests, tax }: Cart) {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const nights = rooms[0]?.nightPrices.length ?? 0;
  const subtotal = sum(
    rooms.map(
      (room) =>
        sum(room.nightPrices) + room.extraGuests * room.extraGuestFee * room.nightPrices.length + room.cleaningFee,
    ),
  );
  const discount = voucher ? voucherDiscount(subtotal, voucher) : 0;
  const times = { per_stay: 1, per_night: nights, per_guest: guests };
  const added = sum(extras.map((extra) => extra.price * extra.quantity * times[extra.mode]));
  const { serviceCharge, tax: taxed, total } = withTax(subtotal - discount + added, tax);
  return { rooms: subtotal, discount, extras: added, serviceCharge, tax: taxed, total };
}

export interface PaymentPart {
  kind: 'at_hotel' | 'full' | 'deposit' | 'balance';
  amount: number;
  due: string;
}

/** The payment parts of 3.8.20. */
export function paymentParts({
  total,
  depositPercent,
  balanceDueDays,
  payFull,
  today,
  arrival,
}: {
  total: number;
  depositPercent: number;
  balanceDueDays: number;
  payFull: boolean;
  today: string;
  arrival: string;
}): PaymentPart[] {
  if (depositPercent === 0 && !payFull) return [{ kind: 'at_hotel', amount: total, due: arrival }];
  const balanceDay = addDays(arrival, -balanceDueDays);
  if (payFull || depositPercent === 100 || balanceDay <= today) return [{ kind: 'full', amount: total, due: today }];
  const deposit = Number((BigInt(total) * BigInt(depositPercent) + 50n) / 100n);
  return [
    { kind: 'deposit', amount: deposit, due: today },
    { kind: 'balance', amount: total - deposit, due: balanceDay },
  ];
}

export interface RefundStep {
  days_before: number;
  refund_percent: number;
}

/**
 * The percent of a cancel on `date`: the step with the most days that the date still meets. The steps are the
 * ones that the booking saved (3.8.21). The last day of a step ends at 23:59 hotel time (3.8.22).
 */
export function refundPercent(steps: readonly RefundStep[], date: string, arrival: string): number {
  const left = nightCount(date, arrival);
  const met = steps.filter((step) => step.days_before <= left).sort((a, b) => b.days_before - a.days_before)[0];
  return met?.refund_percent ?? 0;
}

/**
 * Why the refund steps of a cancel rule cannot be saved, or null (6.6.5, 6.6.6). Each number of days is used
 * 1 time, and the percent does not rise when the days become fewer.
 */
export function refundStepsFault(steps: readonly RefundStep[]): 'duplicate' | 'rises' | null {
  const sorted = [...steps].sort((a, b) => b.days_before - a.days_before);
  if (new Set(sorted.map((step) => step.days_before)).size !== sorted.length) return 'duplicate';
  const rises = sorted.some((step, index) => step.refund_percent > (sorted[index - 1]?.refund_percent ?? 100));
  return rises ? 'rises' : null;
}

/**
 * The starting templates of a cancel rule (6.6.8). The requirements name them and give no values, so these
 * are our proposal. The hotel changes each value in the form.
 */
export const CANCEL_TEMPLATES = {
  flexible: { windows: [{ days_before: 14, refund_percent: 100 }], deposit: 30, balanceDays: 14 },
  moderate: {
    windows: [
      { days_before: 14, refund_percent: 100 },
      { days_before: 7, refund_percent: 50 },
    ],
    deposit: 30,
    balanceDays: 14,
  },
  strict: {
    windows: [
      { days_before: 30, refund_percent: 100 },
      { days_before: 14, refund_percent: 50 },
    ],
    deposit: 50,
    balanceDays: 30,
  },
  non_refundable: { windows: [] as RefundStep[], deposit: 100, balanceDays: 0 },
};
