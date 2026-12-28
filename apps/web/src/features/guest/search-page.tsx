'use client';

// Guest search page (3.1.1 to 3.1.15): brand header, responsive hotel photo, date selector, guests, voucher and contact.
import { fill, type Language, messages } from '@rezervate/i18n';
import { Button, Card, Icon, SelectField, TextField } from '@rezervate/ui';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DateSelector, formatShortDate } from './date-selector.tsx';
import { CurrencyEstimateNotice, GuestHeaderControls } from './guest-controls.tsx';
import type { GuestHotelData } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import {
  defaultSearchState,
  type GuestSearchState,
  readSearchState,
  resizeChildAges,
  type SearchError,
  saveGuestLanguageCookie,
  storageKey,
  toSearchQuery,
  validateSearch,
} from './search-state.ts';

interface Props {
  data: GuestHotelData;
  initialLanguage: Language;
  slug?: string | undefined;
}

const ADULTS = Array.from({ length: 30 }, (_, index) => index + 1);
const CHILDREN = Array.from({ length: 11 }, (_, index) => index);
const CHILD_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const AGES = Array.from({ length: 18 }, (_, index) => index);

export function GuestSearchPage({ data, initialLanguage, slug }: Props) {
  const router = useRouter();
  const { hotel, currencies, languages, limits } = data;

  const [state, setState] = useState<GuestSearchState>(() => defaultSearchState(initialLanguage));
  const [hydrated, setHydrated] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [error, setError] = useState<SearchError | null>(null);

  // Restore saved dates, guests, voucher, currency and language after reload (3.1.9, 3.1.10).
  useEffect(() => {
    const restored = readSearchState(
      window.localStorage.getItem(storageKey(slug)),
      defaultSearchState(initialLanguage),
      currencies.map((item) => item.code),
      limits.max_rooms,
    );
    setState(restored);
    setHydrated(true);
    // Keep cookie aligned so server-rendered text pages (/terms, /privacy, /refund) match.
    saveGuestLanguageCookie(restored.language);
  }, [slug, initialLanguage, limits.max_rooms, currencies]);

  const update = (patch: Partial<GuestSearchState>) => {
    setError(null);
    setState((current) => {
      const next = { ...current, ...patch };
      if (hydrated) {
        window.localStorage.setItem(storageKey(slug), JSON.stringify(next));
      }
      if (patch.language) saveGuestLanguageCookie(patch.language);
      return next;
    });
  };

  const text = messages(state.language).guest;
  const activeRate = currencies.find((item) => item.code === state.currency) ?? null;
  const roomOptions = Array.from({ length: limits.max_rooms }, (_, index) => index + 1);
  const phone = hotel.whatsapp?.replace('+', '');

  const dateErrorText =
    error?.field === 'dates'
      ? {
          DATES_REQUIRED: text.datesRequired,
          DATE_OUT_OF_RANGE: text.dateOutOfRange,
          STAY_TOO_LONG: text.stayTooLong,
        }[error.code]
      : undefined;

  const adultsErrorText = error?.field === 'adults' ? text.tooFewAdults : undefined;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = validateSearch(state, hotel.today);
    if (problem) {
      setError(problem);
      return;
    }
    window.localStorage.setItem(storageKey(slug), JSON.stringify(state));
    router.push(`/search?${toSearchQuery(state, slug)}`);
  };

  return (
    <GuestPage
      hotel={hotel}
      language={state.language}
      slug={slug}
      headerAction={
        <GuestHeaderControls
          language={state.language}
          languages={languages}
          currency={state.currency}
          currencies={currencies}
          onLanguageChange={(language) => update({ language })}
          onCurrencyChange={(currency) => update({ currency })}
        />
      }
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4 py-2 sm:py-4">
        <CurrencyEstimateNotice language={state.language} currency={state.currency} />

        {/* 3.1.12 / T-08: < 768px loads the 400px copy; >= 768px loads the 800px copy. */}
        {hotel.photo && (
          <picture className="block overflow-hidden rounded-lg border border-outline bg-surface">
            <source media="(min-width: 768px)" srcSet={hotel.photo.url_800} />
            <img
              src={hotel.photo.url_400}
              alt={hotel.photo.alt_text}
              className="aspect-[16/9] max-h-80 w-full object-cover"
            />
          </picture>
        )}

        <Card title={text.searchTitle}>
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <span className="text-small font-semibold">{text.arrival}</span>
                  <button
                    type="button"
                    onClick={() => setCalendarOpen(true)}
                    aria-invalid={dateErrorText ? true : undefined}
                    className={`flex min-h-11 w-full items-center justify-between rounded-md border bg-surface px-3 text-left text-body ${dateErrorText ? 'border-error' : 'border-muted'} ${state.checkIn ? 'font-semibold text-ink' : 'text-muted'}`}
                  >
                    <span>{state.checkIn ? formatShortDate(state.checkIn, state.language) : text.selectDate}</span>
                  </button>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-small font-semibold">{text.departure}</span>
                  <button
                    type="button"
                    onClick={() => setCalendarOpen(true)}
                    aria-invalid={dateErrorText ? true : undefined}
                    className={`flex min-h-11 w-full items-center justify-between rounded-md border bg-surface px-3 text-left text-body ${dateErrorText ? 'border-error' : 'border-muted'} ${state.checkOut ? 'font-semibold text-ink' : 'text-muted'}`}
                  >
                    <span>{state.checkOut ? formatShortDate(state.checkOut, state.language) : text.selectDate}</span>
                  </button>
                </div>
              </div>
              {dateErrorText && (
                <p role="alert" className="flex items-start gap-1 text-small font-semibold text-error">
                  <Icon name="error" className="size-4 shrink-0" />
                  <span>{dateErrorText}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <SelectField
                label={text.adults}
                value={String(state.adults)}
                error={adultsErrorText}
                onChange={(event) => update({ adults: Number(event.target.value) })}
              >
                {ADULTS.map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label={text.children}
                value={String(state.childAges.length)}
                onChange={(event) =>
                  update({ childAges: resizeChildAges(state.childAges, Number(event.target.value)) })
                }
              >
                {CHILDREN.map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label={text.rooms}
                value={String(state.rooms)}
                onChange={(event) => update({ rooms: Number(event.target.value) })}
              >
                {roomOptions.map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </SelectField>
            </div>

            {state.childAges.length > 0 && (
              <div className="flex flex-col gap-2 rounded-md border border-outline bg-background p-3">
                <p className="text-small text-muted">{fill(text.freeChildNote, { age: limits.free_child_max_age })}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {CHILD_SLOTS.slice(0, state.childAges.length).map((slot) => (
                    <SelectField
                      key={slot}
                      label={fill(text.childAge, { number: slot })}
                      value={String(state.childAges[slot - 1] ?? 5)}
                      onChange={(event) => {
                        const next = [...state.childAges];
                        next[slot - 1] = Number(event.target.value);
                        update({ childAges: next });
                      }}
                    >
                      {AGES.map((option) => (
                        <option key={option} value={option}>
                          {option === 0 ? text.childAgeUnderOne : fill(text.childAgeYears, { age: option })}
                        </option>
                      ))}
                    </SelectField>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
              <TextField
                label={text.voucherCode}
                hint={text.voucherOptional}
                maxLength={40}
                autoCapitalize="characters"
                spellCheck={false}
                value={state.voucherCode}
                onChange={(event) => update({ voucherCode: event.target.value })}
              />
              <div className="flex flex-col sm:pb-6">
                <Button kind="main" type="submit" className="w-full">
                  {text.showRooms}
                </Button>
              </div>
            </div>
          </form>
        </Card>

        {(hotel.address || phone || hotel.email) && (
          <Card title={text.contactUs}>
            {hotel.address && <p className="text-body text-muted">{hotel.address}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {phone && (
                <a href={`https://wa.me/${phone}`} className="flex min-h-11 items-center font-semibold text-link">
                  WhatsApp {hotel.whatsapp}
                </a>
              )}
              {hotel.email && (
                <a
                  href={`mailto:${hotel.email}`}
                  className="flex min-h-11 items-center break-all font-semibold text-link"
                >
                  {hotel.email}
                </a>
              )}
            </div>
          </Card>
        )}
      </div>

      <DateSelector
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        onApply={(checkIn, checkOut) => {
          update({ checkIn, checkOut });
          setCalendarOpen(false);
        }}
        today={hotel.today}
        initialCheckIn={state.checkIn}
        initialCheckOut={state.checkOut}
        language={state.language}
        currency={state.currency}
        rate={activeRate}
        slug={slug}
      />
    </GuestPage>
  );
}
