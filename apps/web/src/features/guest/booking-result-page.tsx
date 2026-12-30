'use client';

// Guest payment result, balance payments and receipts page (3.5.20 to 3.5.27, 4.3, 4.4, T-45, T-47, T-49, T-74 to T-78, T-95 to T-98).
import { BALANCE_POLL_INTERVAL_MS, BALANCE_POLL_MAX_MS, resultPollIntervalMs } from '@rezervate/domain';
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
  booking_language?: 'en' | 'id';
  check_in: string | null;
  check_out: string | null;
  rooms: { room_name: string; rate_name: string; nights: number; adults: number; children: number }[];
  extras: { name: string; quantity: number; total_idr: number }[];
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
    failed: text.loadError,
    tryAgain: text.tryAgain,
  };
  const searchHref = slug ? `/?hotel=${encodeURIComponent(slug)}` : '/';

  const [booking, setBooking] = useState<BookingStatusData | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'invalid' | 'error'>(token ? 'loading' : 'invalid');
  const [actionError, setActionError] = useState<string | null>(null);
  const [payingMode, setPayingMode] = useState<'none' | 'next' | 'all'>('none');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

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
          } else if (next.paid_idr > initialPaidRef.current || next.due_idr === 0) {
            setBalancePolling(false);
            setBalanceTimedOut(false);
          }
          setBooking(next);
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
    initialPaidRef.current = null;
    setBalancePolling(returnedFromGateway);
    setBalanceTimedOut(false);
    void load(false);
    return () => abortRef.current?.abort();
  }, [load, returnedFromGateway]);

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
      setActionError(text.loadError);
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
      // 4.4.8 (T-98): keep the payment row and show "The file is not ready. Try again."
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

              {/* 4.3.13 & 4.3.14 (T-96): post-return balance status polling & exact timeout notice. */}
              {balancePolling &&
                (booking.status === 'confirmed' || booking.status === 'checked_in') &&
                booking.open_parts_count > 0 && <Note>{text.balancePollingHint}</Note>}
              {balanceTimedOut && <Note>{text.balanceWaitTimeout}</Note>}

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

              {/* Payment schedule parts */}
              {booking.payment_parts.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h2 className="text-body font-bold text-ink">{text.paymentScheduleTitle}</h2>
                  <ul className="flex flex-col gap-2">
                    {booking.payment_parts.map((part) => {
                      const statusText = text.partStatus[part.status as keyof typeof text.partStatus] ?? part.status;
                      return (
                        <li
                          key={part.sequence}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-outline px-3 py-2 text-small"
                        >
                          <div className="flex flex-col">
                            <span className="font-semibold text-ink">{part.label}</span>
                            <span className="text-muted">{formatLongDate(part.due_date, state.language)}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-semibold text-ink">{formatRupiah(part.amount_idr)}</span>
                            <StatusLabel
                              tone={part.status === 'paid' ? 'good' : part.status === 'pending' ? 'waiting' : 'bad'}
                            >
                              {statusText}
                            </StatusLabel>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* 4.4.1 to 4.4.8 (T-78, T-98): receipts list with PDF download and graceful error keeping the row visible. */}
              {(booking.receipts.length > 0 || booking.refunds.length > 0) && (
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

                  {/* 4.4.7 (T-98): show each refund sent by staff with date, amount and bank reference. */}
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

              {actionError && <Note>{actionError}</Note>}

              {/* Action buttons: hold payment/cancel (3.5.6, 3.5.20) + balance payment (4.3.1, 4.3.2, T-74, T-75, T-95). */}
              <div className="flex flex-wrap gap-3">
                {booking.status === 'hold' && booking.latest_payment_url && (
                  <a href={booking.latest_payment_url} className={buttonClass('main')}>
                    {fill(text.payButton, { amount: formatRupiah(booking.due_idr) })}
                  </a>
                )}
                {booking.status === 'hold' && !booking.latest_payment_url && booking.can_retry_payment && (
                  <Button kind="main" busy={payingMode === 'next'} onClick={() => void onStartPay(false)}>
                    {text.tryPaymentAgain}
                  </Button>
                )}
                {booking.status === 'hold' && !confirmCancel && (
                  <Button kind="second" onClick={() => setConfirmCancel(true)}>
                    {text.cancelHoldButton}
                  </Button>
                )}

                {/* 4.3.1 (T-74): Pay button with amount of the next open part on confirmed/checked-in bookings. */}
                {booking.can_pay_balance && booking.next_part_amount_idr > 0 && (
                  <Button kind="main" busy={payingMode === 'next'} onClick={() => void onStartPay(false)}>
                    {booking.can_pay_all
                      ? fill(text.payNextPartButton, { amount: formatRupiah(booking.next_part_amount_idr) })
                      : fill(text.payButton, { amount: formatRupiah(booking.next_part_amount_idr) })}
                  </Button>
                )}

                {/* 4.3.2 (T-75): Pay all open parts in 1 payment when 2 or more parts are open. */}
                {booking.can_pay_balance && booking.can_pay_all && booking.all_open_amount_idr > 0 && (
                  <Button kind="second" busy={payingMode === 'all'} onClick={() => void onStartPay(true)}>
                    {fill(text.payAllPartsButton, { amount: formatRupiah(booking.all_open_amount_idr) })}
                  </Button>
                )}

                {(booking.status === 'expired' || booking.status === 'cancelled') && (
                  <a href={searchHref} className={buttonClass('main')}>
                    {text.searchAgain}
                  </a>
                )}
                {(booking.status === 'confirmed' ||
                  booking.status === 'checked_in' ||
                  booking.status === 'paid_needs_rebooking') && (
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
