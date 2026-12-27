// Reads the hotel of this web address on the server of the website, so the page arrives complete.
import type { TextKind } from '@rezervate/domain';
import { headers } from 'next/headers';

export interface GuestHotel {
  name: string;
  brand_color: string | null;
  font: string | null;
  logo_url: string | null;
  address: string;
  whatsapp: string | null;
  email: string | null;
  check_in_time: string;
  check_out_time: string;
  time_zone: string;
  takes_bookings: boolean;
}

/** Null when no hotel has this address. It throws when the server does not answer. */
export async function loadHotel(slug?: string): Promise<{ hotel: GuestHotel; language: 'en' | 'id' } | null> {
  const asked = await headers();
  const found = await ask<{ hotel: GuestHotel }>(
    slug ? `/public/hotel?hotel=${encodeURIComponent(slug)}` : '/public/hotel',
  );
  if (!found) return null;
  return { hotel: found.hotel, language: asked.get('accept-language')?.toLowerCase().startsWith('id') ? 'id' : 'en' };
}

/** A guest text of the hotel: the words of the owner, or the standard text. */
export function loadText(kind: TextKind, language: 'en' | 'id', slug?: string) {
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
