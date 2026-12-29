'use client';

// Guest room search results page (3.2.1 to 3.2.12): sorted room cards, voucher banner, empty-state alternatives.
import { nightCount } from '@rezervate/domain';
import { fill, type Language, messages } from '@rezervate/i18n';
import { buttonClass, Card, Failed, Loading, Note, StatusLabel } from '@rezervate/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CartBar } from './booking-parts.tsx';
import { formatShortDate } from './date-selector.tsx';
import { CurrencyEstimateNotice, GuestHeaderControls } from './guest-controls.tsx';
import { formatGuestPrice, formatLongDate, unavailableText, whatsappHref } from './guest-format.ts';
import type { GuestHotelData } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import { toSearchQuery } from './search-state.ts';
import { useGuestCart } from './use-guest-cart.ts';
import { useGuestSearch } from './use-guest-search.ts';

interface SearchPhoto {
  id: number;
  url_400: string;
  url_800: string;
  alt_text: string;
}

interface SearchOffer {
  offer_id: string;
  name: string;
  short_description: string;
  photo: SearchPhoto | null;
  max_guests: number;
  rooms_left: number;
  total_idr: number;
  per_night_idr: number;
  original_total_idr: number | null;
  free_cancel_until: string | null;
}

interface SearchResponse {
  nights: number;
  offers: SearchOffer[];
  voucher?: { code: string; valid: boolean };
  unavailable_reason: string | null;
  alternatives: { check_in: string; check_out: string; lowest_total_idr: number }[];
}

interface Props {
  data: GuestHotelData;
  initialLanguage: Language;
  params: Record<string, string | string[] | undefined>;
  slug?: string | undefined;
}

export function GuestResultsShell({ data, initialLanguage, params, slug }: Props) {
  const { hotel, currencies, languages, limits } = data;
  const { state, update } = useGuestSearch({
    initialLanguage,
    currencies,
    maxRooms: limits.max_rooms,
    today: hotel.today,
    slug,
    urlParams: params,
  });

  const text = messages(state.language).guest;
  const stateWords = {
    loading: text.loadingRooms,
    noAnswer: text.loadTimeout,
    failed: text.loadError,
    tryAgain: text.tryAgain,
  };
  const nights = state.checkIn && state.checkOut ? nightCount(state.checkIn, state.checkOut) : 0;
  const nightsText = nights === 1 ? text.nightsOne : fill(text.nightsMany, { count: nights });
  const backUrl = slug ? `/?hotel=${encodeURIComponent(slug)}` : '/';

  const [result, setResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const hasDates = Boolean(state.checkIn && state.checkOut && nights > 0);
  const queryString = toSearchQuery(state, slug);
  const cartHref = `/cart?${queryString}`;
  const { cart } = useGuestCart(slug, limits.max_rooms);

  const load = useCallback(() => {
    abortRef.current?.abort();
    if (!hasDates) {
      setResult(null);
      setLoading(false);
      setErrorText(null);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setResult(null);
    setErrorText(null);
    setLoading(true);

    const apiParams = new URLSearchParams(queryString);
    apiParams.set('locale', state.language);
    apiParams.set('currency', state.currency);

    fetch(`/api/public/search?${apiParams.toString()}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (response.ok) {
          setResult((await response.json()) as SearchResponse);
          setLoading(false);
          return;
        }
        const body = (await response.json().catch(() => null)) as { code?: string } | null;
        if (body?.code === 'DATE_OUT_OF_RANGE') setErrorText(text.dateOutOfRange);
        else if (body?.code === 'STAY_TOO_LONG') setErrorText(text.stayTooLong);
        else if (body?.code === 'TOO_FEW_ADULTS') setErrorText(text.tooFewAdults);
        else setErrorText(text.loadError);
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErrorText(text.loadError);
          setLoading(false);
        }
      });
  }, [
    hasDates,
    queryString,
    state.language,
    state.currency,
    text.dateOutOfRange,
    text.stayTooLong,
    text.tooFewAdults,
    text.loadError,
  ]);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  const retry = load;

  function selectAlternative(checkIn: string, checkOut: string) {
    const next = { ...state, checkIn, checkOut };
    update({ checkIn, checkOut });
    window.history.replaceState(null, '', `/search?${toSearchQuery(next, slug)}`);
  }

  const priceOf = (idr: number) => formatGuestPrice(idr, state.currency, currencies);
  const waLink = whatsappHref(hotel.whatsapp);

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
        <CartBar roomCount={cart.rooms.length} cartHref={cartHref} language={state.language} />

        <CurrencyEstimateNotice language={state.language} currency={state.currency} />

        <Card
          title={text.resultsTitle}
          action={
            <a href={backUrl} className={buttonClass('second')}>
              {text.changeSearch}
            </a>
          }
        >
          {hasDates ? (
            <>
              <p className="font-semibold">
                {fill(text.staySummary, {
                  arrival: formatShortDate(state.checkIn, state.language),
                  departure: formatShortDate(state.checkOut, state.language),
                  nights: nightsText,
                })}
              </p>
              <p className="text-body text-muted">
                {fill(text.guestsSummary, {
                  adults: state.adults,
                  children: state.childAges.length,
                  rooms: state.rooms,
                })}
                {state.voucherCode ? ` · ${state.voucherCode.toUpperCase()}` : ''}
              </p>
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <p>{text.selectDatesFirst}</p>
              <div>
                <a href={backUrl} className={buttonClass('main')}>
                  {text.backToSearch}
                </a>
              </div>
            </div>
          )}
        </Card>

        {result?.voucher?.valid === true && (
          <div>
            <StatusLabel tone="good">{fill(text.voucherApplied, { code: result.voucher.code })}</StatusLabel>
          </div>
        )}
        {result?.voucher?.valid === false && <Note>{text.voucherInvalid}</Note>}

        {loading && <Loading words={stateWords} onRetry={retry} />}
        {!loading && errorText && <Failed message={errorText} words={stateWords} onRetry={retry} />}

        {result && result.offers.length > 0 && (
          <div className="flex flex-col gap-4">
            {result.offers.map((offer) => {
              const detailHref = `/rooms/${encodeURIComponent(offer.offer_id)}?${queryString}`;
              const roomsLeftText =
                offer.rooms_left === 1
                  ? text.roomsLeftOne
                  : offer.rooms_left <= 3
                    ? fill(text.roomsLeftMany, { count: offer.rooms_left })
                    : null;

              return (
                <article
                  key={offer.offer_id}
                  className="flex flex-col overflow-hidden rounded-lg border border-outline bg-surface sm:flex-row"
                >
                  {offer.photo && (
                    <div className="w-full shrink-0 sm:w-64">
                      {/* 3.1.12: phones (<768px) load the 400px copy; wider screens load the 800px copy. */}
                      <picture>
                        <source media="(max-width: 767px)" srcSet={offer.photo.url_400} />
                        <img
                          src={offer.photo.url_800}
                          alt={offer.photo.alt_text}
                          loading="lazy"
                          className="aspect-[16/10] h-full w-full object-cover sm:aspect-auto"
                        />
                      </picture>
                    </div>
                  )}

                  <div className="flex min-w-0 grow flex-col justify-between gap-4 p-4">
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="text-section font-bold text-ink">{offer.name}</h2>
                        {roomsLeftText && <StatusLabel tone="waiting">{roomsLeftText}</StatusLabel>}
                      </div>
                      {offer.short_description && <p className="text-body text-muted">{offer.short_description}</p>}
                      <p className="text-small text-muted">{fill(text.maxGuestsLabel, { count: offer.max_guests })}</p>
                      {offer.free_cancel_until && (
                        <p className="text-small font-semibold text-success">
                          {fill(text.freeCancelUntil, {
                            date: formatLongDate(offer.free_cancel_until, state.language),
                          })}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-end justify-between gap-3 border-t border-outline pt-3">
                      <div className="flex flex-col">
                        {offer.original_total_idr !== null && (
                          <span className="text-small text-muted line-through">
                            {priceOf(offer.original_total_idr)}
                          </span>
                        )}
                        <span className="text-title font-bold text-ink">{priceOf(offer.total_idr)}</span>
                        <span className="text-small text-muted">
                          {fill(text.totalStay, { nights: nightsText })} ·{' '}
                          {fill(text.perNight, { price: priceOf(offer.per_night_idr) })}
                        </span>
                      </div>
                      <a href={detailHref} className={buttonClass('main')}>
                        {text.viewRoom}
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {result && result.offers.length === 0 && (
          <Card title={text.noRoomsTitle}>
            <div className="flex flex-col gap-4">
              <p>{unavailableText(result.unavailable_reason, state.language)}</p>

              {result.alternatives.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="text-body font-bold text-ink">{text.otherDates}</h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {result.alternatives.map((alt) => {
                      const altNights = nightCount(alt.check_in, alt.check_out);
                      const altLabel = altNights === 1 ? text.nightsOne : fill(text.nightsMany, { count: altNights });
                      return (
                        <button
                          key={`${alt.check_in}:${alt.check_out}`}
                          type="button"
                          onClick={() => selectAlternative(alt.check_in, alt.check_out)}
                          className="flex min-h-11 flex-col items-start rounded-md border border-outline bg-surface p-3 text-left hover:bg-info-soft"
                        >
                          <span className="font-semibold text-ink">
                            {fill(text.staySummary, {
                              arrival: formatShortDate(alt.check_in, state.language),
                              departure: formatShortDate(alt.check_out, state.language),
                              nights: altLabel,
                            })}
                          </span>
                          <span className="text-small text-muted">{priceOf(alt.lowest_total_idr)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <a href={backUrl} className={buttonClass('second')}>
                  {text.changeSearch}
                </a>
                {waLink && (
                  <a href={waLink} target="_blank" rel="noopener noreferrer" className={buttonClass('main')}>
                    {text.chatWhatsApp}
                  </a>
                )}
              </div>
            </div>
          </Card>
        )}
      </div>
    </GuestPage>
  );
}
