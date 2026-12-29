// Pure payment rules: link lifetime, invoice/receipt formatting, email/key masking and poll schedules (3.5, 7.4).

export const PAYMENT_LINK_MINUTES = 30;
export const MIN_HOLD_FOR_LINK_MINUTES = 2;
export const MAX_PAYMENT_LINKS_PER_PART = 5;
export const PAYMENT_REMINDER_AFTER_MINUTES = 3;
export const PAYMENT_STATUS_CHECK_OFFSETS_MINUTES = [5, 30, 360] as const;
export const WEBHOOK_MAX_CLOCK_DRIFT_SECONDS = 300;
export const GATEWAY_TIMEOUT_MS = 10_000;

/**
 * Computes when a new payment link expires (3.5.3, 3.5.4, T-36).
 * Returns null when a hold has less than 2 minutes left.
 */
export function paymentLinkExpiry(holdExpiresAt: Date | null, now: Date): Date | null {
  const maxEnd = new Date(now.getTime() + PAYMENT_LINK_MINUTES * 60 * 1000);
  if (!holdExpiresAt) return maxEnd;
  const remainingMs = holdExpiresAt.getTime() - now.getTime();
  if (remainingMs < MIN_HOLD_FOR_LINK_MINUTES * 60 * 1000) return null;
  return holdExpiresAt.getTime() < maxEnd.getTime() ? holdExpiresAt : maxEnd;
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
  return elapsedMs < 120_000 ? 3_000 : 15_000;
}
