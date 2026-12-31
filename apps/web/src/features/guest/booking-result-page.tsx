'use client';

// Guest booking page: details, saved prices & cancel rule, added charges, payments, receipts,
// refund status, hold countdown, and cancel/change request dialog (3.5, 4.1 to 4.6, 4.11).
import {
  BALANCE_POLL_INTERVAL_MS,
  BALANCE_POLL_MAX_MS,
  type BookingPageAction,
  resultPollIntervalMs,
} from '@rezervate/domain';
import { fill, formatRupiah, type Language, messages } from '@rezervate/i18n';
import { Button, buttonClass, Card, Dialog, Loading, Note, StatusLabel, TextAreaField } from '@rezervate/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { bookingErrorMessage } from './booking-parts.tsx';
import { formatShortDate } from './date-selector.tsx';
import { GuestHeaderControls } from './guest-controls.tsx';
import { formatLongDate } from './guest-format.ts';
import type { GuestHotelData } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import { useGuestSearch } from './use-guest-search.ts';

type StoredStatus =
  'hold' | 'confirmed' | 'paid_needs_rebooking' | 'checked_in' | 'checked_out' | 'cancelled' | 'expired' | 'no_show';

interface BookingStatusData {
  reference: string;
  status: StoredStatus;
  payment_status: string;
  booking_language?: 'en' | 'id';
  check_in: string | null;
  check_out: string | null;
  nights?: number;
  hotel?: {
    name: string;
    address: string;
    whatsapp: string | null;
    email: string | null;
    check_in_time: string;
    check_out_time: string;
  };
  rooms: {
    id?: number;
    room_name: string;
    rate_name: string;
    nights: number;
    adults: number;
    children: number;
    accommodation_idr?: number;
  }[];
  extras: { id?: number; name: string; quantity: number; total_idr: number }[];
  added_charges?: {
    id: number;
    date: string;
    description: string;
    category: string;
    amount_idr: number;
  }[];
  cancel_rule?: {
    name: string;
    description: string;
    schedule: { from: string | null; until: string | null; refund_percent: number }[];
  };
  actions?: BookingPageAction[];
  can_cancel?: boolean;
  can_request_change?: boolean;
  open_request?: {
    id: number;
    type: 'cancel' | 'change';
    message: string;
    requested_date: string;
    created_at: string;
  } | null;
  last_closed_request?: {
    id: number;
    type: 'cancel' | 'change';
    message: string;
    status: 'open' | 'done' | 'declined';
    reply: string | null;
    closed_at: string | null;
  } | null;
  refund_summary?: {
    state: 'waiting' | 'sent' | 'not_due';
    amount_idr: number;
    sent_at: string | null;
    reference_note: string | null;
  };
  total_idr: number;
  paid_idr: number;
  due_idr: number;
  open_parts_count: number;
  next_part_amount_idr: number;
  next_part_due_date: string | null;
  all_open_amount_idr: number;
  can_pay_balance: boolean;
  can_pay_all: boolean;
  payment_parts: {
    sequence: number;
    label: string;
    amount_idr: number;
    due_date: string;
    status: string;
    paid_at: string | null;
  }[];
  receipts: {
    receipt_number: string;
    amount_idr: number;
    payment_date: string;
    method: string;
    issued_at: string;
    pdf_url: string;
  }[];
  refunds: {
    id: number;
    amount_idr: number;
    processed_at: string;
    reference_note: string;
  }[];
  hold_expires_at: string | null;
  guest_name: string;
  guest_email_masked: string;
  latest_payment_url: string | null;
  can_retry_payment: boolean;
}

interface CancelPreviewData {
  allowed: boolean;
  refund_idr: number;
  percent: number;
  paid_idr: number;
  days_left: number;
}

interface Props {
  data: GuestHotelData;
  initialLanguage: Language;
  token: string;
  slug?: string | undefined;
  returnedFromGateway?: boolean | undefined;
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

function formatIsoDate(iso: string, timeZone: string, language: Language): string {
  try {
    return new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function formatRemaining(expiresIso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.parse(expiresIso) - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function whatsappHref(phone: string | null | undefined, reference: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(`Booking ${reference}`)}`;
}

function newKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function GuestBookingResultPage({ data, initialLanguage, token, slug, returnedFromGateway = false }: Props) {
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
    failed: text.bookingLoadError,
    tryAgain: text.tryAgain,
  };
  const searchHref = slug ? `/?hotel=${encodeURIComponent(slug)}` : '/';
  const signInHref = slug ? `/booking/sign-in?hotel=${encodeURIComponent(slug)}` : '/booking/sign-in';

  const [booking, setBooking] = useState<BookingStatusData | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'invalid' | 'error'>(token ? 'loading' : 'invalid');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [payingMode, setPayingMode] = useState<'none' | 'next' | 'all'>('none');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const userPickedLanguageRef = useRef(false);

  // Cancel / change request modal state (4.5.1 to 4.5.14, 4.6).
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestType, setRequestType] = useState<'cancel' | 'change'>('cancel');
  const [requestMessage, setRequestMessage] = useState('');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [sendingRequest, setSendingRequest] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<CancelPreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // 4.3.13, 4.3.14 (T-96): post-return 3-second polling for up to 2 minutes on balance payments.
  const [balancePolling, setBalancePolling] = useState<boolean>(returnedFromGateway);
  const [balanceTimedOut, setBalanceTimedOut] = useState(false);
  const initialPaidRef = useRef<number | null>(null);

  // 4.4.8 (T-98): per-receipt download loading & failure message while keeping the payment row visible.
  const [downloadingReceipt, setDownloadingReceipt] = useState<string | null>(null);
  const [receiptErrors, setReceiptErrors] = useState<Record<string, string>>({});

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
          const next = (await res.json()) as BookingStatusData;
          if (initialPaidRef.current === null) {
            initialPaidRef.current = next.paid_idr;
            // 4.2.4 (T-73): open in the language of the booking unless the guest manually switched it.
            if (next.booking_language && !userPickedLanguageRef.current) {
              update({ language: next.booking_language });
            }
          } else if (next.paid_idr > initialPaidRef.current || next.due_idr === 0) {
            setBalancePolling(false);
            setBalanceTimedOut(false);
          }
          setBooking(next);
          setPhase('ready');
          return;
        }
        if (res.status === 404) {
          setBooking(null);
          setPhase('invalid');
          return;
        }
        setBooking(null);
        setPhase('error');
      } catch {
        if (!controller.signal.aborted && !silent) {
          setBooking(null);
          setPhase('error');
        }
      }
    },
    [token, update],
  );

  useEffect(() => {
    startedAtRef.current = Date.now();
    initialPaidRef.current = null;
    setBalancePolling(returnedFromGateway);
    setBalanceTimedOut(false);
    void load(false);
    return () => abortRef.current?.abort();
  }, [load, returnedFromGateway]);

  // 4.2.8 (T-93): live countdown clock while booking status is hold.
  useEffect(() => {
    if (phase !== 'ready' || booking?.status !== 'hold' || !booking.hold_expires_at) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [phase, booking?.status, booking?.hold_expires_at]);

  // 3.5.23: while booking status is "hold", poll every 3s for the first 2 minutes, then every 15s.
  useEffect(() => {
    if (phase !== 'ready' || booking?.status !== 'hold') return;
    const delay = resultPollIntervalMs(Date.now() - startedAtRef.current);
    const timer = window.setTimeout(() => {
      void load(true);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [phase, booking, load]);

  // 4.3.13, 4.3.14 (T-96): after returning from a balance payment, poll every 3 seconds for 2 minutes.
  useEffect(() => {
    if (
      !balancePolling ||
      phase !== 'ready' ||
      !booking ||
      (booking.status !== 'confirmed' && booking.status !== 'checked_in') ||
      booking.open_parts_count === 0
    ) {
      return;
    }
    const elapsed = Date.now() - startedAtRef.current;
    if (elapsed >= BALANCE_POLL_MAX_MS) {
      setBalancePolling(false);
      setBalanceTimedOut(true);
      return;
    }
    const timer = window.setTimeout(() => {
      if (Date.now() - startedAtRef.current >= BALANCE_POLL_MAX_MS) {
        setBalancePolling(false);
        setBalanceTimedOut(true);
        return;
      }
      void load(true);
    }, BALANCE_POLL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [balancePolling, phase, booking, load]);

  async function openRequestModal() {
    if (!booking || !token) return;
    setRequestError(null);
    setActionNotice(null);
    const initialAllowCancel = booking.can_cancel !== false;
    const existing = booking.open_request;
    setRequestType(existing ? existing.type : initialAllowCancel ? 'cancel' : 'change');
    setRequestMessage(existing?.message ?? '');
    setRequestOpen(true);
    setLoadingPreview(true);
    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(token)}/cancel-preview`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const preview = (await res.json()) as CancelPreviewData;
        setCancelPreview(preview);
        // 4.5.13 (T-100): from the arrival date, offer ONLY "Change dates or rooms".
        if (!preview.allowed) setRequestType('change');
      }
    } finally {
      setLoadingPreview(false);
    }
  }

  async function onSubmitRequest() {
    if (!token || sendingRequest) return;
    const trimmed = requestMessage.trim();
    if (trimmed.length < 3 || trimmed.length > 1000) {
      setRequestError(text.requestMessageError);
      return;
    }
    setSendingRequest(true);
    setRequestError(null);
    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(token)}/requests`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ type: requestType, message: trimmed }),
      });
      const body = (await res.json().catch(() => null)) as { code?: string } | null;
      if (res.ok) {
        setRequestOpen(false);
        setActionNotice(text.requestSentNotice);
        await load(true);
        return;
      }
      setRequestError(bookingErrorMessage(body?.code, state.language));
    } catch {
      setRequestError(text.bookingLoadError);
    } finally {
      setSendingRequest(false);
    }
  }

  async function onStartPay(payAll: boolean) {
    if (!token || payingMode !== 'none') return;
    setPayingMode(payAll ? 'all' : 'next');
    setActionError(null);
    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(token)}/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': newKey() },
        cache: 'no-store',
        body: JSON.stringify({ pay_all: payAll }),
      });
      const body = (await res.json().catch(() => null)) as { payment_url?: string; code?: string } | null;
      if (res.ok && body?.payment_url) {
        window.location.assign(body.payment_url);
        return;
      }
      setActionError(bookingErrorMessage(body?.code, state.language));
      await load(true);
    } catch {
      setActionError(text.bookingLoadError);
    } finally {
      setPayingMode('none');
    }
  }

  async function onDownloadReceipt(receiptNumber: string, pdfUrl: string) {
    if (downloadingReceipt) return;
    setDownloadingReceipt(receiptNumber);
    setReceiptErrors((prev) => {
      const next = { ...prev };
      delete next[receiptNumber];
      return next;
    });
    try {
      const res = await fetch(pdfUrl, { cache: 'no-store' });
      if (!res.ok) {
        setReceiptErrors((prev) => ({ ...prev, [receiptNumber]: text.receiptFileNotReady }));
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${receiptNumber}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 10_000);
    } catch {
      setReceiptErrors((prev) => ({ ...prev, [receiptNumber]: text.receiptFileNotReady }));
    } finally {
      setDownloadingReceipt(null);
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
      setActionError(text.bookingLoadError);
    } finally {
      setCancelling(false);
    }
  }

  const statusTone = (status: StoredStatus) => {
    if (status === 'confirmed' || status === 'checked_in' || status === 'checked_out') return 'good' as const;
    if (status === 'hold' || status === 'paid_needs_rebooking') return 'waiting' as const;
    return 'bad' as const;
  };

  const actions = new Set<BookingPageAction>(booking?.actions ?? []);
  const hasAction = (a: BookingPageAction) => actions.has(a);
  const nextBalance = booking?.payment_parts.find((part) => part.status === 'pending' && part.amount_idr > 0) ?? null;
  const hotelWaLink = booking ? whatsappHref(booking.hotel?.whatsapp ?? hotel.whatsapp, booking.reference) : null;
  const nightsCount = booking?.nights ?? booking?.rooms[0]?.nights ?? 0;
  const nightsLabel =
    nightsCount === 1 ? text.nightsOne : fill(text.nightsMany, { count: String(Math.max(0, nightsCount)) });
  const canOfferCancelOption = cancelPreview ? cancelPreview.allowed : booking?.can_cancel !== false;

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
          onLanguageChange={(language) => {
            userPickedLanguageRef.current = true;
            update({ language });
          }}
          onCurrencyChange={(currency) => update({ currency })}
        />
      }
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4 py-2 sm:py-4">
        {phase === 'loading' && <Loading words={stateWords} onRetry={() => void load(false)} />}

        {/* 4.1.6 (T-70): Invalid, replaced, or expired link shows exact message, Sign in button, and zero booking data. */}
        {phase === 'invalid' && (
          <Card title={text.resultTitle}>
            <div className="flex flex-col items-start gap-3">
              <p className="text-body text-ink">{text.resultInvalidLink}</p>
              <div className="flex flex-wrap gap-3">
                <a href={signInHref} className={buttonClass('main')}>
                  {text.signInButton}
                </a>
                <a href={searchHref} className={buttonClass('second')}>
                  {text.bookAnother}
                </a>
              </div>
            </div>
          </Card>
        )}

        {/* 4.2.10 (T-94): API failure shows exact fallback message, Try again button, and NO amounts. */}
        {phase === 'error' && (
          <Card title={text.resultTitle}>
            <div className="flex flex-col items-start gap-3">
              <p className="text-body text-ink" role="alert">
                {text.bookingLoadError}
              </p>
              <Button kind="main" onClick={() => void load(false)}>
                {text.tryAgain}
              </Button>
            </div>
          </Card>
        )}

        {phase === 'ready' && booking && (
          <Card title={text.resultTitle}>
            <div className="flex flex-col gap-4">
              {/* 1. Booking number and exact 8-status name (4.2.5, T-73). */}
              <div className="flex flex-wrap items-center gap-3">
                <StatusLabel tone={statusTone(booking.status)}>{text.resultStatus[booking.status]}</StatusLabel>
                <span className="text-section font-bold text-ink">
                  {text.bookingReference}: {booking.reference}
                </span>
              </div>

              {booking.guest_email_masked && (
                <p className="text-body text-muted">
                  {text.resultEmail}: <span className="font-semibold text-ink">{booking.guest_email_masked}</span>
                </p>
              )}

              {/* 4.2.9 (T-93): exact 3.5.26 message for paid_needs_rebooking, NO Pay button. */}
              {booking.status === 'paid_needs_rebooking' && <Note>{text.resultNeedsRoomNotice}</Note>}

              {/* 4.2.8 (T-93): time remaining and expiry for hold. */}
              {booking.status === 'hold' && (
                <div className="flex flex-col gap-2 rounded-md border border-outline bg-info-soft/30 p-3">
                  {booking.hold_expires_at && (
                    <>
                      <p className="text-body font-bold text-ink">
                        {fill(text.holdTimeLeft, { time: formatRemaining(booking.hold_expires_at, nowMs) })}
                      </p>
                      <p className="text-small text-muted">
                        {fill(text.holdExpiresNotice, {
                          time: formatHotelTime(booking.hold_expires_at, hotel.time_zone, state.language),
                        })}
                      </p>
                    </>
                  )}
                  <p className="text-small text-muted">{text.resultWaitingHint}</p>
                </div>
              )}

              {balancePolling &&
                (booking.status === 'confirmed' || booking.status === 'checked_in') &&
                booking.open_parts_count > 0 && <Note>{text.balancePollingHint}</Note>}
              {balanceTimedOut && <Note>{text.balanceWaitTimeout}</Note>}

              {booking.status === 'expired' && <Note>{text.resultExpiredNotice}</Note>}

              {/* 4.5.17 (T-83): Cancelled status shows refund state (waiting, sent with date, or not due) and no Pay button. */}
              {booking.status === 'cancelled' && (
                <div className="flex flex-col gap-2">
                  <Note>{text.resultCancelledNotice}</Note>
                  {booking.refund_summary && (
                    <div className="rounded-md border border-outline bg-surface p-3 text-body font-semibold text-ink">
                      {booking.refund_summary.state === 'waiting' &&
                        fill(text.refundStateWaiting, { amount: formatRupiah(booking.refund_summary.amount_idr) })}
                      {booking.refund_summary.state === 'sent' &&
                        fill(text.refundStateSent, {
                          amount: formatRupiah(booking.refund_summary.amount_idr),
                          date: booking.refund_summary.sent_at
                            ? formatIsoDate(booking.refund_summary.sent_at, hotel.time_zone, state.language)
                            : '',
                        })}
                      {booking.refund_summary.state === 'not_due' && text.refundStateNotDue}
                    </div>
                  )}
                </div>
              )}

              {/* 2. Stay summary: dates, nights, each room's type/rate/guests, and extras (4.2.1, 4.2.6, T-92). */}
              <div className="flex flex-col gap-2 rounded-md border border-outline p-3">
                <h2 className="text-body font-bold text-ink">{text.stayDetailsTitle}</h2>
                {booking.check_in && booking.check_out && (
                  <p className="text-body text-ink">
                    {formatShortDate(booking.check_in, state.language)} -{' '}
                    {formatShortDate(booking.check_out, state.language)} ({nightsLabel})
                  </p>
                )}
                {booking.rooms.length > 0 && (
                  <ul className="flex flex-col gap-2 text-small">
                    {booking.rooms.map((room) => (
                      <li
                        key={room.id ?? `${room.room_name}-${room.rate_name}-${room.adults}-${room.children}`}
                        className="flex flex-wrap items-center justify-between gap-2 border-t border-outline/60 pt-2"
                      >
                        <div className="flex flex-col">
                          <span className="font-semibold text-ink">{room.room_name}</span>
                          {room.rate_name && <span className="text-muted">{room.rate_name}</span>}
                        </div>
                        <span className="text-muted">
                          {fill(text.roomAdultsChildren, {
                            adults: String(room.adults),
                            children: String(room.children),
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {booking.extras.length > 0 && (
                  <div className="border-t border-outline/60 pt-2 text-small">
                    <p className="font-semibold text-ink">{text.extrasTitle}</p>
                    <ul className="mt-1 flex flex-col gap-1">
                      {booking.extras.map((ex) => (
                        <li
                          key={ex.id ?? `${ex.name}-${ex.quantity}-${ex.total_idr}`}
                          className="flex justify-between gap-4"
                        >
                          <span>
                            {ex.name} x {ex.quantity}
                          </span>
                          <span className="font-semibold">{formatRupiah(ex.total_idr)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* 4.2.7 (T-92): Staff-added charges posted after booking with date and amount. */}
              {booking.added_charges && booking.added_charges.length > 0 && (
                <div className="flex flex-col gap-2 rounded-md border border-outline p-3">
                  <h2 className="text-body font-bold text-ink">{text.addedChargesTitle}</h2>
                  <ul className="flex flex-col gap-2 text-small">
                    {booking.added_charges.map((chg) => (
                      <li key={chg.id} className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-col">
                          <span className="font-semibold text-ink">{chg.description}</span>
                          <span className="text-muted">{formatLongDate(chg.date, state.language)}</span>
                        </div>
                        <span className="font-semibold text-ink">{formatRupiah(chg.amount_idr)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 3. Money summary: saved total, net paid (payments - refunds), balance and due date (4.2.2, 4.2.3, T-72). */}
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
                    <dd className="whitespace-nowrap font-semibold text-ink">{formatRupiah(booking.due_idr)}</dd>
                  </div>
                )}
              </dl>

              {/* 4.5.14 (T-100): Open guest request with type, time, text, and button to change the text. */}
              {booking.open_request && (
                <div className="flex flex-col gap-2 rounded-md border border-outline bg-info-soft/30 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-body font-bold text-ink">{text.openRequestTitle}</h2>
                    <StatusLabel tone="waiting">{text.requestStatusLabels.open}</StatusLabel>
                  </div>
                  <p className="text-small font-semibold text-ink">
                    {booking.open_request.type === 'cancel' ? text.requestTypeCancel : text.requestTypeChange} ·{' '}
                    {formatHotelTime(booking.open_request.created_at, hotel.time_zone, state.language)}
                  </p>
                  <p className="text-body text-ink">{booking.open_request.message}</p>
                  {booking.status === 'confirmed' && (
                    <div>
                      <Button kind="second" onClick={() => void openRequestModal()}>
                        {text.editRequestButton}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {!booking.open_request && booking.last_closed_request && (
                <div className="flex flex-col gap-1 rounded-md border border-outline p-3 text-small">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-ink">{text.requestClosedTitle}</span>
                    <StatusLabel tone={booking.last_closed_request.status === 'done' ? 'good' : 'bad'}>
                      {text.requestStatusLabels[booking.last_closed_request.status]}
                    </StatusLabel>
                  </div>
                  {booking.last_closed_request.reply && (
                    <p className="text-body text-ink">{booking.last_closed_request.reply}</p>
                  )}
                </div>
              )}

              {/* 6. Saved cancel rule with calendar dates (4.2.2, T-72). */}
              {booking.cancel_rule && (booking.cancel_rule.schedule.length > 0 || booking.cancel_rule.description) && (
                <div className="flex flex-col gap-2 rounded-md border border-outline p-3 text-small">
                  <h2 className="text-body font-bold text-ink">{text.cancelRuleTitle}</h2>
                  {booking.cancel_rule.name && <p className="font-semibold text-ink">{booking.cancel_rule.name}</p>}
                  {booking.cancel_rule.schedule.length > 0 && (
                    <ul className="flex flex-col gap-1 text-ink">
                      {booking.cancel_rule.schedule.map((step) => (
                        <li key={`${step.from ?? 'start'}-${step.until ?? 'end'}-${step.refund_percent}`}>
                          {!step.from && step.until && step.refund_percent > 0
                            ? fill(text.cancelBefore, {
                                date: formatLongDate(step.until, state.language),
                                percent: String(step.refund_percent),
                              })
                            : step.from && step.until && step.refund_percent > 0
                              ? fill(text.cancelRange, {
                                  from: formatLongDate(step.from, state.language),
                                  until: formatLongDate(step.until, state.language),
                                  percent: String(step.refund_percent),
                                })
                              : step.from && step.refund_percent === 0
                                ? fill(text.cancelFromNone, { from: formatLongDate(step.from, state.language) })
                                : text.cancelNone}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* 5. Receipts & sent refunds (shown only for statuses that include receipts per 4.2.5 table). */}
              {hasAction('receipts') && (booking.receipts.length > 0 || booking.refunds.length > 0) && (
                <div className="flex flex-col gap-2">
                  <h2 className="text-body font-bold text-ink">{text.resultReceipts}</h2>
                  <ul className="flex flex-col gap-2 text-small text-ink">
                    {booking.receipts.map((rcp) => (
                      <li
                        key={rcp.receipt_number}
                        className="flex flex-col gap-2 rounded-md border border-outline px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-col">
                            <span className="font-semibold text-ink">
                              {fill(text.resultReceiptNumber, { number: rcp.receipt_number })}
                            </span>
                            <span className="text-muted">
                              {formatLongDate(rcp.payment_date, state.language)} · {formatRupiah(rcp.amount_idr)}
                            </span>
                          </div>
                          <Button
                            kind="second"
                            busy={downloadingReceipt === rcp.receipt_number}
                            onClick={() => void onDownloadReceipt(rcp.receipt_number, rcp.pdf_url)}
                          >
                            {downloadingReceipt === rcp.receipt_number ? text.downloadingReceipt : text.downloadReceipt}
                          </Button>
                        </div>
                        {receiptErrors[rcp.receipt_number] && (
                          <p className="text-small font-semibold text-error" role="alert">
                            {receiptErrors[rcp.receipt_number]}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  {booking.refunds.length > 0 && (
                    <div className="mt-2 flex flex-col gap-2">
                      <h3 className="text-small font-bold text-ink">{text.refundsTitle}</h3>
                      <ul className="flex flex-col gap-2 text-small text-ink">
                        {booking.refunds.map((ref) => (
                          <li
                            key={ref.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-outline bg-info-soft/30 px-3 py-2"
                          >
                            <div className="flex flex-col">
                              <span className="font-semibold text-ink">
                                {fill(text.refundRowLabel, {
                                  date: formatIsoDate(ref.processed_at, hotel.time_zone, state.language),
                                })}
                              </span>
                              {ref.reference_note && (
                                <span className="text-muted">
                                  {fill(text.refundReference, { reference: ref.reference_note })}
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-ink">-{formatRupiah(ref.amount_idr)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {actionNotice && <Note>{actionNotice}</Note>}
              {actionError && <Note>{actionError}</Note>}

              {/* Exact action buttons per 4.2.5 status table (T-73, T-81, T-93). */}
              <div className="flex flex-wrap gap-3">
                {hasAction('pay') && booking.latest_payment_url && (
                  <a href={booking.latest_payment_url} className={buttonClass('main')}>
                    {fill(text.payButton, { amount: formatRupiah(booking.due_idr) })}
                  </a>
                )}
                {hasAction('pay') && !booking.latest_payment_url && booking.can_retry_payment && (
                  <Button kind="main" busy={payingMode === 'next'} onClick={() => void onStartPay(false)}>
                    {text.tryPaymentAgain}
                  </Button>
                )}

                {hasAction('pay_balance') && booking.can_pay_balance && booking.next_part_amount_idr > 0 && (
                  <Button kind="main" busy={payingMode === 'next'} onClick={() => void onStartPay(false)}>
                    {booking.can_pay_all
                      ? fill(text.payNextPartButton, { amount: formatRupiah(booking.next_part_amount_idr) })
                      : fill(text.payButton, { amount: formatRupiah(booking.next_part_amount_idr) })}
                  </Button>
                )}
                {hasAction('pay_balance') &&
                  booking.can_pay_balance &&
                  booking.can_pay_all &&
                  booking.all_open_amount_idr > 0 && (
                    <Button kind="second" busy={payingMode === 'all'} onClick={() => void onStartPay(true)}>
                      {fill(text.payAllPartsButton, { amount: formatRupiah(booking.all_open_amount_idr) })}
                    </Button>
                  )}

                {hasAction('cancel') && booking.can_cancel !== false && !confirmCancel && (
                  <Button kind="second" onClick={() => setConfirmCancel(true)}>
                    {text.cancelHoldButton}
                  </Button>
                )}

                {hasAction('online_check_in') && (
                  <Button kind="second" onClick={() => setActionNotice(text.onlineCheckInSoon)}>
                    {text.onlineCheckInButton}
                  </Button>
                )}

                {hasAction('ask_cancel_or_change') && (
                  <Button kind="second" onClick={() => void openRequestModal()}>
                    {text.askCancelOrChange}
                  </Button>
                )}

                {hasAction('whatsapp') && hotelWaLink && (
                  <a href={hotelWaLink} target="_blank" rel="noopener noreferrer" className={buttonClass('second')}>
                    {text.whatsappHotel}
                  </a>
                )}

                {hasAction('book_again') && (
                  <a href={searchHref} className={buttonClass('main')}>
                    {text.bookAgain}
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

              {/* Hotel contact summary (4.2.1). */}
              {booking.hotel && (
                <div className="border-t border-outline pt-3 text-small text-muted">
                  <span className="font-semibold text-ink">{text.hotelContactTitle}:</span> {booking.hotel.name}
                  {booking.hotel.address ? ` · ${booking.hotel.address}` : ''}
                  {booking.hotel.email ? ` · ${booking.hotel.email}` : ''}
                  {booking.hotel.whatsapp ? ` · ${booking.hotel.whatsapp}` : ''}
                </div>
              )}
            </div>
          </Card>
        )}
      </div>

      {/* Request to cancel or change dialog (4.5.1 to 4.5.14, 4.6.1, 4.11.2, 4.11.5). */}
      <Dialog
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        closeText={text.backToBookingButton}
        title={text.requestModalTitle}
      >
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="text-body font-semibold text-ink">{text.requestTypeLabel}</legend>
            {canOfferCancelOption && (
              <label className="flex cursor-pointer items-center gap-2 text-body text-ink">
                <input
                  type="radio"
                  name="booking-request-type"
                  checked={requestType === 'cancel'}
                  onChange={() => setRequestType('cancel')}
                />
                <span>{text.requestTypeCancel}</span>
              </label>
            )}
            <label className="flex cursor-pointer items-center gap-2 text-body text-ink">
              <input
                type="radio"
                name="booking-request-type"
                checked={requestType === 'change'}
                onChange={() => setRequestType('change')}
              />
              <span>{text.requestTypeChange}</span>
            </label>
          </fieldset>

          {/* 4.5.1 & 4.5.8: Refund today shows ONLY when "Cancel the booking" is selected. */}
          {requestType === 'cancel' && canOfferCancelOption && (
            <div className="rounded-md border border-outline bg-info-soft/30 p-3 text-body font-semibold text-ink">
              {loadingPreview
                ? text.loadingRooms
                : cancelPreview
                  ? fill(text.refundTodayLabel, {
                      amount: formatRupiah(cancelPreview.refund_idr),
                      percent: String(cancelPreview.percent),
                    })
                  : null}
            </div>
          )}

          <TextAreaField
            label={text.requestMessageLabel}
            hint={text.requestMessageHint}
            value={requestMessage}
            maxLength={1000}
            onChange={(e) => setRequestMessage(e.target.value)}
          />

          {requestError && <Note>{requestError}</Note>}

          <div className="flex flex-wrap justify-end gap-2">
            <Button kind="second" onClick={() => setRequestOpen(false)}>
              {text.backToBookingButton}
            </Button>
            <Button kind="main" busy={sendingRequest} onClick={() => void onSubmitRequest()}>
              {sendingRequest ? text.sendingRequest : text.sendRequestButton}
            </Button>
          </div>
        </div>
      </Dialog>
    </GuestPage>
  );
}
