// What the 3 views of the prices share.
import { fill, type messages } from '@rezervate/i18n';

export type Words = ReturnType<typeof messages>;

/** A date such as "Fri, 12 Mar". */
export const dayShown = (language: string, more: Intl.DateTimeFormatOptions = {}) => {
  const format = new Intl.DateTimeFormat(language, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
    ...more,
  });
  return (date: string) => format.format(new Date(`${date}T00:00:00Z`));
};

/** 1 is Monday. 1 January 2024 was a Monday. */
export const dayName = (language: string, weekday: number): string =>
  new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2024, 0, weekday));

/** A rupiah amount without "Rp", for narrow cells. The server calculates each price. */
export const amountShown = (amount: number) => amount.toLocaleString('en-US');

export interface GridNight {
  date: string;
  price_idr: number;
  source: 'date' | 'season' | 'base';
  season_name: string | null;
  min_nights: number;
  closed_to_arrival: boolean;
  closed_to_departure: boolean;
  stop_sell: boolean;
  used_by: 'hold' | 'booking' | 'block' | null;
  reason: string | null;
  note: string | null;
}

export interface GridData {
  today: string;
  from: string;
  loaded_at: string;
  rooms: { id: number; name: string; type: string; nights: GridNight[] }[];
}

/** The words for the limits and the use of a night. */
export function tagsOf(night: GridNight, words: Words): string[] {
  const text = words.prices.tags;
  const reasons = words.rooms.closed.reasons;
  const used =
    night.used_by === 'block'
      ? `${text.block}: ${reasons[night.reason as keyof typeof reasons] ?? ''}`
      : night.used_by && text[night.used_by];
  return [
    used,
    night.stop_sell && text.stopSale,
    night.closed_to_arrival && text.noArrival,
    night.closed_to_departure && text.noDeparture,
    night.min_nights > 1 && fill(text.min, { count: night.min_nights }),
    night.note,
  ].filter((tag): tag is string => Boolean(tag));
}
