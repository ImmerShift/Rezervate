'use client';

// Accessible guest date selector: 2 months on desktop, 1 on phone, with closed dates, min stay and nightly prices
// (3.1.5 to 3.1.9, 3.1.13 to 3.1.15). Mounted conditionally while open so initial state and fetches stay clean.
import {
  addDays,
  BOOKING_MAX_DAYS_AHEAD,
  BOOKING_MAX_NIGHTS,
  type CalendarDay,
  canSelectDeparture,
  nightCount,
  weekdayOf,
} from '@rezervate/domain';
import { fill, formatEstimate, formatNightCell, formatRupiah, type Language, messages } from '@rezervate/i18n';
import { Button, Icon, NO_ANSWER_AFTER_MS, Note, WAIT_SIGN_AFTER_MS } from '@rezervate/ui';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { GuestCurrency } from './load-hotel.ts';

interface Props {
  onClose: () => void;
  onApply: (checkIn: string, checkOut: string) => void;
  today: string;
  initialCheckIn: string;
  initialCheckOut: string;
  language: Language;
  rate: GuestCurrency | null;
  slug?: string | undefined;
}

const monthStartOf = (date: string) => `${date.slice(0, 7)}-01`;

function shiftMonth(monthStart: string, delta: number): string {
  const [year = 2027, month = 1] = monthStart.split('-').map(Number);
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-01`;
}

function monthDays(monthStart: string): (string | null)[] {
  const [year = 2027, month = 1] = monthStart.split('-').map(Number);
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leading = weekdayOf(monthStart) - 1;
  const cells: (string | null)[] = Array.from({ length: leading }, () => null);
  const prefix = monthStart.slice(0, 8);
  for (let day = 1; day <= count; day += 1) {
    cells.push(`${prefix}${String(day).padStart(2, '0')}`);
  }
  return cells;
}

export function formatShortDate(iso: string, language: Language): string {
  if (!iso) return '';
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatMonthTitle(monthStart: string, language: Language): string {
  return new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${monthStart}T00:00:00Z`));
}

function weekdayLabels(language: Language): string[] {
  const formatter = new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  // 2027-02-01 is a Monday.
  return Array.from({ length: 7 }, (_, offset) =>
    formatter.format(new Date(`${addDays('2027-02-01', offset)}T00:00:00Z`)),
  );
}

export function DateSelector({
  onClose,
  onApply,
  today,
  initialCheckIn,
  initialCheckOut,
  language,
  rate,
  slug,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const words = messages(language);
  const text = words.guest;

  const minMonth = monthStartOf(today);
  const maxArrival = addDays(today, BOOKING_MAX_DAYS_AHEAD);
  const maxArrivalMonth = monthStartOf(maxArrival);
  const maxDepartureMonth = monthStartOf(addDays(maxArrival, BOOKING_MAX_NIGHTS));

  // Drop expired or out-of-window saved dates so returning guests cannot confirm stale stays.
  const hasValidInitial = Boolean(
    initialCheckIn &&
      initialCheckIn >= today &&
      initialCheckIn <= maxArrival &&
      initialCheckOut &&
      initialCheckOut > initialCheckIn,
  );
  const [draftIn, setDraftIn] = useState(() => (hasValidInitial ? initialCheckIn : ''));
  const [draftOut, setDraftOut] = useState(() => (hasValidInitial ? initialCheckOut : ''));
  const [startMonth, setStartMonth] = useState(() => {
    if (!hasValidInitial) return minMonth;
    const target = monthStartOf(initialCheckIn);
    if (target < minMonth) return minMonth;
    if (target > maxArrivalMonth) return maxArrivalMonth;
    return target;
  });
  const [daysByDate, setDaysByDate] = useState<Map<string, CalendarDay>>(() => new Map());
  const [failed, setFailed] = useState(false);
  const [showWait, setShowWait] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  // Load 2 months of availability and lowest nightly prices from A18 (3.1.13 to 3.1.15).
  const loadKey = `${startMonth}:${slug ?? ''}:${retryCount}`;
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => setShowWait(true), WAIT_SIGN_AFTER_MS);
    const timeout = setTimeout(() => controller.abort(), NO_ANSWER_AFTER_MS);
    const [from = startMonth] = loadKey.split(':');
    const query = new URLSearchParams({ from, months: '2' });
    if (slug) query.set('hotel', slug);

    fetch(`/api/public/calendar?${query.toString()}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Calendar failed: ${response.status}`);
        const body = (await response.json()) as { days: CalendarDay[] };
        if (cancelled) return;
        setFailed(false);
        setDaysByDate((prev) => {
          const next = new Map(prev);
          for (const day of body.days) next.set(day.date, day);
          return next;
        });
      })
      .catch(() => {
        if (cancelled) return;
        // 3.1.15 / T-68: if prices fail to load, keep dates selectable without prices.
        setFailed(true);
      })
      .finally(() => {
        if (cancelled) return;
        clearTimeout(timer);
        clearTimeout(timeout);
        setShowWait(false);
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [loadKey, startMonth, slug]);

  const months = useMemo(() => [startMonth, shiftMonth(startMonth, 1)], [startMonth]);
  const headers = useMemo(() => weekdayLabels(language), [language]);
  const pickingDeparture = Boolean(draftIn && !draftOut);
  const arrivalInfo = draftIn ? daysByDate.get(draftIn) : undefined;
  const nights = draftIn && draftOut ? nightCount(draftIn, draftOut) : 0;

  const handleDayPress = useCallback(
    (date: string) => {
      if (!pickingDeparture) {
        setDraftIn(date);
        setDraftOut('');
        return;
      }
      if (date <= draftIn) {
        setDraftIn(date);
        setDraftOut('');
        return;
      }
      if (canSelectDeparture(daysByDate, draftIn, date, failed)) {
        setDraftOut(date);
      }
    },
    [pickingDeparture, draftIn, daysByDate, failed],
  );

  const canGoPrev = startMonth > minMonth;
  // Allow flipping up to day 540 + 90 while picking departure so phone and desktop stays near day 540 can finish.
  const lastAllowedMonth = pickingDeparture ? maxDepartureMonth : maxArrivalMonth;
  const canGoNext = shiftMonth(startMonth, 1) <= lastAllowedMonth;
  const nightsText = nights === 1 ? text.nightsOne : fill(text.nightsMany, { count: nights });

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[92dvh] w-[min(48rem,calc(100%-1rem))] rounded-lg bg-surface text-ink shadow-floating"
    >
      <div className="flex max-h-[92dvh] flex-col gap-3 overflow-y-auto p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-section font-bold">
            {text.dateSelector}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={words.frame.close}
            className="inline-flex size-11 items-center justify-center rounded-md hover:bg-info-soft"
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            kind="second"
            type="button"
            disabled={!canGoPrev}
            onClick={() => setStartMonth((current) => shiftMonth(current, -1))}
          >
            {text.previousMonth}
          </Button>
          <span className="text-small text-muted">
            {failed ? '' : fill(text.pricesNote, { currency: rate ? rate.code : 'IDR' })}
          </span>
          <Button
            kind="second"
            type="button"
            disabled={!canGoNext}
            onClick={() => setStartMonth((current) => shiftMonth(current, 1))}
          >
            {text.nextMonth}
          </Button>
        </div>

        {showWait && (
          <p role="status" className="text-small text-muted">
            {words.states.loading}...
          </p>
        )}

        {failed && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-warning-soft p-3 text-body text-warning"
          >
            <span>{text.pricesFailed}</span>
            <Button kind="second" type="button" onClick={() => setRetryCount((count) => count + 1)}>
              {words.states.tryAgain}
            </Button>
          </div>
        )}

        {rate && <p className="text-small text-muted">{fill(text.estimateNotice, { currency: rate.code })}</p>}

        {/* 3.1.6 / T-04: show minimum stay for the selected arrival date before the guest selects departure. */}
        {pickingDeparture && arrivalInfo?.min_nights && arrivalInfo.min_nights > 1 && (
          <Note>{fill(text.minStay, { nights: arrivalInfo.min_nights })}</Note>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {months.map((monthStart, index) => (
            <section key={monthStart} className={index === 1 ? 'hidden md:block' : 'block'}>
              <h3 className="mb-2 text-center text-body font-bold">{formatMonthTitle(monthStart, language)}</h3>
              <div className="grid grid-cols-7 gap-0.5 text-center text-small font-semibold text-muted">
                {headers.map((label) => (
                  <div key={label} className="py-1">
                    {label}
                  </div>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-0.5">
                {monthDays(monthStart).map((date, cellIndex) => {
                  if (!date) return <div key={`${monthStart}-pad-${String(cellIndex)}`} aria-hidden="true" />;
                  const info = daysByDate.get(date);
                  const inArrivalWindow = date >= today && date <= maxArrival;
                  const canArrive = failed ? inArrivalWindow : Boolean(inArrivalWindow && info?.can_arrive);
                  const soldOut = failed ? !inArrivalWindow : Boolean(!inArrivalWindow || info?.sold_out);

                  const isStart = date === draftIn;
                  const isEnd = date === draftOut;
                  const inStay = Boolean(draftIn && draftOut && date > draftIn && date < draftOut);

                  let selectable: boolean;
                  if (pickingDeparture) {
                    selectable =
                      date > draftIn
                        ? (failed || Boolean(info)) && canSelectDeparture(daysByDate, draftIn, date, failed)
                        : date < draftIn && canArrive;
                  } else {
                    selectable = canArrive;
                  }

                  // 3.1.13: show nightly price only on selectable dates (and already-selected stay nights).
                  const showPrice = !failed && Boolean(info) && !info?.sold_out && (selectable || isStart || inStay);
                  const price = showPrice ? (info?.lowest_price_idr ?? null) : null;
                  const fullPrice =
                    price !== null
                      ? rate
                        ? formatEstimate(price, rate.code, rate.idr_per_unit)
                        : formatRupiah(price)
                      : null;
                  const compactPrice = price !== null ? formatNightCell(price, rate) : null;
                  const dayNumber = Number(date.slice(8));
                  const label = fullPrice
                    ? `${formatShortDate(date, language)}, ${fullPrice}`
                    : !selectable && !isStart && !isEnd
                      ? `${formatShortDate(date, language)}, ${text.soldOut}`
                      : formatShortDate(date, language);

                  const stateClass =
                    isStart || isEnd
                      ? 'bg-action font-bold text-on-action'
                      : inStay
                        ? 'bg-info-soft font-semibold text-ink'
                        : selectable
                          ? 'bg-surface text-ink hover:bg-info-soft'
                          : 'bg-surface text-muted opacity-55';

                  return (
                    <button
                      key={date}
                      type="button"
                      disabled={!selectable}
                      aria-label={label}
                      aria-pressed={isStart || isEnd}
                      title={fullPrice ?? (!selectable && !isStart && !isEnd ? text.soldOut : undefined)}
                      onClick={() => handleDayPress(date)}
                      className={`flex min-h-11 flex-col items-center justify-center overflow-hidden rounded-sm px-0.5 py-1 text-center ${stateClass}`}
                    >
                      <span
                        className={`text-body leading-none tabular-nums ${soldOut && !selectable ? 'line-through' : ''}`}
                      >
                        {dayNumber}
                      </span>
                      {compactPrice && (
                        <span
                          className={`mt-0.5 max-w-full truncate text-small leading-none tabular-nums ${isStart || isEnd ? 'text-on-action' : 'text-muted'}`}
                        >
                          {compactPrice}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-3">
          <p className="text-body font-semibold">
            {draftIn && draftOut
              ? fill(text.staySummary, {
                  arrival: formatShortDate(draftIn, language),
                  departure: formatShortDate(draftOut, language),
                  nights: nightsText,
                })
              : draftIn
                ? text.selectDeparture
                : text.selectArrival}
          </p>
          <div className="flex flex-wrap gap-2">
            {(draftIn || draftOut) && (
              <Button
                kind="second"
                type="button"
                onClick={() => {
                  setDraftIn('');
                  setDraftOut('');
                  if (startMonth > maxArrivalMonth) setStartMonth(maxArrivalMonth);
                }}
              >
                {text.clearDates}
              </Button>
            )}
            <Button
              kind="main"
              type="button"
              disabled={!draftIn || !draftOut}
              onClick={() => {
                if (draftIn && draftOut) onApply(draftIn, draftOut);
              }}
            >
              {text.done}
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
