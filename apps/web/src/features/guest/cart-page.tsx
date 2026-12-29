'use client';

// Guest cart page (Step 1 of 3: 3.3.1 to 3.3.8, T-15 to T-18).
import { nightCount } from '@rezervate/domain';
import { fill, type Language, messages } from '@rezervate/i18n';
import { Button, buttonClass, Card, Failed, Loading, Note, StatusLabel, TextField } from '@rezervate/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookingSteps,
  bookingErrorMessage,
  type GuestQuoteData,
  PriceBreakdown,
  type QuoteAvailableExtra,
} from './booking-parts.tsx';
import { formatShortDate } from './date-selector.tsx';
import { CurrencyEstimateNotice, GuestHeaderControls } from './guest-controls.tsx';
import { formatGuestPrice, mealsLabel } from './guest-format.ts';
import type { GuestHotelData } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import { toSearchQuery } from './search-state.ts';
import { useGuestCart } from './use-guest-cart.ts';
import { useGuestSearch } from './use-guest-search.ts';

interface Props {
  data: GuestHotelData;
  initialLanguage: Language;
  params: Record<string, string | string[] | undefined>;
  slug?: string | undefined;
}

export function GuestCartPage({ data, initialLanguage, params, slug }: Props) {
  const { hotel, currencies, languages, limits } = data;
  const { state, update } = useGuestSearch({
    initialLanguage,
    currencies,
    maxRooms: limits.max_rooms,
    today: hotel.today,
    slug,
    urlParams: params,
  });
  const { cart, hydrated, removeRoom, setExtra } = useGuestCart(slug, limits.max_rooms);

  const text = messages(state.language).guest;
  const stateWords = {
    loading: text.loadingRooms,
    noAnswer: text.loadTimeout,
    failed: text.loadError,
    tryAgain: text.tryAgain,
  };

  const nights = state.checkIn && state.checkOut ? nightCount(state.checkIn, state.checkOut) : 0;
  const hasDates = Boolean(state.checkIn && state.checkOut && nights > 0);
  const nightsText = nights === 1 ? text.nightsOne : fill(text.nightsMany, { count: nights });
  const queryString = toSearchQuery(state, slug);
  const searchHref = slug ? `/?hotel=${encodeURIComponent(slug)}` : '/';
  const resultsHref = hasDates ? `/search?${queryString}` : searchHref;
  const detailsHref = `/details?${queryString}`;

  const [voucherInput, setVoucherInput] = useState(state.voucherCode);
  const [quote, setQuote] = useState<GuestQuoteData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setVoucherInput(state.voucherCode);
  }, [state.voucherCode]);

  const roomsPayload = JSON.stringify(
    cart.rooms.map((room) => ({ offer_id: room.offer_id, rate_plan_id: room.rate_plan_id })),
  );
  const extrasPayload = JSON.stringify(cart.extras);
  const childAgesPayload = JSON.stringify(state.childAges);

  const loadQuote = useCallback(() => {
    abortRef.current?.abort();
    if (!hydrated || !hasDates || cart.rooms.length === 0) {
      setQuote(null);
      setErrorText(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setErrorText(null);

    const rooms = JSON.parse(roomsPayload) as { offer_id: string; rate_plan_id: number }[];
    const extras = JSON.parse(extrasPayload) as { addon_id: number; quantity: number }[];
    const childAges = JSON.parse(childAgesPayload) as number[];

    fetch('/api/public/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
      body: JSON.stringify({
        ...(slug ? { hotel: slug } : {}),
        check_in: state.checkIn,
        check_out: state.checkOut,
        adults: state.adults,
        child_ages: childAges,
        rooms,
        extras,
        ...(state.voucherCode ? { voucher_code: state.voucherCode } : {}),
        pay_full: cart.payFull,
        locale: state.language,
      }),
    })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as (GuestQuoteData & { code?: string }) | null;
        if (response.ok && body) {
          setQuote(body);
          setLoading(false);
          return;
        }
        setQuote(null);
        setErrorText(bookingErrorMessage(body?.code, state.language));
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErrorText(text.loadError);
          setLoading(false);
        }
      });
  }, [
    hydrated,
    hasDates,
    cart.rooms.length,
    cart.payFull,
    roomsPayload,
    extrasPayload,
    childAgesPayload,
    slug,
    state.checkIn,
    state.checkOut,
    state.adults,
    state.voucherCode,
    state.language,
    text.loadError,
  ]);

  useEffect(() => {
    loadQuote();
    return () => abortRef.current?.abort();
  }, [loadQuote]);

  const priceOf = (idr: number) => formatGuestPrice(idr, state.currency, currencies);

  function extraModeLabel(extra: QuoteAvailableExtra): string {
    const price = priceOf(extra.unit_price_idr);
    if (extra.pricing_mode === 'per_night') return fill(text.extraPerNight, { price });
    if (extra.pricing_mode === 'per_guest') return fill(text.extraPerGuest, { price });
    return fill(text.extraPerStay, { price });
  }

  function applyVoucher(event: React.FormEvent) {
    event.preventDefault();
    update({ voucherCode: voucherInput.trim().toUpperCase() });
  }

  return (
    <GuestPage
      hotel={hotel}
      language={state.language}
      slug={slug}
      paymentTestMode={data.payment_test_mode}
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
        <BookingSteps step={1} language={state.language} />

        <CurrencyEstimateNotice language={state.language} currency={state.currency} />

        {!hydrated ? (
          <Loading words={stateWords} onRetry={loadQuote} />
        ) : cart.rooms.length === 0 || !hasDates ? (
          <Card title={text.cartTitle}>
            <div className="flex flex-col items-start gap-3">
              <p>{!hasDates ? text.selectDatesFirst : text.cartEmpty}</p>
              <a href={resultsHref} className={buttonClass('main')}>
                {hasDates ? text.backToResults : text.backToSearch}
              </a>
            </div>
          </Card>
        ) : (
          <>
            <Card
              title={text.cartTitle}
              action={
                <a href={searchHref} className={buttonClass('second')}>
                  {text.changeSearch}
                </a>
              }
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <p className="font-semibold text-ink">
                    {fill(text.staySummary, {
                      arrival: formatShortDate(state.checkIn, state.language),
                      departure: formatShortDate(state.checkOut, state.language),
                      nights: nightsText,
                    })}
                  </p>
                  <p className="text-small text-muted">
                    {fill(text.guestsSummary, {
                      adults: state.adults,
                      children: state.childAges.length,
                      rooms: cart.rooms.length,
                    })}
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  {cart.rooms.map((entry, idx) => {
                    const priced = quote?.rooms[idx];
                    const extraGuestText =
                      priced && priced.extra_guests === 1
                        ? fill(text.roomExtraGuestsOne, { amount: priceOf(priced.extra_guest_idr) })
                        : priced && priced.extra_guests > 1
                          ? fill(text.roomExtraGuestsMany, {
                              count: priced.extra_guests,
                              amount: priceOf(priced.extra_guest_idr),
                            })
                          : null;

                    return (
                      <div
                        key={entry.id}
                        className="flex flex-col justify-between gap-3 rounded-md border border-outline p-3 sm:flex-row sm:items-start"
                      >
                        <div className="flex min-w-0 flex-col gap-1">
                          <h2 className="text-section font-bold text-ink">{priced?.room_name ?? entry.room_name}</h2>
                          <p className="text-small font-semibold text-ink">
                            {priced?.rate_name ?? entry.rate_name}
                            {priced ? ` · ${mealsLabel(priced.meals, state.language)}` : ''}
                          </p>
                          {priced && (
                            <p className="text-small text-muted">{fill(text.roomGuests, { count: priced.guests })}</p>
                          )}
                          {extraGuestText && <p className="text-small text-muted">{extraGuestText}</p>}
                          {priced && priced.cleaning_idr > 0 && (
                            <p className="text-small text-muted">
                              {text.lineCleaning}: {priceOf(priced.cleaning_idr)}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                          {priced && (
                            <span className="text-body font-bold text-ink">{priceOf(priced.accommodation_idr)}</span>
                          )}
                          <Button kind="second" onClick={() => removeRoom(entry.id)}>
                            {text.removeRoom}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  {cart.rooms.length < limits.max_rooms ? (
                    <a href={resultsHref} className={buttonClass('second')}>
                      {text.addAnotherRoom}
                    </a>
                  ) : (
                    <p className="text-small text-muted">{text.cartMaxRooms}</p>
                  )}
                </div>
              </div>
            </Card>

            {errorText && <Failed message={errorText} words={stateWords} onRetry={loadQuote} />}

            {loading && !quote && <Loading words={stateWords} onRetry={loadQuote} />}

            {quote && (
              <>
                {quote.available_extras.length > 0 && (
                  <Card title={text.extrasTitle}>
                    <div className="flex flex-col gap-3">
                      {quote.available_extras.map((extra) => {
                        const qty = cart.extras.find((item) => item.addon_id === extra.addon_id)?.quantity ?? 0;
                        return (
                          <div
                            key={extra.addon_id}
                            className="flex flex-col justify-between gap-3 rounded-md border border-outline p-3 sm:flex-row sm:items-center"
                          >
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="font-semibold text-ink">{extra.name}</span>
                              {extra.description && <span className="text-small text-muted">{extra.description}</span>}
                              <span className="text-small font-semibold text-ink">{extraModeLabel(extra)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                kind="second"
                                aria-label={fill(text.extraDecrease, { name: extra.name })}
                                disabled={qty <= 0}
                                onClick={() => setExtra(extra.addon_id, qty - 1, extra.max_quantity)}
                              >
                                -
                              </Button>
                              <span className="min-w-8 text-center font-bold text-ink" aria-live="polite">
                                {qty}
                              </span>
                              <Button
                                kind="second"
                                aria-label={fill(text.extraIncrease, { name: extra.name })}
                                disabled={qty >= extra.max_quantity}
                                onClick={() => setExtra(extra.addon_id, qty + 1, extra.max_quantity)}
                              >
                                +
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card>
                )}

                <Card title={text.voucherCode}>
                  <form onSubmit={applyVoucher} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="grow">
                      <TextField
                        label={text.voucherCode}
                        hideLabel
                        value={voucherInput}
                        placeholder={text.voucherOptional}
                        maxLength={40}
                        onChange={(event) => setVoucherInput(event.target.value)}
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" kind="second">
                        {text.applyVoucher}
                      </Button>
                      {state.voucherCode && (
                        <Button
                          kind="second"
                          onClick={() => {
                            setVoucherInput('');
                            update({ voucherCode: '' });
                          }}
                        >
                          {text.removeVoucher}
                        </Button>
                      )}
                    </div>
                  </form>
                  {quote.voucher?.valid === true && (
                    <div className="mt-3">
                      <StatusLabel tone="good">{fill(text.voucherApplied, { code: quote.voucher.code })}</StatusLabel>
                    </div>
                  )}
                  {quote.voucher?.valid === false && (
                    <div className="mt-3">
                      <Note>{text.voucherInvalid}</Note>
                    </div>
                  )}
                </Card>

                <PriceBreakdown
                  quote={quote}
                  currency={state.currency}
                  currencies={currencies}
                  language={state.language}
                />

                <div className="flex justify-end">
                  <a href={detailsHref} className={buttonClass('main')}>
                    {text.continueToDetails}
                  </a>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </GuestPage>
  );
}
