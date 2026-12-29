'use client';

// Room detail page (3.2.13, 3.2.14): swipeable photos, room facts, before-you-book notes and rate rows.
import { nightCount } from '@rezervate/domain';
import { fill, type Language, messages } from '@rezervate/i18n';
import { Button, buttonClass, Card, Failed, Loading, Note, StatusLabel } from '@rezervate/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CartBar } from './booking-parts.tsx';
import { formatShortDate } from './date-selector.tsx';
import { CurrencyEstimateNotice, GuestHeaderControls } from './guest-controls.tsx';
import { formatGuestPrice, formatLongDate, mealsLabel, unavailableText } from './guest-format.ts';
import type { GuestHotelData } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import { toSearchQuery } from './search-state.ts';
import { useGuestCart } from './use-guest-cart.ts';
import { useGuestSearch } from './use-guest-search.ts';

interface OfferPhoto {
  id: number;
  url_400: string;
  url_800: string;
  url_1600: string;
  alt_text: string;
}

interface OfferPlan {
  rate_plan_id: number;
  policy_id: number;
  name: string;
  meals: string;
  total_idr: number;
  per_night_idr: number;
  original_total_idr: number | null;
  pay_now_idr: number;
  deposit_percent: number;
  free_cancel_until: string | null;
  cancel_rule_text: string;
}

interface OfferDetail {
  offer_id: string;
  name: string;
  short_description: string;
  description: string;
  before_you_book_notes: string;
  photos: OfferPhoto[];
  bedrooms: number;
  bed_setup: string;
  bathrooms: number;
  size_sqm: number | null;
  guests_included: number;
  max_guests: number;
  rooms_left: number | null;
  voucher?: { code: string; valid: boolean };
  unavailable_reason: string | null;
  plans: OfferPlan[];
}

interface Props {
  offerId: string;
  data: GuestHotelData;
  initialLanguage: Language;
  params: Record<string, string | string[] | undefined>;
  slug?: string | undefined;
}

export function GuestRoomDetail({ offerId, data, initialLanguage, params, slug }: Props) {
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
  const hasDates = Boolean(state.checkIn && state.checkOut && nights > 0);
  const queryString = toSearchQuery(state, slug);
  const resultsHref = `/search?${queryString}`;
  const cartHref = `/cart?${queryString}`;
  const searchHref = slug ? `/?hotel=${encodeURIComponent(slug)}` : '/';
  const { cart, addRoom } = useGuestCart(slug, limits.max_rooms);

  const [detail, setDetail] = useState<OfferDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'not_found'>('loading');
  const [photoIndex, setPhotoIndex] = useState(0);
  const [cartNotice, setCartNotice] = useState<{ kind: 'added' | 'error'; text: string } | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setDetail(null);
    setCartNotice(null);
    setPhotoIndex(0);
    setStatus('loading');

    const apiParams = new URLSearchParams(queryString);
    apiParams.set('locale', state.language);

    fetch(`/api/public/offers/${encodeURIComponent(offerId)}?${apiParams.toString()}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (response.ok) {
          setDetail((await response.json()) as OfferDetail);
          setStatus('ready');
          return;
        }
        setStatus(response.status === 404 ? 'not_found' : 'error');
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('error');
      });
  }, [offerId, queryString, state.language]);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  const retry = load;
  const priceOf = (idr: number) => formatGuestPrice(idr, state.currency, currencies);

  function goToPhoto(next: number) {
    const container = galleryRef.current;
    if (!container || !detail) return;
    const clamped = Math.max(0, Math.min(detail.photos.length - 1, next));
    setPhotoIndex(clamped);
    container.scrollTo({ left: clamped * container.clientWidth, behavior: 'smooth' });
  }

  function onGalleryScroll() {
    const container = galleryRef.current;
    if (!container || container.clientWidth === 0) return;
    setPhotoIndex(Math.round(container.scrollLeft / container.clientWidth));
  }

  const bedroomsText =
    detail && detail.bedrooms === 1
      ? text.bedroomsOne
      : detail && detail.bedrooms > 1
        ? fill(text.bedroomsMany, { count: detail.bedrooms })
        : null;

  function onAddPlan(plan: OfferPlan) {
    if (!detail) return;
    const outcome = addRoom({
      offer_id: detail.offer_id,
      rate_plan_id: plan.rate_plan_id,
      policy_id: plan.policy_id,
      room_name: detail.name,
      rate_name: plan.name,
    });
    if (outcome.ok) {
      setCartNotice({ kind: 'added', text: text.addedToCart });
      return;
    }
    setCartNotice({
      kind: 'error',
      text: outcome.reason === 'POLICY_MISMATCH' ? text.bookingErrors.POLICY_MISMATCH : text.cartMaxRooms,
    });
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a href={hasDates ? resultsHref : searchHref} className={buttonClass('second')}>
            {hasDates ? text.backToResults : text.backToSearch}
          </a>
        </div>

        <CartBar roomCount={cart.rooms.length} cartHref={cartHref} language={state.language} />

        <CurrencyEstimateNotice language={state.language} currency={state.currency} />

        {status === 'loading' && <Loading words={stateWords} onRetry={retry} />}

        {status === 'not_found' && (
          <Card>
            <div className="flex flex-col items-start gap-3">
              <p>{text.reasons.NOT_SOLD_ONLINE}</p>
              <a href={searchHref} className={buttonClass('main')}>
                {text.backToSearch}
              </a>
            </div>
          </Card>
        )}

        {status === 'error' && <Failed words={stateWords} onRetry={retry} />}

        {detail && (
          <>
            {detail.photos.length > 0 && (
              <div className="flex flex-col gap-2">
                <div
                  ref={galleryRef}
                  onScroll={onGalleryScroll}
                  className="flex snap-x snap-mandatory overflow-x-auto rounded-lg border border-outline bg-surface"
                >
                  {detail.photos.map((photo, index) => (
                    <div key={photo.id} className="w-full shrink-0 snap-center">
                      {/* 3.1.12: phones (<768px) load 400px copy; wider screens load 800px copy. */}
                      <picture>
                        <source media="(max-width: 767px)" srcSet={photo.url_400} />
                        <img
                          src={photo.url_800}
                          alt={photo.alt_text}
                          loading={index === 0 ? 'eager' : 'lazy'}
                          className="aspect-[16/10] w-full object-cover"
                        />
                      </picture>
                    </div>
                  ))}
                </div>
                {detail.photos.length > 1 && (
                  <div className="flex items-center justify-between gap-2">
                    <Button kind="second" onClick={() => goToPhoto(photoIndex - 1)} disabled={photoIndex === 0}>
                      {text.previousPhoto}
                    </Button>
                    <span className="text-small text-muted">
                      {fill(text.photoCounter, { current: photoIndex + 1, total: detail.photos.length })}
                    </span>
                    <Button
                      kind="second"
                      onClick={() => goToPhoto(photoIndex + 1)}
                      disabled={photoIndex >= detail.photos.length - 1}
                    >
                      {text.nextPhoto}
                    </Button>
                  </div>
                )}
              </div>
            )}

            <Card title={detail.name}>
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-2 text-small font-semibold text-ink">
                  {detail.size_sqm !== null && (
                    <span className="rounded-md bg-info-soft px-2.5 py-1">
                      {fill(text.sizeSqm, { size: detail.size_sqm })}
                    </span>
                  )}
                  {bedroomsText && <span className="rounded-md bg-info-soft px-2.5 py-1">{bedroomsText}</span>}
                  {detail.bed_setup && <span className="rounded-md bg-info-soft px-2.5 py-1">{detail.bed_setup}</span>}
                  <span className="rounded-md bg-info-soft px-2.5 py-1">
                    {fill(text.bathroomsLabel, { count: detail.bathrooms })}
                  </span>
                  <span className="rounded-md bg-info-soft px-2.5 py-1">
                    {fill(text.maxGuestsLabel, { count: detail.max_guests })}
                  </span>
                  <span className="rounded-md bg-info-soft px-2.5 py-1">
                    {fill(text.guestsIncluded, { count: detail.guests_included })}
                  </span>
                </div>
                {detail.rooms_left !== null && detail.rooms_left <= 3 && (
                  <div>
                    <StatusLabel tone="waiting">
                      {detail.rooms_left === 1
                        ? text.roomsLeftOne
                        : fill(text.roomsLeftMany, { count: detail.rooms_left })}
                    </StatusLabel>
                  </div>
                )}
                {detail.description && (
                  <div className="flex flex-col gap-1">
                    <h2 className="text-body font-bold text-ink">{text.aboutRoom}</h2>
                    <p className="whitespace-pre-line text-body text-ink">{detail.description}</p>
                  </div>
                )}
              </div>
            </Card>

            {/* 3.2.13: show "Before you book" directly above the rates; hide when empty. */}
            {detail.before_you_book_notes && (
              <Card title={text.beforeYouBook}>
                <Note>{detail.before_you_book_notes}</Note>
              </Card>
            )}

            {detail.voucher?.valid === true && (
              <div>
                <StatusLabel tone="good">{fill(text.voucherApplied, { code: detail.voucher.code })}</StatusLabel>
              </div>
            )}
            {detail.voucher?.valid === false && <Note>{text.voucherInvalid}</Note>}

            <Card title={text.ratesTitle}>
              {!hasDates ? (
                <div className="flex flex-col items-start gap-3">
                  <p>{text.selectDatesFirst}</p>
                  <a href={searchHref} className={buttonClass('main')}>
                    {text.backToSearch}
                  </a>
                </div>
              ) : detail.plans.length === 0 ? (
                <div className="flex flex-col items-start gap-3">
                  <p>{unavailableText(detail.unavailable_reason, state.language)}</p>
                  <a href={resultsHref} className={buttonClass('second')}>
                    {text.backToResults}
                  </a>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-small text-muted">
                    {fill(text.staySummary, {
                      arrival: formatShortDate(state.checkIn, state.language),
                      departure: formatShortDate(state.checkOut, state.language),
                      nights: nightsText,
                    })}
                  </p>
                  {detail.plans.map((plan) => (
                    <div
                      key={plan.rate_plan_id}
                      className="flex flex-col justify-between gap-3 rounded-md border border-outline p-4 sm:flex-row sm:items-end"
                    >
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <h3 className="text-section font-bold text-ink">{plan.name}</h3>
                        <p className="text-small font-semibold text-ink">{mealsLabel(plan.meals, state.language)}</p>
                        {plan.free_cancel_until ? (
                          <p className="text-small font-semibold text-success">
                            {fill(text.freeCancelUntil, {
                              date: formatLongDate(plan.free_cancel_until, state.language),
                            })}
                          </p>
                        ) : (
                          <p className="text-small text-muted">{text.nonRefundable}</p>
                        )}
                        {plan.cancel_rule_text && <p className="text-small text-muted">{plan.cancel_rule_text}</p>}
                        <p className="text-small font-semibold text-ink">
                          {plan.pay_now_idr > 0
                            ? fill(text.dueToday, { amount: priceOf(plan.pay_now_idr) })
                            : text.payAtHotel}
                        </p>
                      </div>

                      <div className="flex flex-col items-start gap-2 sm:items-end">
                        {plan.original_total_idr !== null && (
                          <span className="text-small text-muted line-through">{priceOf(plan.original_total_idr)}</span>
                        )}
                        <span className="text-title font-bold text-ink">{priceOf(plan.total_idr)}</span>
                        <span className="text-small text-muted">
                          {fill(text.perNight, { price: priceOf(plan.per_night_idr) })}
                        </span>
                        <Button kind="main" onClick={() => onAddPlan(plan)}>
                          {text.addRoom}
                        </Button>
                      </div>
                    </div>
                  ))}
                  {cartNotice?.kind === 'added' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline bg-info-soft p-3">
                      <span className="font-semibold text-ink">{cartNotice.text}</span>
                      <div className="flex flex-wrap gap-2">
                        <a href={resultsHref} className={buttonClass('second')}>
                          {text.addAnotherRoom}
                        </a>
                        <a href={cartHref} className={buttonClass('main')}>
                          {text.goToCart}
                        </a>
                      </div>
                    </div>
                  )}
                  {cartNotice?.kind === 'error' && <Note>{cartNotice.text}</Note>}
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </GuestPage>
  );
}
