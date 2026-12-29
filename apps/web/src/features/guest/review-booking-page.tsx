'use client';

// Guest review and room hold page (Step 3 of 3: 3.4.1 to 3.4.14, 3.4.22, T-22 to T-29).
import { guestDetailsFaults, nightCount, paymentParts } from '@rezervate/domain';
import { fill, formatRupiah, type Language, messages } from '@rezervate/i18n';
import { Button, buttonClass, Card, Failed, Loading, Note, StatusLabel } from '@rezervate/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BookingSteps, bookingErrorMessage, type GuestQuoteData, PriceBreakdown } from './booking-parts.tsx';
import { formatShortDate } from './date-selector.tsx';
import { CurrencyEstimateNotice, GuestHeaderControls } from './guest-controls.tsx';
import { formatGuestPrice, formatLongDate, mealsLabel } from './guest-format.ts';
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

interface BookingResult {
  booking_token: string;
  reference: string;
  status: 'hold' | 'confirmed';
  hold_expires_at: string | null;
  payment_url: string | null;
  total_idr: number;
  pay_now_idr: number;
}

const DEV_TURNSTILE_TOKEN = 'dev-turnstile-ok';

function newRequestKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function formatHotelTime(iso: string, timeZone: string, language: Language): string {
  try {
    return new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function GuestReviewBookingPage({ data, initialLanguage, params, slug }: Props) {
  const { hotel, currencies, languages, limits, turnstile_site_key: turnstileSiteKey } = data;
  const { state, update } = useGuestSearch({
    initialLanguage,
    currencies,
    maxRooms: limits.max_rooms,
    today: hotel.today,
    slug,
    urlParams: params,
  });
  const { cart, hydrated, setPayFull, clearBookedItems } = useGuestCart(slug, limits.max_rooms);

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
  const hotelQuery = slug ? `?hotel=${encodeURIComponent(slug)}` : '';
  const searchHref = `/${hotelQuery}`;
  const cartHref = `/cart?${queryString}`;
  const detailsHref = `/details?${queryString}`;
  const termsHref = `/terms${hotelQuery}`;
  const refundHref = `/refund${hotelQuery}`;

  const [quote, setQuote] = useState<GuestQuoteData | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // 3.4.5: terms checkbox MUST start empty every time the review page opens.
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string>(turnstileSiteKey ? '' : DEV_TURNSTILE_TOKEN);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [created, setCreated] = useState<BookingResult | null>(null);
  const [providerDownHold, setProviderDownHold] = useState<{
    booking_token: string;
    reference: string;
    hold_expires_at: string | null;
  } | null>(null);
  const [retryingPay, setRetryingPay] = useState(false);

  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(newRequestKey());
  const abortRef = useRef<AbortController | null>(null);
  const turnstileRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const detailsMissing = hydrated && guestDetailsFaults(cart.details, false).length > 0;
  const roomsPayload = JSON.stringify(
    cart.rooms.map((room) => ({ offer_id: room.offer_id, rate_plan_id: room.rate_plan_id })),
  );
  const extrasPayload = JSON.stringify(cart.extras);
  const childAgesPayload = JSON.stringify(state.childAges);

  const loadQuote = useCallback(() => {
    abortRef.current?.abort();
    if (!hydrated || !hasDates || cart.rooms.length === 0 || detailsMissing || created) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setLoadError(null);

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
        setLoadError(bookingErrorMessage(body?.code, state.language));
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadError(text.loadError);
          setLoading(false);
        }
      });
  }, [
    hydrated,
    hasDates,
    cart.rooms.length,
    cart.payFull,
    detailsMissing,
    created,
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

  // 3.4.8: render Cloudflare Turnstile widget when configured in production.
  useEffect(() => {
    if (!turnstileSiteKey || !quote || created || !turnstileRef.current) return;
    const container = turnstileRef.current;

    const mountWidget = () => {
      const api = (
        window as Window & {
          turnstile?: {
            render: (el: HTMLElement, opts: Record<string, unknown>) => string;
            remove: (id: string) => void;
          };
        }
      ).turnstile;
      if (!api || turnstileWidgetIdRef.current) return;
      turnstileWidgetIdRef.current = api.render(container, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-rzv-turnstile="1"]');
    if (existing) {
      mountWidget();
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.rzvTurnstile = '1';
      script.onload = mountWidget;
      document.head.appendChild(script);
    }

    return () => {
      const api = (window as Window & { turnstile?: { remove: (id: string) => void } }).turnstile;
      if (api && turnstileWidgetIdRef.current) {
        api.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [turnstileSiteKey, quote, created]);

  const priceOf = (idr: number) => formatGuestPrice(idr, state.currency, currencies);

  function choosePaymentMode(payFull: boolean) {
    if (cart.payFull === payFull) return;
    idempotencyKeyRef.current = newRequestKey();
    setSubmitError(null);
    setPayFull(payFull);
  }

  async function onPay() {
    // 3.4.5 and 3.4.7: never fire when terms are unchecked or while a request is already in flight.
    if (!acceptTerms || !quote || submittingRef.current) return;
    if (turnstileSiteKey && !turnstileToken) {
      setSubmitError(text.securityCheckWait);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idempotencyKeyRef.current,
        },
        cache: 'no-store',
        body: JSON.stringify({
          ...(slug ? { hotel: slug } : {}),
          check_in: state.checkIn,
          check_out: state.checkOut,
          adults: state.adults,
          child_ages: state.childAges,
          rooms: cart.rooms.map((room) => ({ offer_id: room.offer_id, rate_plan_id: room.rate_plan_id })),
          extras: cart.extras,
          ...(state.voucherCode ? { voucher_code: state.voucherCode } : {}),
          pay_full: cart.payFull,
          locale: state.language,
          display_currency: state.currency,
          full_name: cart.details.full_name,
          email: cart.details.email,
          phone: cart.details.phone,
          ...(cart.details.country_code ? { country_code: cart.details.country_code } : {}),
          ...(cart.details.arrival_time ? { arrival_time: cart.details.arrival_time } : {}),
          ...(cart.details.special_requests ? { special_requests: cart.details.special_requests } : {}),
          marketing_opt_in: cart.details.marketing_opt_in,
          whatsapp_opt_in: cart.details.whatsapp_opt_in,
          accept_terms: true,
          expected_total_idr: quote.total_idr,
          turnstile_token: turnstileSiteKey ? turnstileToken : DEV_TURNSTILE_TOKEN,
        }),
      });

      const body = (await response.json().catch(() => null)) as
        | (BookingResult & { code?: string; new_total_idr?: number; quote?: GuestQuoteData })
        | null;

      if (response.ok && body?.reference) {
        if (body.payment_url) {
          clearBookedItems();
          window.location.assign(body.payment_url);
          return;
        }
        setCreated(body);
        clearBookedItems();
        return;
      }

      // 3.5.5 (T-37): payment gateway unreachable after room hold was created -> show hold expiry and retry via A07.
      if (response.status === 503 && body?.code === 'PAYMENT_PROVIDER_DOWN' && body.booking_token && body.reference) {
        setProviderDownHold({
          booking_token: body.booking_token,
          reference: body.reference,
          hold_expires_at: body.hold_expires_at ?? null,
        });
        clearBookedItems();
        return;
      }

      // 3.4.14 (T-28): live total changed -> show new total, rotate key and require fresh acceptance.
      if (response.status === 409 && body?.code === 'PRICE_CHANGED' && body.quote) {
        setQuote(body.quote);
        setAcceptTerms(false);
        idempotencyKeyRef.current = newRequestKey();
        setSubmitError(text.bookingErrors.PRICE_CHANGED);
        return;
      }

      setSubmitError(bookingErrorMessage(body?.code, state.language));
    } catch {
      setSubmitError(text.loadError);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  async function onRetryGatewayLink() {
    if (!providerDownHold || retryingPay) return;
    setRetryingPay(true);
    setSubmitError(null);
    try {
      const response = await fetch(`/api/public/bookings/${encodeURIComponent(providerDownHold.booking_token)}/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': newRequestKey() },
        cache: 'no-store',
        body: JSON.stringify({ pay_all: false }),
      });
      const body = (await response.json().catch(() => null)) as { payment_url?: string; code?: string } | null;
      if (response.ok && body?.payment_url) {
        window.location.assign(body.payment_url);
        return;
      }
      setSubmitError(bookingErrorMessage(body?.code, state.language));
    } catch {
      setSubmitError(text.loadError);
    } finally {
      setRetryingPay(false);
    }
  }

  const depositPreviewIdr = quote
    ? (paymentParts({
        total: quote.total_idr,
        depositPercent: quote.cancel_rule.deposit_percent,
        balanceDueDays: quote.cancel_rule.balance_due_days,
        payFull: false,
        today: hotel.today,
        arrival: state.checkIn,
      })[0]?.amount ?? quote.total_idr)
    : 0;
  const balancePart = quote?.payment_parts.find((part) => part.kind === 'balance') ?? null;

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
        <BookingSteps step={3} language={state.language} />

        <CurrencyEstimateNotice language={state.language} currency={state.currency} />

        {providerDownHold ? (
          <Card title={text.bookingHeldTitle}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <StatusLabel tone="waiting">{text.bookingHeldTitle}</StatusLabel>
                <span className="text-section font-bold text-ink">
                  {text.bookingReference}: {providerDownHold.reference}
                </span>
              </div>
              <Note>
                {fill(text.paymentDownNotice, {
                  time: providerDownHold.hold_expires_at
                    ? formatHotelTime(providerDownHold.hold_expires_at, hotel.time_zone, state.language)
                    : '',
                })}
              </Note>
              {submitError && <Note>{submitError}</Note>}
              <div className="flex flex-wrap gap-3">
                <Button kind="main" busy={retryingPay} onClick={onRetryGatewayLink}>
                  {text.tryPaymentAgain}
                </Button>
                <a
                  href={`/booking/result?token=${encodeURIComponent(providerDownHold.booking_token)}${slug ? `&hotel=${encodeURIComponent(slug)}` : ''}`}
                  className={buttonClass('second')}
                >
                  {text.openMyBooking}
                </a>
              </div>
            </div>
          </Card>
        ) : created ? (
          <Card title={created.status === 'confirmed' ? text.bookingConfirmedTitle : text.bookingHeldTitle}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <StatusLabel tone={created.status === 'confirmed' ? 'good' : 'waiting'}>
                  {created.status === 'confirmed' ? text.bookingConfirmedTitle : text.bookingHeldTitle}
                </StatusLabel>
                <span className="text-section font-bold text-ink">
                  {text.bookingReference}: {created.reference}
                </span>
              </div>

              {created.status === 'hold' && created.hold_expires_at ? (
                <>
                  <p className="text-body text-ink">
                    {fill(text.holdExpiresNotice, {
                      time: formatHotelTime(created.hold_expires_at, hotel.time_zone, state.language),
                    })}
                  </p>
                  <Note>{text.holdPaymentNextStep}</Note>
                </>
              ) : (
                <p className="text-body text-ink">{text.confirmedPayAtHotelNotice}</p>
              )}

              <dl className="flex flex-col gap-2 rounded-md border border-outline p-3 text-body">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{text.lineTotal}</dt>
                  <dd className="font-bold text-ink">{formatRupiah(created.total_idr)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{text.amountDueToday}</dt>
                  <dd className="font-bold text-ink">{formatRupiah(created.pay_now_idr)}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-3">
                <a
                  href={`/booking/result?token=${encodeURIComponent(created.booking_token)}${slug ? `&hotel=${encodeURIComponent(slug)}` : ''}`}
                  className={buttonClass('main')}
                >
                  {text.openMyBooking}
                </a>
                <a href={searchHref} className={buttonClass('second')}>
                  {text.bookAnother}
                </a>
              </div>
            </div>
          </Card>
        ) : !hydrated ? (
          <Loading words={stateWords} onRetry={loadQuote} />
        ) : cart.rooms.length === 0 || !hasDates ? (
          <Card title={text.reviewTitle}>
            <div className="flex flex-col items-start gap-3">
              <p>{!hasDates ? text.selectDatesFirst : text.cartEmpty}</p>
              <a href={cartHref} className={buttonClass('main')}>
                {text.backToCart}
              </a>
            </div>
          </Card>
        ) : detailsMissing ? (
          <Card title={text.reviewTitle}>
            <div className="flex flex-col items-start gap-3">
              <p>{text.bookingErrors.VALIDATION_FAILED}</p>
              <a href={detailsHref} className={buttonClass('main')}>
                {text.backToDetails}
              </a>
            </div>
          </Card>
        ) : (
          <>
            {loadError && <Failed message={loadError} words={stateWords} onRetry={loadQuote} />}
            {loading && !quote && <Loading words={stateWords} onRetry={loadQuote} />}

            {quote && (
              <>
                <Card
                  title={text.stayDetailsTitle}
                  action={
                    <a href={cartHref} className={buttonClass('second')}>
                      {text.backToCart}
                    </a>
                  }
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <p className="font-semibold text-ink">
                        {fill(text.staySummary, {
                          arrival: formatShortDate(state.checkIn, state.language),
                          departure: formatShortDate(state.checkOut, state.language),
                          nights: nightsText,
                        })}
                      </p>
                      <p className="text-small text-muted">
                        {fill(text.checkInOutTimes, {
                          arrival: hotel.check_in_time,
                          departure: hotel.check_out_time,
                        })}
                      </p>
                      <p className="text-small text-muted">
                        {fill(text.guestsSummary, {
                          adults: state.adults,
                          children: state.childAges.length,
                          rooms: quote.rooms.length,
                        })}
                      </p>
                    </div>

                    <ul className="flex flex-col gap-2 border-t border-outline pt-3">
                      {quote.rooms.map((room, idx) => (
                        <li key={cart.rooms[idx]?.id ?? `${room.offer_id}-${room.rate_plan_id}`} className="text-body">
                          <span className="font-semibold text-ink">{room.room_name}</span>
                          <span className="text-muted">
                            {' '}
                            · {room.rate_name} · {mealsLabel(room.meals, state.language)} ·{' '}
                            {fill(text.roomGuests, { count: room.guests })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </Card>

                <Card
                  title={text.guestDetailsTitle}
                  action={
                    <a href={detailsHref} className={buttonClass('second')}>
                      {text.backToDetails}
                    </a>
                  }
                >
                  <div className="flex flex-col gap-1 text-body">
                    <p className="font-semibold text-ink">{cart.details.full_name}</p>
                    <p className="text-muted">{cart.details.email}</p>
                    <p className="text-muted">{cart.details.phone}</p>
                    {cart.details.arrival_time && (
                      <p className="text-small text-muted">
                        {text.arrivalTime}: {cart.details.arrival_time}
                      </p>
                    )}
                    {cart.details.special_requests && (
                      <p className="text-small text-muted">{cart.details.special_requests}</p>
                    )}
                  </div>
                </Card>

                {/* 3.3.7 (T-18): identical price breakdown component and total as /cart. */}
                <PriceBreakdown
                  quote={quote}
                  currency={state.currency}
                  currencies={currencies}
                  language={state.language}
                />

                {/* 3.4.4 (T-22): show deposit vs full payment choice only when deposit is permitted. */}
                {quote.can_choose_deposit && (
                  <Card title={text.paymentChoiceTitle}>
                    <div className="flex flex-col gap-2">
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-outline px-3 py-2">
                        <input
                          type="radio"
                          name="payment_mode"
                          checked={!cart.payFull}
                          onChange={() => choosePaymentMode(false)}
                          className="size-4 accent-action"
                        />
                        <span className="font-semibold text-ink">
                          {fill(text.payDepositOption, {
                            percent: quote.cancel_rule.deposit_percent,
                            amount: priceOf(depositPreviewIdr),
                          })}
                        </span>
                      </label>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-outline px-3 py-2">
                        <input
                          type="radio"
                          name="payment_mode"
                          checked={cart.payFull}
                          onChange={() => choosePaymentMode(true)}
                          className="size-4 accent-action"
                        />
                        <span className="font-semibold text-ink">
                          {fill(text.payFullOption, { amount: priceOf(quote.total_idr) })}
                        </span>
                      </label>
                    </div>
                  </Card>
                )}

                {/* 3.4.3 (T-22): amount due today and balance with due date. */}
                <Card title={text.amountsTitle}>
                  <dl className="flex flex-col gap-2 text-body">
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="font-semibold text-ink">{text.amountDueToday}</dt>
                      <dd className="text-section font-bold text-ink">
                        {formatRupiah(quote.pay_now_idr)}
                        {state.currency !== 'IDR' && quote.pay_now_idr > 0 && (
                          <span className="ml-2 text-small font-normal text-muted">({priceOf(quote.pay_now_idr)})</span>
                        )}
                      </dd>
                    </div>

                    {balancePart && (
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-muted">
                          {fill(text.amountBalance, { date: formatLongDate(balancePart.due_date, state.language) })}
                        </dt>
                        <dd className="font-semibold text-ink">
                          {formatRupiah(balancePart.amount_idr)}
                          {state.currency !== 'IDR' && (
                            <span className="ml-2 text-small font-normal text-muted">
                              ({priceOf(balancePart.amount_idr)})
                            </span>
                          )}
                        </dd>
                      </div>
                    )}

                    {quote.pay_now_idr === 0 && (
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-muted">{text.amountPayAtHotel}</dt>
                        <dd className="font-semibold text-ink">{formatRupiah(quote.total_idr)}</dd>
                      </div>
                    )}
                  </dl>
                </Card>

                {/* 3.4.2 (T-22): cancel rule rendered as explicit calendar date ranges. */}
                <Card title={text.cancelRuleTitle}>
                  <div className="flex flex-col gap-2 text-body">
                    <ul className="flex flex-col gap-1.5">
                      {quote.cancel_rule.schedule.map((item) => {
                        const key = `${item.from ?? 'start'}-${item.until ?? 'end'}-${item.refund_percent}`;
                        let line: string;
                        if (item.refund_percent > 0 && !item.from && item.until) {
                          line = fill(text.cancelBefore, {
                            date: formatLongDate(item.until, state.language),
                            percent: item.refund_percent,
                          });
                        } else if (item.refund_percent > 0 && item.from && item.until) {
                          line = fill(text.cancelRange, {
                            from: formatLongDate(item.from, state.language),
                            until: formatLongDate(item.until, state.language),
                            percent: item.refund_percent,
                          });
                        } else if (item.from) {
                          line = fill(text.cancelFromNone, { from: formatLongDate(item.from, state.language) });
                        } else {
                          line = text.cancelNone;
                        }
                        return (
                          <li key={key} className={item.refund_percent > 0 ? 'font-semibold text-success' : 'text-ink'}>
                            {line}
                          </li>
                        );
                      })}
                    </ul>
                    {quote.cancel_rule.text && <p className="text-small text-muted">{quote.cancel_rule.text}</p>}
                  </div>
                </Card>

                <Card>
                  <div className="flex flex-col gap-4">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body text-ink">
                      <input
                        type="checkbox"
                        name="accept_terms"
                        checked={acceptTerms}
                        onChange={(event) => setAcceptTerms(event.target.checked)}
                        className="size-5 shrink-0 accent-action"
                      />
                      <span>{text.acceptTermsLabel}</span>
                    </label>

                    <div className="flex flex-wrap gap-4 text-small">
                      <a
                        href={termsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-link underline"
                      >
                        {text.readTermsLink}
                      </a>
                      <a
                        href={refundHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-link underline"
                      >
                        {text.readRefundLink}
                      </a>
                    </div>

                    {turnstileSiteKey && (
                      <div className="flex flex-col gap-1">
                        <span className="text-small font-semibold text-ink">{text.securityCheckTitle}</span>
                        <div ref={turnstileRef} />
                      </div>
                    )}

                    {submitError && <Note>{submitError}</Note>}

                    {/* 3.4.5, 3.4.6, 3.4.7 (T-23): disabled until terms accepted, shows exact Rupiah due today, single-submit lock. */}
                    <div className="flex justify-end">
                      <Button
                        kind="main"
                        busy={submitting}
                        busyText={text.submittingBooking}
                        disabled={!acceptTerms || loading || (Boolean(turnstileSiteKey) && !turnstileToken)}
                        onClick={onPay}
                      >
                        {quote.pay_now_idr > 0
                          ? fill(text.payButton, { amount: formatRupiah(quote.pay_now_idr) })
                          : text.confirmBookingButton}
                      </Button>
                    </div>
                  </div>
                </Card>
              </>
            )}
          </>
        )}
      </div>
    </GuestPage>
  );
}
