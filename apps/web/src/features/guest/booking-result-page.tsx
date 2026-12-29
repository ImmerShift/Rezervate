'use client';

// Guest payment result and booking status page (3.5.20, 3.5.23 to 3.5.27, T-45, T-47, T-49).
import { resultPollIntervalMs } from '@rezervate/domain';
import { fill, formatRupiah, type Language, messages } from '@rezervate/i18n';
import { Button, buttonClass, Card, Failed, Loading, Note, StatusLabel } from '@rezervate/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { bookingErrorMessage } from './booking-parts.tsx';
import { formatShortDate } from './date-selector.tsx';
import { GuestHeaderControls } from './guest-controls.tsx';
import { formatLongDate } from './guest-format.ts';
import type { GuestHotelData } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import { useGuestSearch } from './use-guest-search.ts';

interface BookingStatusData {
  reference: string;
  status: 'hold' | 'confirmed' | 'expired' | 'paid_needs_rebooking' | 'cancelled' | 'checked_in' | 'checked_out';
  payment_status: string;
  check_in: string | null;
  check_out: string | null;
  rooms: { room_name: string; rate_name: string; nights: number; adults: number; children: number }[];
  extras: { name: string; quantity: number; total_idr: number }[];
  total_idr: number;
  paid_idr: number;
  due_idr: number;
  payment_parts: {
    sequence: number;
    label: string;
    amount_idr: number;
    due_date: string;
    status: string;
    paid_at: string | null;
  }[];
  receipts: { receipt_number: string; amount_idr: number; issued_at: string }[];
  hold_expires_at: string | null;
  guest_name: string;
  guest_email_masked: string;
  latest_payment_url: string | null;
  can_retry_payment: boolean;
}

interface Props {
  data: GuestHotelData;
  initialLanguage: Language;
  token: string;
  slug?: string | undefined;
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

function newKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function GuestBookingResultPage({ data, initialLanguage, token, slug }: Props) {
  const { hotel, currencies, languages, limits } = data;
  const { state, update } = useGuestSearch({
    initialLanguage,
    currencies,
    maxRooms: limits.max_rooms,
    today: hotel.today,
    slug,
  });

  const text = messages(state.language).guest;
  const stateWords = {
    loading: text.loadingRooms,
    noAnswer: text.loadTimeout,
    failed: text.loadError,
    tryAgain: text.tryAgain,
  };
  const searchHref = slug ? `/?hotel=${encodeURIComponent(slug)}` : '/';

  const [booking, setBooking] = useState<BookingStatusData | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'invalid' | 'error'>(token ? 'loading' : 'invalid');
  const [actionError, setActionError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const startedAtRef = useRef<number>(Date.now());
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!token) {
        setPhase('invalid');
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (!silent) setPhase('loading');

      try {
        const res = await fetch(`/api/public/bookings/${encodeURIComponent(token)}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (res.ok) {
          setBooking((await res.json()) as BookingStatusData);
          setPhase('ready');
          return;
        }
        setPhase(res.status === 404 ? 'invalid' : 'error');
      } catch {
        if (!controller.signal.aborted && !silent) setPhase('error');
      }
    },
    [token],
  );

  useEffect(() => {
    startedAtRef.current = Date.now();
    void load(false);
    return () => abortRef.current?.abort();
  }, [load]);

  // 3.5.23: while booking status is "hold", poll every 3s for the first 2 minutes, then every 15s.
  useEffect(() => {
    if (phase !== 'ready' || booking?.status !== 'hold') return;
    const delay = resultPollIntervalMs(Date.now() - startedAtRef.current);
    const timer = window.setTimeout(() => {
      void load(true);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [phase, booking, load]);

  async function onRetryPay() {
    if (!token || paying) return;
    setPaying(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(token)}/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': newKey() },
        cache: 'no-store',
        body: JSON.stringify({ pay_all: false }),
      });
      const body = (await res.json().catch(() => null)) as { payment_url?: string; code?: string } | null;
      if (res.ok && body?.payment_url) {
        window.location.assign(body.payment_url);
        return;
      }
      setActionError(bookingErrorMessage(body?.code, state.language));
      await load(true);
    } catch {
      setActionError(text.loadError);
    } finally {
      setPaying(false);
    }
  }

  async function onCancelHold() {
    if (!token || cancelling) return;
    setCancelling(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(token)}/requests`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ type: 'cancel', message: 'Cancelled unpaid hold by guest' }),
      });
      const body = (await res.json().catch(() => null)) as { status?: string; code?: string } | null;
      if (res.ok && body?.status === 'cancelled') {
        setConfirmCancel(false);
        await load(true);
        return;
      }
      setActionError(bookingErrorMessage(body?.code, state.language));
    } catch {
      setActionError(text.loadError);
    } finally {
      setCancelling(false);
    }
  }

  const statusTone = (status: BookingStatusData['status']) => {
    if (status === 'confirmed' || status === 'checked_in' || status === 'checked_out') return 'good' as const;
    if (status === 'hold' || status === 'paid_needs_rebooking') return 'waiting' as const;
    return 'bad' as const;
  };

  const statusLabel = (status: BookingStatusData['status']) => {
    if (status === 'checked_in' || status === 'checked_out') return text.resultStatus.confirmed;
    return text.resultStatus[status];
  };

  const nextBalance = booking?.payment_parts.find((part) => part.status === 'pending' && part.amount_idr > 0) ?? null;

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
        {phase === 'loading' && <Loading words={stateWords} onRetry={() => void load(false)} />}

        {phase === 'invalid' && (
          <Card title={text.resultTitle}>
            <div className="flex flex-col items-start gap-3">
              <p>{text.resultInvalidLink}</p>
              <a href={searchHref} className={buttonClass('main')}>
                {text.bookAnother}
              </a>
            </div>
          </Card>
        )}

        {phase === 'error' && <Failed words={stateWords} onRetry={() => void load(false)} />}

        {phase === 'ready' && booking && (
          <Card title={text.resultTitle}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <StatusLabel tone={statusTone(booking.status)}>{statusLabel(booking.status)}</StatusLabel>
                <span className="text-section font-bold text-ink">
                  {text.bookingReference}: {booking.reference}
                </span>
              </div>

              {/* 3.5.25 (T-49): show only masked email (a***@example.com). */}
              {booking.guest_email_masked && (
                <p className="text-body text-muted">
                  {text.resultEmail}: <span className="font-semibold text-ink">{booking.guest_email_masked}</span>
                </p>
              )}

              {booking.check_in && booking.check_out && (
                <p className="text-body text-ink">
                  {formatShortDate(booking.check_in, state.language)} -{' '}
                  {formatShortDate(booking.check_out, state.language)}
                  {booking.rooms.length > 0 ? ` · ${booking.rooms.map((r) => r.room_name).join(', ')}` : ''}
                </p>
              )}

              {/* 3.5.26 (T-45): exact message when late payment arrived but room is no longer available. */}
              {booking.status === 'paid_needs_rebooking' && <Note>{text.resultNeedsRoomNotice}</Note>}

              {booking.status === 'hold' && (
                <div className="flex flex-col gap-2">
                  {booking.hold_expires_at && (
                    <p className="text-body text-ink">
                      {fill(text.holdExpiresNotice, {
                        time: formatHotelTime(booking.hold_expires_at, hotel.time_zone, state.language),
                      })}
                    </p>
                  )}
                  <p className="text-small text-muted">{text.resultWaitingHint}</p>
                </div>
              )}

              {booking.status === 'expired' && <Note>{text.resultExpiredNotice}</Note>}
              {booking.status === 'cancelled' && <Note>{text.resultCancelledNotice}</Note>}

              {/* 3.5.24 (T-49): paid amount, balance, balance due date and receipt numbers. */}
              <dl className="flex flex-col gap-2 rounded-md border border-outline p-3 text-body">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{text.lineTotal}</dt>
                  <dd className="font-semibold text-ink">{formatRupiah(booking.total_idr)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{text.resultPaid}</dt>
                  <dd className="font-bold text-success">{formatRupiah(booking.paid_idr)}</dd>
                </div>
                {booking.due_idr > 0 && booking.status !== 'cancelled' && booking.status !== 'expired' && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">
                      {nextBalance
                        ? fill(text.resultBalanceDue, { date: formatLongDate(nextBalance.due_date, state.language) })
                        : text.resultBalance}
                    </dt>
                    <dd className="font-semibold text-ink">{formatRupiah(booking.due_idr)}</dd>
                  </div>
                )}
              </dl>

              {booking.receipts.length > 0 && (
                <div className="flex flex-col gap-1">
                  <h2 className="text-body font-bold text-ink">{text.resultReceipts}</h2>
                  <ul className="flex flex-col gap-1 text-small text-ink">
                    {booking.receipts.map((rcp) => (
                      <li key={rcp.receipt_number}>
                        {fill(text.resultReceiptNumber, { number: rcp.receipt_number })} ·{' '}
                        {formatRupiah(rcp.amount_idr)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {actionError && <Note>{actionError}</Note>}

              {/* 3.5.6 & 3.5.20 (T-47): pay/retry link and cancel unpaid hold while status is hold. */}
              <div className="flex flex-wrap gap-3">
                {booking.status === 'hold' && booking.latest_payment_url && (
                  <a href={booking.latest_payment_url} className={buttonClass('main')}>
                    {fill(text.payButton, { amount: formatRupiah(booking.due_idr) })}
                  </a>
                )}
                {booking.status === 'hold' && !booking.latest_payment_url && booking.can_retry_payment && (
                  <Button kind="main" busy={paying} onClick={onRetryPay}>
                    {text.tryPaymentAgain}
                  </Button>
                )}
                {booking.status === 'hold' && !confirmCancel && (
                  <Button kind="second" onClick={() => setConfirmCancel(true)}>
                    {text.cancelHoldButton}
                  </Button>
                )}
                {(booking.status === 'expired' || booking.status === 'cancelled') && (
                  <a href={searchHref} className={buttonClass('main')}>
                    {text.searchAgain}
                  </a>
                )}
                {(booking.status === 'confirmed' || booking.status === 'paid_needs_rebooking') && (
                  <a href={searchHref} className={buttonClass('second')}>
                    {text.bookAnother}
                  </a>
                )}
              </div>

              {confirmCancel && booking.status === 'hold' && (
                <div className="flex flex-col gap-3 rounded-md border border-outline bg-error-soft/40 p-3">
                  <p className="font-semibold text-ink">{text.cancelHoldPrompt}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button kind="danger" busy={cancelling} onClick={onCancelHold}>
                      {text.cancelHoldYes}
                    </Button>
                    <Button kind="second" onClick={() => setConfirmCancel(false)}>
                      {text.cancelHoldNo}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}
      </div>
    </GuestPage>
  );
}
