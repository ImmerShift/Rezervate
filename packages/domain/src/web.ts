// The own web address of a business, the guest texts and how long guest data stays (7.5).

/** True for a name such as book.yourhotel.com. An address under our own domain is never a custom address. */
export function isCustomDomain(value: string, baseDomain: string): boolean {
  if (value.length > 253 || value === baseDomain || value.endsWith(`.${baseDomain}`)) return false;
  return /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(value);
}

/** The start of booking numbers (7.5.6). */
export const BOOKING_PREFIX = /^[A-Z]{2,6}$/;

export const ID_PHOTO_KEEP_DAYS = { least: 0, most: 365, standard: 30 };
export const GUEST_DATA_KEEP_MONTHS = { least: 12, most: 120, standard: 60 };

export function keepTimes(settings: Record<string, unknown>) {
  return {
    id_photo_keep_days: (settings.id_photo_keep_days as number | undefined) ?? ID_PHOTO_KEEP_DAYS.standard,
    guest_data_keep_months: (settings.guest_data_keep_months as number | undefined) ?? GUEST_DATA_KEEP_MONTHS.standard,
  };
}

export const TEXT_KINDS = ['terms', 'refund', 'privacy'] as const;
export type TextKind = (typeof TEXT_KINDS)[number];
