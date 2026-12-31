// Booking status rules, email typo check, cancel schedule, room reallocation and guest validation (3.3, 3.4).
import type { Role } from './access.ts';
import { addDays } from './dates.ts';
import { normalizePhone } from './phone.ts';
import type { RefundStep } from './price.ts';

export const HOLD_MINUTES = 45;
export const MAX_ACTIVE_HOLDS_PER_EMAIL = 2;
/** 4.1.4 (T-70): Private booking links work until 90 days after the departure date. */
export const BOOKING_LINK_EXPIRY_DAYS = 90;

export type BookingPageAction =
  | 'pay'
  | 'pay_balance'
  | 'cancel'
  | 'ask_cancel_or_change'
  | 'receipts'
  | 'online_check_in'
  | 'whatsapp'
  | 'book_again';

/** 4.2.5 (T-73): Exact actions permitted on the guest booking page for each stored status. */
export const BOOKING_STATUS_ACTIONS: Record<BookingStatus, readonly BookingPageAction[]> = {
  quote: [],
  hold: ['pay', 'cancel', 'whatsapp'],
  confirmed: ['pay_balance', 'receipts', 'online_check_in', 'ask_cancel_or_change'],
  paid_needs_rebooking: ['receipts', 'whatsapp'],
  checked_in: ['pay_balance', 'receipts', 'whatsapp'],
  checked_out: ['receipts', 'book_again'],
  cancelled: ['receipts', 'book_again'],
  expired: ['book_again'],
  no_show: ['receipts', 'whatsapp'],
};

/** 4.1.4 (T-70): True when hotel date `today` is more than 90 days after the booking's last departure date. */
export function isBookingLinkExpired(lastCheckOut: string | null | undefined, today: string): boolean {
  if (!lastCheckOut) return false;
  return today > addDays(lastCheckOut, BOOKING_LINK_EXPIRY_DAYS);
}

/** 4.5.6 (T-81): Cancellation is offered only for hold or confirmed bookings with arrival strictly after today. */
export function canGuestCancelBooking(status: BookingStatus, checkIn: string, today: string): boolean {
  return (status === 'hold' || status === 'confirmed') && checkIn > today;
}

/**
 * 4.5.1 to 4.5.5 (T-79, T-80, T-99): Computes the cancellation refund for a cancellation made today in hotel time.
 * Uses the largest `days_before <= daysLeft` from the saved cancel rule (0% if none fits) and clamps to [0, paidIdr].
 */
export function calculateCancellationRefund(input: {
  checkIn: string;
  today: string;
  paidIdr: number;
  totalIdr: number;
  windows: readonly RefundStep[];
  refundBasis?: 'percent_of_paid' | 'percent_of_total' | undefined;
}): { daysLeft: number; percent: number; refundIdr: number } {
  const daysLeft = Math.round(
    (Date.parse(`${input.checkIn}T00:00:00Z`) - Date.parse(`${input.today}T00:00:00Z`)) / 86_400_000,
  );

  let matched: RefundStep | null = null;
  for (const step of input.windows) {
    if (step.days_before <= daysLeft && (!matched || step.days_before > matched.days_before)) {
      matched = step;
    }
  }
  const percent = matched ? Math.max(0, Math.min(100, matched.refund_percent)) : 0;
  const paidClamped = Math.max(0, Math.trunc(input.paidIdr));
  const basisAmount = input.refundBasis === 'percent_of_total' ? Math.max(0, Math.trunc(input.totalIdr)) : paidClamped;
  // Whole-Rupiah half-up rounding without float drift.
  const rawRefund = Number((BigInt(basisAmount) * BigInt(percent) + 50n) / 100n);
  const refundIdr = Math.max(0, Math.min(paidClamped, rawRefund));

  return { daysLeft, percent, refundIdr };
}

export const BOOKING_STATUSES = [
  'quote',
  'hold',
  'confirmed',
  'checked_in',
  'checked_out',
  'expired',
  'paid_needs_rebooking',
  'cancelled',
  'no_show',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Allowed booking status transitions (3.4.28, Figure 17). */
const TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  quote: ['hold', 'confirmed', 'expired', 'cancelled'],
  hold: ['confirmed', 'expired', 'cancelled'],
  confirmed: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['checked_out'],
  checked_out: [],
  expired: ['paid_needs_rebooking'],
  paid_needs_rebooking: ['confirmed', 'cancelled'],
  cancelled: [],
  no_show: [],
};

export const canTransitionBooking = (from: BookingStatus, to: BookingStatus): boolean => TRANSITIONS[from].includes(to);

export type BookingRecoveryAction = 'undo_check_in' | 'undo_check_out' | 'undo_no_show' | 'reinstate_cancelled';

export type BookingRecoveryFault =
  'FORBIDDEN' | 'REASON_REQUIRED' | 'STATE_NOT_ALLOWED' | 'PAST_BUSINESS_DATE' | 'CHARGES_POSTED' | 'ROOM_TAKEN';

export interface BookingRecoveryInput {
  action: BookingRecoveryAction;
  status: BookingStatus;
  role: Role;
  reason: string;
  currentBusinessDate: string;
  /** Business date on which check-in or check-out occurred (required for undo_check_in / undo_check_out). */
  eventBusinessDate?: string | null;
  /** Count of folio charges or transfers posted after check-in (must be 0 for undo_check_in). */
  postCheckInChargesCount?: number;
  /** True when the room/nights remain unallocated for the reinstated stay. */
  nightsStillFree?: boolean;
}

/**
 * Guarded manager/owner recovery transitions outside normal Figure 17 flow (10.3.13, 10.4.11, 10.5.5, IMP-4.2).
 * Enforces same-business-date, zero-charge and room-availability checks before reversing a state.
 */
export function canRecoverBooking(
  input: BookingRecoveryInput,
): { ok: true; nextStatus: BookingStatus } | { ok: false; fault: BookingRecoveryFault } {
  if (input.role !== 'owner' && input.role !== 'manager') return { ok: false, fault: 'FORBIDDEN' };
  const reason = input.reason.trim();
  if (reason.length < 3 || reason.length > 500) return { ok: false, fault: 'REASON_REQUIRED' };

  switch (input.action) {
    case 'undo_check_in':
      if (input.status !== 'checked_in') return { ok: false, fault: 'STATE_NOT_ALLOWED' };
      if (!input.eventBusinessDate || input.eventBusinessDate !== input.currentBusinessDate) {
        return { ok: false, fault: 'PAST_BUSINESS_DATE' };
      }
      if ((input.postCheckInChargesCount ?? 0) > 0) return { ok: false, fault: 'CHARGES_POSTED' };
      return { ok: true, nextStatus: 'confirmed' };
    case 'undo_check_out':
      if (input.status !== 'checked_out') return { ok: false, fault: 'STATE_NOT_ALLOWED' };
      if (!input.eventBusinessDate || input.eventBusinessDate !== input.currentBusinessDate) {
        return { ok: false, fault: 'PAST_BUSINESS_DATE' };
      }
      if (!input.nightsStillFree) return { ok: false, fault: 'ROOM_TAKEN' };
      return { ok: true, nextStatus: 'checked_in' };
    case 'undo_no_show':
      if (input.status !== 'no_show') return { ok: false, fault: 'STATE_NOT_ALLOWED' };
      if (!input.nightsStillFree) return { ok: false, fault: 'ROOM_TAKEN' };
      return { ok: true, nextStatus: 'confirmed' };
    case 'reinstate_cancelled':
      if (input.status !== 'cancelled') return { ok: false, fault: 'STATE_NOT_ALLOWED' };
      if (!input.nightsStillFree) return { ok: false, fault: 'ROOM_TAKEN' };
      return { ok: true, nextStatus: 'confirmed' };
  }
}

/**
 * Checks whether a staff member can reassign a reservation item's room when Do Not Move is set (IMP-3.6).
 */
export function canMoveAssignedRoom(input: {
  roomLocked: boolean;
  role: Role;
  reason?: string | null;
}): { ok: true } | { ok: false; fault: 'ROOM_LOCKED' | 'REASON_REQUIRED' } {
  if (!input.roomLocked) return { ok: true };
  if (input.role !== 'owner' && input.role !== 'manager') return { ok: false, fault: 'ROOM_LOCKED' };
  const reason = input.reason?.trim() ?? '';
  if (reason.length < 3 || reason.length > 500) return { ok: false, fault: 'REASON_REQUIRED' };
  return { ok: true };
}

/** Formats booking reference as PREFIX-YYYY-00001 (3.4.19). */
export function formatBookingReference(prefix: string, year: number, sequence: number): string {
  return `${prefix}-${year}-${String(sequence).padStart(5, '0')}`;
}

const KNOWN_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'live.com',
  'me.com',
  'proton.me',
  'protonmail.com',
]);

const TYPO_DOMAINS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'hotamil.com': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yhaoo.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outlook.co': 'outlook.com',
  'outlook.con': 'outlook.com',
  'iclod.com': 'icloud.com',
  'icoud.com': 'icloud.com',
  'icloud.co': 'icloud.com',
  'icloud.con': 'icloud.com',
};

const TOP_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com'] as const;

/** True when `a` and `b` differ by at most 1 edit or adjacent transposition (Damerau-Levenshtein distance 1). */
function isOneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a === b) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length === b.length) {
      if (a[i + 1] === b[j] && a[i] === b[j + 1]) {
        i += 2;
        j += 2;
      } else {
        i++;
        j++;
      }
    } else if (a.length > b.length) {
      i++;
    } else {
      j++;
    }
  }
  return true;
}

/** Suggests a corrected email address when the domain is a common typing error (3.3.13, T-20). */
export function suggestEmail(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  const at = cleaned.lastIndexOf('@');
  if (at <= 0 || at === cleaned.length - 1) return null;
  const local = cleaned.slice(0, at);
  const domain = cleaned.slice(at + 1);
  if (KNOWN_DOMAINS.has(domain)) return null;
  const direct = TYPO_DOMAINS[domain];
  if (direct) return `${local}@${direct}`;
  const close = TOP_DOMAINS.find((candidate) => isOneEditApart(domain, candidate));
  return close ? `${local}@${close}` : null;
}

export interface CancelWindow {
  /** First calendar date of this window, or null when it starts immediately. */
  from: string | null;
  /** Last calendar date (inclusive, until 23:59 hotel time), or null when it runs until arrival. */
  until: string | null;
  refundPercent: number;
}

/** Converts policy refund steps into calendar date ranges for the review page (3.4.2, T-22). */
export function cancelSchedule(steps: readonly RefundStep[], arrival: string, today: string): CancelWindow[] {
  const sorted = [...steps].filter((step) => step.refund_percent > 0).sort((a, b) => b.days_before - a.days_before);
  if (!sorted.length) return [{ from: null, until: null, refundPercent: 0 }];

  const windows: CancelWindow[] = [];
  let prevDeadline: string | null = null;
  for (const step of sorted) {
    const deadline = addDays(arrival, -step.days_before);
    const from = prevDeadline ? addDays(prevDeadline, 1) : null;
    if (deadline >= today && (!from || from <= deadline)) {
      windows.push({
        from: from && from > today ? from : null,
        until: deadline,
        refundPercent: step.refund_percent,
      });
    }
    prevDeadline = deadline;
  }

  const noRefundFrom = prevDeadline ? addDays(prevDeadline, 1) : null;
  if (!windows.length) return [{ from: null, until: null, refundPercent: 0 }];
  windows.push({
    from: noRefundFrom && noRefundFrom > today ? noRefundFrom : today,
    until: null,
    refundPercent: 0,
  });
  return windows;
}

export interface UnitSpan {
  reservationItemId: number | null;
  unitId: number;
  checkIn: string;
  checkOut: string;
  /** False for blocks, linked-room shadow nights, or bookings whose room was fixed by staff. */
  movable: boolean;
}

export interface RoomMove {
  reservationItemId: number;
  fromUnitId: number;
  toUnitId: number;
}

const overlaps = (aIn: string, aOut: string, bIn: string, bOut: string) => aIn < bOut && bIn < aOut;

/**
 * Finds a free unit for [checkIn, checkOut), moving unfixed bookings inside the same pooled room type
 * when fragmented stays block a contiguous slot (3.4.27, T-35). Never moves blocks or fixed rooms.
 * `units` are the rooms that can be sold to this guest. `destinations` are all rooms of the type,
 * because a booking that exists can also move to a room that is closed for new sales.
 */
export function planRoomMove(
  units: readonly number[],
  spans: readonly UnitSpan[],
  checkIn: string,
  checkOut: string,
  destinations: readonly number[] = units,
): { unitId: number; moves: RoomMove[] } | null {
  // Pass 1: prefer a unit that is already free with zero moves.
  for (const unitId of units) {
    const blocked = spans.some(
      (span) => span.unitId === unitId && overlaps(span.checkIn, span.checkOut, checkIn, checkOut),
    );
    if (!blocked) return { unitId, moves: [] };
  }

  // Pass 2: try freeing one unit by relocating all overlapping movable stays onto sibling units.
  for (const targetUnit of units) {
    const clashes = spans.filter(
      (span) => span.unitId === targetUnit && overlaps(span.checkIn, span.checkOut, checkIn, checkOut),
    );
    if (!clashes.length || clashes.some((span) => !span.movable || span.reservationItemId === null)) continue;

    // Group clashes by reservationItemId (a single item should only be moved once).
    const toMove = clashes.filter(
      (span, index) => clashes.findIndex((other) => other.reservationItemId === span.reservationItemId) === index,
    );
    const working = spans.filter((span) => !toMove.some((m) => m.reservationItemId === span.reservationItemId));
    const moves: RoomMove[] = [];
    let ok = true;

    for (const item of toMove) {
      const dest = destinations.find(
        (candidate) =>
          candidate !== targetUnit &&
          !working.some(
            (span) => span.unitId === candidate && overlaps(span.checkIn, span.checkOut, item.checkIn, item.checkOut),
          ),
      );
      if (dest === undefined) {
        ok = false;
        break;
      }
      working.push({ ...item, unitId: dest });
      moves.push({
        reservationItemId: item.reservationItemId as number,
        fromUnitId: targetUnit,
        toUnitId: dest,
      });
    }

    if (ok) return { unitId: targetUnit, moves };
  }

  return null;
}

/** Splits a cart-level discount across rooms proportionally so the item discounts always sum to totalDiscount. */
export function allocateRoomDiscounts(roomSubtotals: readonly number[], totalDiscount: number): number[] {
  const sum = roomSubtotals.reduce((acc, value) => acc + value, 0);
  if (totalDiscount <= 0 || sum <= 0) return roomSubtotals.map(() => 0);
  const shares = roomSubtotals.map((sub) => Number((BigInt(totalDiscount) * BigInt(sub)) / BigInt(sum)));
  let remainder = totalDiscount - shares.reduce((acc, value) => acc + value, 0);
  for (let i = 0; i < shares.length && remainder > 0; i++) {
    shares[i] = (shares[i] as number) + 1;
    remainder--;
  }
  return shares;
}

const SIMPLE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HAS_LETTER = /\p{L}/u;
const CLOCK_HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const COUNTRY_ISO2 = /^[A-Z]{2}$/;

export interface GuestDetailsInput {
  full_name: string;
  email: string;
  phone: string;
  country_code?: string | null | undefined;
  arrival_time?: string | null | undefined;
  special_requests?: string | null | undefined;
  accept_terms?: boolean | undefined;
}

/** Validates guest details and returns all invalid field names in one pass (3.3.11, 3.3.12, 3.4.9). */
export function guestDetailsFaults(input: GuestDetailsInput, requireTerms = false): string[] {
  const bad: string[] = [];
  const name = input.full_name.trim();
  if (name.length < 2 || name.length > 160 || !HAS_LETTER.test(name)) bad.push('full_name');
  const email = input.email.trim().toLowerCase();
  if (!email || email.length > 190 || !SIMPLE_EMAIL.test(email)) bad.push('email');
  const phone = normalizePhone(input.phone);
  if (!phone) bad.push('phone');
  if (input.country_code !== undefined && input.country_code !== null && input.country_code !== '') {
    if (!COUNTRY_ISO2.test(input.country_code.trim().toUpperCase())) bad.push('country_code');
  }
  if (input.arrival_time !== undefined && input.arrival_time !== null && input.arrival_time !== '') {
    if (!CLOCK_HHMM.test(input.arrival_time.trim())) bad.push('arrival_time');
  }
  if (input.special_requests !== undefined && input.special_requests !== null && input.special_requests.length > 1000) {
    bad.push('special_requests');
  }
  if (requireTerms && input.accept_terms !== true) bad.push('accept_terms');
  return bad;
}
