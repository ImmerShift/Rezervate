// Reads the hotel of this web address on the server of the website, so the page arrives complete.
import type { TextKind } from '@rezervate/domain';
import { type Language, toLanguage } from '@rezervate/i18n';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { GUEST_LANG_COOKIE } from './search-state.ts';

export interface GuestPhoto {
  id: number;
  url_400: string;
  url_800: string;
  alt_text: string;
}

export interface GuestHotel {
  name: string;
  brand_color: string | null;
  font: string | null;
  logo_url: string | null;
  photo: GuestPhoto | null;
  address: string;
  whatsapp: string | null;
  email: string | null;
  check_in_time: string;
  check_out_time: string;
  time_zone: string;
  today: string;
  takes_bookings: boolean;
}

export interface GuestCurrency {
  code: string;
  idr_per_unit: number;
  fetched_at: string | null;
}

export interface GuestLimits {
  max_nights: number;
  max_rooms: number;
  max_days_ahead: number;
  free_child_max_age: number;
  adult_from_age: number;
  infant_below_age: number;
}

export interface GuestHotelData {
  hotel: GuestHotel;
  languages: Language[];
  currencies: GuestCurrency[];
  limits: GuestLimits;
  privacy_notice: string;
  turnstile_site_key: string | null;
  google_client_id: string | null;
  payment_test_mode: boolean;
}

/** Picks the guest language from the saved cookie first, then the browser Accept-Language header. */
async function guestLanguage(): Promise<Language> {
  const saved = (await cookies()).get(GUEST_LANG_COOKIE)?.value;
  if (saved) return toLanguage(saved);
  const accept = (await headers()).get('accept-language')?.toLowerCase() ?? '';
  return accept.startsWith('id') ? 'id' : 'en';
}

/** Null when no hotel has this address. Cached per request so generateMetadata and the page share 1 fetch. */
export const loadHotel = cache(
  async (slug?: string): Promise<{ data: GuestHotelData; hotel: GuestHotel; language: Language } | null> => {
    const language = await guestLanguage();
    const query = new URLSearchParams({ locale: language });
    if (slug) query.set('hotel', slug);
    const found = await ask<GuestHotelData>(`/public/hotel?${query.toString()}`);
    if (!found) return null;
    return { data: found, hotel: found.hotel, language };
  },
);

/** A guest text of the hotel: the words of the owner, or the standard text. */
export function loadText(kind: TextKind, language: Language, slug?: string) {
  const hotel = slug ? `&hotel=${encodeURIComponent(slug)}` : '';
  return ask<{ body: string; version: string }>(`/public/texts/${kind}?locale=${language}${hotel}`);
}

async function ask<T>(path: string): Promise<T | null> {
  const asked = await headers();
  const answer = await fetch(`${process.env.API_URL ?? 'http://127.0.0.1:3001'}${path}`, {
    // The server finds the business from the address that the guest typed.
    headers: { 'x-forwarded-host': asked.get('x-forwarded-host') ?? asked.get('host') ?? '' },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error(`The hotel did not load: ${answer.status}`);
  return (await answer.json()) as T;
}
