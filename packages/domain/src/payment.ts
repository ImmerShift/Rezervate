// Pure payment rules: link lifetime, balance reuse, reminders, invoice/receipt formatting and poll schedules (3.5, 4.3, 7.4).
import { addDays, todayIn } from './dates.ts';

export const PAYMENT_LINK_MINUTES = 30;
export const BALANCE_PAYMENT_LINK_HOURS = 24;
export const PAYMENT_LINK_REUSE_MIN_MINUTES = 5;
export const MIN_HOLD_FOR_LINK_MINUTES = 2;
export const MAX_PAYMENT_LINKS_PER_PART = 5;
export const PAYMENT_REMINDER_AFTER_MINUTES = 3;
export const PAYMENT_STATUS_CHECK_OFFSETS_MINUTES = [5, 30, 360] as const;
export const BALANCE_POLL_INTERVAL_MS = 3_000;
export const BALANCE_POLL_MAX_MS = 120_000;
export const WEBHOOK_MAX_CLOCK_DRIFT_SECONDS = 300;
export const GATEWAY_TIMEOUT_MS = 10_000;

/**
 * Computes when a new payment link expires (3.5.3, 3.5.4, 4.3.3, T-36, T-74).
 * - 'balance': 24 hours from now.
 * - 'hold': 30 minutes from now, clamped to holdExpiresAt; returns null when < 2 minutes remain.
 */
export function paymentLinkExpiry(
  holdExpiresAt: Date | null,
  now: Date,
  kind: 'hold' | 'balance' = 'hold',
): Date | null {
  if (kind === 'balance') {
    return new Date(now.getTime() + BALANCE_PAYMENT_LINK_HOURS * 60 * 60 * 1000);
  }
  const maxEnd = new Date(now.getTime() + PAYMENT_LINK_MINUTES * 60 * 1000);
  if (!holdExpiresAt) return maxEnd;
  const remainingMs = holdExpiresAt.getTime() - now.getTime();
  if (remainingMs < MIN_HOLD_FOR_LINK_MINUTES * 60 * 1000) return null;
  return holdExpiresAt.getTime() < maxEnd.getTime() ? holdExpiresAt : maxEnd;
}

export interface OpenPaymentLinkCandidate {
  status: string;
  checkoutUrl: string | null;
  amountIdr: number;
  coveredScheduleIds: readonly number[];
  expiresAt: Date | null;
}

/**
 * True when an open balance link matches the exact same parts and amount and still has > 5 minutes left (4.3.10, T-95).
 */
export function canReuseOpenPaymentLink(
  candidate: OpenPaymentLinkCandidate,
  targetScheduleIds: readonly number[],
  targetAmountIdr: number,
  now: Date,
): boolean {
  if (candidate.status !== 'pending' || !candidate.checkoutUrl || !candidate.expiresAt) return false;
  if (candidate.amountIdr !== targetAmountIdr) return false;
  if (candidate.expiresAt.getTime() - now.getTime() <= PAYMENT_LINK_REUSE_MIN_MINUTES * 60 * 1000) return false;
  if (candidate.coveredScheduleIds.length !== targetScheduleIds.length) return false;
  const a = [...candidate.coveredScheduleIds].sort((x, y) => x - y);
  const b = [...targetScheduleIds].sort((x, y) => x - y);
  return a.every((id, index) => id === b[index]);
}

/** Current calendar date (YYYY-MM-DD) and hour (0..23) in the hotel timezone (4.3.5 to 4.3.8). */
export function hotelLocalClock(timeZone: string, now: Date): { date: string; hour: number } {
  const date = todayIn(timeZone, now);
  const hourText = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = Number(hourText) % 24;
  return { date, hour };
}

/**
 * Returns which M15 balance reminder milestone is due at 09:00 hotel time (4.3.5, 4.3.6, T-77).
 * Sends once 3 days before due date and once on the due date.
 */
export function balanceReminderMilestone(input: {
  dueDate: string;
  hotelDate: string;
  hotelHour: number;
  reminder3dSentAt: Date | null;
  reminderDueSentAt: Date | null;
}): '3d' | 'due' | null {
  if (input.hotelHour !== 9) return null;
  if (input.dueDate === addDays(input.hotelDate, 3) && input.reminder3dSentAt === null) return '3d';
  if (input.dueDate === input.hotelDate && input.reminderDueSentAt === null) return 'due';
  return null;
}

/**
 * True when an unpaid part is past its due date and it is at least 10:00 hotel time on a later day (4.3.8, T-77).
 */
export function isOverdueBalanceAlertDue(input: {
  dueDate: string;
  hotelDate: string;
  hotelHour: number;
  overdueAlertSentAt: Date | null;
}): boolean {
  if (input.overdueAlertSentAt !== null) return false;
  if (input.hotelDate <= input.dueDate) return false;
  return input.hotelHour >= 10;
}

/** Formats gateway invoice number: REF-P1, REF-P1-R2 .. REF-P1-R5 (A07). */
export function formatInvoiceNumber(reference: string, partSequence: number, attemptNumber: number): string {
  const base = `${reference}-P${partSequence}`;
  return attemptNumber <= 1 ? base : `${base}-R${attemptNumber}`;
}

/** Formats sequential receipt number: PREFIX-RCP-YYYY-00001 (3.5.14, 3.5.24). */
export function formatReceiptNumber(prefix: string, year: number, sequence: number): string {
  return `${prefix}-RCP-${year}-${String(sequence).padStart(5, '0')}`;
}

/** Shows only the first letter and domain of an email address, e.g. a***@example.com (3.5.25, T-49). */
export function maskEmail(email: string | null | undefined): string {
  const cleaned = email?.trim().toLowerCase() ?? '';
  const at = cleaned.indexOf('@');
  if (at <= 0 || at === cleaned.length - 1) return '';
  return `${cleaned[0]}***${cleaned.slice(at)}`;
}

/** Returns only the last 4 characters of a secret key for display (7.4.2, T-159). */
export function maskSecretHint(secret: string): string {
  const trimmed = secret.trim();
  return trimmed.length >= 4 ? trimmed.slice(-4) : '';
}

/** Returns when the next status poll is due after link expiry (5m, 30m, 6h -> 3.5.22, T-48). */
export function nextStatusCheckDueAt(expiresAt: Date, checksDone: number): Date | null {
  const offsetMin = PAYMENT_STATUS_CHECK_OFFSETS_MINUTES[checksDone];
  if (offsetMin === undefined) return null;
  return new Date(expiresAt.getTime() + offsetMin * 60 * 1000);
}

/** Result page polling interval: every 3s for 2 minutes, then every 15s (3.5.23). */
export function resultPollIntervalMs(elapsedMs: number): number {
  return elapsedMs < BALANCE_POLL_MAX_MS ? BALANCE_POLL_INTERVAL_MS : 15_000;
}
