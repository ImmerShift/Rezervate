// Shared display formatters for guest search results and room details (3.1.11, 3.2.4 to 3.2.14).
import { formatEstimate, formatRupiah, type Language, messages } from '@rezervate/i18n';
import type { GuestCurrency } from './load-hotel.ts';

/** Formats a Rupiah amount in IDR or the guest's selected estimate currency (3.1.11). */
export function formatGuestPrice(amountIdr: number, currency: string, currencies: readonly GuestCurrency[]): string {
  if (currency !== 'IDR') {
    const rate = currencies.find((item) => item.code === currency);
    if (rate && rate.idr_per_unit > 0) return formatEstimate(amountIdr, currency, rate.idr_per_unit);
  }
  return formatRupiah(amountIdr);
}

/** Formats YYYY-MM-DD as a full readable date in UTC so local time zones never shift the day. */
export function formatLongDate(iso: string, language: Language): string {
  const [y = 2000, m = 1, d = 1] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Builds a clean https://wa.me/<digits> URL from a hotel's WhatsApp number, or null if absent. */
export function whatsappHref(whatsapp: string | null): string | null {
  if (!whatsapp) return null;
  const digits = whatsapp.replace(/\D/g, '');
  return digits.length >= 6 ? `https://wa.me/${digits}` : null;
}

/** Maps an API unavailable_reason code to its guest-facing translated message (3.11). */
export function unavailableText(code: string | null, language: Language): string {
  const reasons = messages(language).guest.reasons;
  if (code && code in reasons) return reasons[code as keyof typeof reasons];
  return reasons.NO_ROOMS;
}

/** Maps a meals_included code to its translated label (3.2.14). */
export function mealsLabel(meals: string, language: Language): string {
  const labels = messages(language).guest.meals;
  if (meals in labels) return labels[meals as keyof typeof labels];
  return labels.none;
}
