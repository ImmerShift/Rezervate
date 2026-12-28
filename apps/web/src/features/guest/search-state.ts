// Persists and validates guest search inputs across reloads, pages and language changes (3.1.3 to 3.1.11).
import { BOOKING_MAX_ROOMS, searchDateFault } from '@rezervate/domain';
import { type Language, toLanguage } from '@rezervate/i18n';

export interface GuestSearchState {
  checkIn: string;
  checkOut: string;
  adults: number;
  childAges: number[];
  rooms: number;
  voucherCode: string;
  currency: string;
  language: Language;
}

export type SearchError =
  | { field: 'dates'; code: 'DATES_REQUIRED' | 'DATE_OUT_OF_RANGE' | 'STAY_TOO_LONG' }
  | { field: 'adults'; code: 'TOO_FEW_ADULTS' };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const GUEST_LANG_COOKIE = 'rzv_guest_lang';

export const storageKey = (slug?: string) => `rzv:guest:search:${slug || 'default'}`;

export const defaultSearchState = (language: Language): GuestSearchState => ({
  checkIn: '',
  checkOut: '',
  adults: 2,
  childAges: [],
  rooms: 1,
  voucherCode: '',
  currency: 'IDR',
  language,
});

const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

const cleanDate = (value: unknown) => (typeof value === 'string' && ISO_DATE.test(value) ? value : '');

const cleanAges = (value: unknown): number[] => {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 10).map((age) => clampInt(age, 0, 17, 5));
};

/** Reads and sanitizes persisted guest search state from JSON (3.1.9, 3.1.10). */
export function readSearchState(
  raw: string | null,
  fallback: GuestSearchState,
  allowedCurrencies: readonly string[],
  maxRooms = BOOKING_MAX_ROOMS,
): GuestSearchState {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const currency =
      typeof parsed.currency === 'string' && (parsed.currency === 'IDR' || allowedCurrencies.includes(parsed.currency))
        ? parsed.currency
        : fallback.currency;
    return {
      checkIn: cleanDate(parsed.checkIn),
      checkOut: cleanDate(parsed.checkOut),
      adults: clampInt(parsed.adults, 1, 30, fallback.adults),
      childAges: Array.isArray(parsed.childAges) ? cleanAges(parsed.childAges) : fallback.childAges,
      rooms: clampInt(parsed.rooms, 1, maxRooms, fallback.rooms),
      voucherCode:
        typeof parsed.voucherCode === 'string' ? parsed.voucherCode.trim().slice(0, 40) : fallback.voucherCode,
      currency,
      language: typeof parsed.language === 'string' ? toLanguage(parsed.language) : fallback.language,
    };
  } catch {
    return fallback;
  }
}

/** Validates search inputs before navigating to results (3.1.4, 3.1.8, 3.8.13). */
export function validateSearch(state: GuestSearchState, today: string): SearchError | null {
  if (!state.checkIn || !state.checkOut) return { field: 'dates', code: 'DATES_REQUIRED' };
  const fault = searchDateFault(today, state.checkIn, state.checkOut);
  if (fault === 'DATE_OUT_OF_RANGE') return { field: 'dates', code: 'DATE_OUT_OF_RANGE' };
  if (fault === 'STAY_TOO_LONG') return { field: 'dates', code: 'STAY_TOO_LONG' };
  if (fault === 'VALIDATION_FAILED') return { field: 'dates', code: 'DATES_REQUIRED' };
  if (state.adults < state.rooms) return { field: 'adults', code: 'TOO_FEW_ADULTS' };
  return null;
}

/** Builds query string for /search so shared links and reloads preserve all parameters (3.1.9). */
export function toSearchQuery(state: GuestSearchState, slug?: string): string {
  const params = new URLSearchParams();
  if (slug) params.set('hotel', slug);
  if (state.checkIn) params.set('check_in', state.checkIn);
  if (state.checkOut) params.set('check_out', state.checkOut);
  params.set('adults', String(state.adults));
  if (state.childAges.length) params.set('child_ages', state.childAges.join(','));
  params.set('rooms', String(state.rooms));
  const code = state.voucherCode.trim().toUpperCase();
  if (code) params.set('voucher_code', code);
  return params.toString();
}

/** Reads search parameters from URL searchParams, falling back to saved state. */
export function fromSearchParams(
  params: Record<string, string | string[] | undefined>,
  fallback: GuestSearchState,
  maxRooms = BOOKING_MAX_ROOMS,
): GuestSearchState {
  const one = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const rawAges = one('child_ages');
  const childAges = rawAges
    ? cleanAges(
        rawAges
          .split(',')
          .filter((part) => part !== '')
          .map(Number),
      )
    : fallback.childAges;
  return {
    ...fallback,
    checkIn: cleanDate(one('check_in')) || fallback.checkIn,
    checkOut: cleanDate(one('check_out')) || fallback.checkOut,
    adults: clampInt(one('adults'), 1, 30, fallback.adults),
    childAges,
    rooms: clampInt(one('rooms'), 1, maxRooms, fallback.rooms),
    voucherCode: (one('voucher_code') ?? fallback.voucherCode).trim().slice(0, 40),
  };
}

/** Adjusts the child age list when the number of children changes, keeping existing ages. */
export function resizeChildAges(current: readonly number[], nextCount: number): number[] {
  const count = Math.max(0, Math.min(10, nextCount));
  if (count <= current.length) return current.slice(0, count);
  return [...current, ...Array.from({ length: count - current.length }, () => 5)];
}

/** Saves the chosen guest language in a cookie so server-rendered guest pages match on reload (3.1.10). */
export function saveGuestLanguageCookie(language: Language): void {
  const store = (
    window as Window & {
      cookieStore?: {
        set: (options: {
          name: string;
          value: string;
          path: string;
          expires: number;
          sameSite: 'lax';
        }) => Promise<void>;
      };
    }
  ).cookieStore;
  if (store) {
    void store.set({
      name: GUEST_LANG_COOKIE,
      value: language,
      path: '/',
      expires: Date.now() + 365 * 24 * 60 * 60 * 1000,
      sameSite: 'lax',
    });
    return;
  }
  // biome-ignore lint/suspicious/noDocumentCookie: fallback for browsers without Cookie Store API.
  document.cookie = `${GUEST_LANG_COOKIE}=${language}; path=/; max-age=31536000; samesite=lax`;
}
