// The 8 steps that a hotel finishes before online booking opens (7.1.2).

export interface SetupFacts {
  hotel: {
    name: string | null;
    street: string | null;
    whatsapp: string | null;
    email: string | null;
    checkInTime: string | null;
    checkOutTime: string | null;
  };
  taxSaved: boolean;
  /** At least 1 room is active and has a photo. */
  rooms: boolean;
  /** Each room that is sold online has a price above 0 and a public rate plan. */
  rates: boolean;
  cancelRule: boolean;
  houseRules: boolean;
  /** A test passed with live keys, or no cancel rule asks for a deposit. */
  paymentKeys: boolean;
  /** For each active owner: true when a second code is on. */
  owners: boolean[];
}

export const SETUP_STEPS = [
  'details',
  'tax',
  'rooms',
  'rates',
  'cancel_rule',
  'house_rules',
  'payment_keys',
  'second_factor',
] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export function setupSteps(facts: SetupFacts): { key: SetupStep; done: boolean }[] {
  const done: Record<SetupStep, boolean> = {
    details: Object.values(facts.hotel).every((value) => Boolean(value?.trim())),
    tax: facts.taxSaved,
    rooms: facts.rooms,
    rates: facts.rates,
    cancel_rule: facts.cancelRule,
    house_rules: facts.houseRules,
    payment_keys: facts.paymentKeys,
    second_factor: facts.owners.length > 0 && facts.owners.every(Boolean),
  };
  return SETUP_STEPS.map((key) => ({ key, done: done[key] }));
}

/** Guests can book only after an owner opened online booking and did not close it again (7.1.1, 7.1.7). */
export const takesBookings = (hotel: { openedAt: Date | null; settings: Record<string, unknown> }): boolean =>
  hotel.openedAt !== null && hotel.settings.online_closed !== true;

/** The functions that a hotel turns on itself, with the value of a new hotel (7.2.9, 7.2.10). */
export const HOTEL_SWITCHES = [
  'inspection_on',
  'tips_on',
  'room_bill_orders_on',
  'site_email_on',
  'site_messages_on',
  'site_reviews_on',
  'day_list_on',
] as const;
export type HotelSwitch = (typeof HOTEL_SWITCHES)[number];
export const LOST_ITEM_DAYS = { initial: 90, least: 30, most: 365 } as const;

export function hotelSwitches(settings: Record<string, unknown>) {
  const switches = Object.fromEntries(HOTEL_SWITCHES.map((key) => [key, settings[key] === true])) as Record<
    HotelSwitch,
    boolean
  >;
  const days = settings.lost_item_days;
  return { ...switches, lost_item_days: typeof days === 'number' ? days : LOST_ITEM_DAYS.initial };
}

/**
 * Ages of a business that did not set its own. A child up to `free_child_max_age` does not count as a
 * guest, so the value 4 means "younger than 5" (3.8.10, 7.3.6).
 */
export const GUEST_AGES = { free_child_max_age: 4, adult_from_age: 12, infant_below_age: 2 } as const;
export type GuestAges = Record<keyof typeof GUEST_AGES, number>;

export function guestAges(settings: Record<string, unknown>): GuestAges {
  const age = (key: keyof typeof GUEST_AGES) => {
    const value = settings[key];
    return typeof value === 'number' ? value : GUEST_AGES[key];
  };
  return {
    free_child_max_age: age('free_child_max_age'),
    adult_from_age: age('adult_from_age'),
    infant_below_age: age('infant_below_age'),
  };
}

/** The names of the values that do not fit each other. */
export function wrongAges(ages: GuestAges): (keyof GuestAges)[] {
  const wrong: (keyof GuestAges)[] = [];
  if (ages.free_child_max_age >= ages.adult_from_age) wrong.push('free_child_max_age');
  if (ages.infant_below_age > ages.free_child_max_age + 1) wrong.push('infant_below_age');
  return wrong;
}
