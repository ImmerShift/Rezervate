// Calendar dates as text, for example "2027-03-12". A night has the date of the day on which it starts.

const DAY_MS = 86_400_000;

/** The calendar date in the time zone of the hotel (3.8.3). */
export const todayIn = (timeZone: string, now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The number of nights from `from` to `to`, where `to` is the day of departure. */
export const nightCount = (from: string, to: string): number =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;

/** The same day and month, years later. 29 February becomes 28 February (6.4.12). */
export function addYears(date: string, years: number): string {
  const moved = `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;
  return moved.endsWith('-02-29') && addDays(`${moved.slice(0, 4)}-02-28`, 1).endsWith('-03-01')
    ? `${moved.slice(0, 4)}-02-28`
    : moved;
}

/** 1 is Monday and 7 is Sunday. */
export const weekdayOf = (date: string): number => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

export const nightsBetween = (from: string, to: string): string[] =>
  Array.from({ length: Math.max(0, nightCount(from, to)) }, (_, index) => addDays(from, index));
