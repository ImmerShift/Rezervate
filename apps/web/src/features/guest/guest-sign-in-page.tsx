'use client';

// Optional guest account sign-in and booking list (4.1.6, 4.7, A12, A13, A15, A16, 4.11.2, 4.11.5).
import { formatRupiah, type Language, messages } from '@rezervate/i18n';
import { Button, buttonClass, Card, Empty, Note, StatusLabel, TextField } from '@rezervate/ui';
import { useCallback, useEffect, useState } from 'react';
import { GuestHeaderControls } from './guest-controls.tsx';
import type { GuestHotelData } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import { useGuestSearch } from './use-guest-search.ts';
import { useTurnstile } from './use-turnstile.ts';

interface GuestBookingRow {
  reference: string;
  hotel: string;
  check_in: string | null;
  check_out: string | null;
  status: string;
  total_idr: number;
  booking_token: string;
}

interface Props {
  data: GuestHotelData;
  initialLanguage: Language;
  slug?: string | undefined;
}

export function GuestSignInPage({ data, initialLanguage, slug }: Props) {
  const { hotel, currencies, languages, limits, turnstile_site_key: turnstileSiteKey } = data;
  const { state, update } = useGuestSearch({
    initialLanguage,
    currencies,
    maxRooms: limits.max_rooms,
    today: hotel.today,
    slug,
  });
  const text = messages(state.language).guest;

  const [step, setStep] = useState<'email' | 'code' | 'bookings'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [bookings, setBookings] = useState<GuestBookingRow[]>([]);
  const [signedEmail, setSignedEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // 4.11.2: the request for a sign in code needs the spam check.
  const {
    ref: turnstileRef,
    reset: resetTurnstile,
    token: turnstileToken,
  } = useTurnstile(turnstileSiteKey, step === 'email');

  const loadBookings = useCallback(async () => {
    const res = await fetch('/api/public/me/bookings', { cache: 'no-store' });
    if (!res.ok) return false;
    const body = (await res.json()) as { email: string; items: GuestBookingRow[] };
    setSignedEmail(body.email);
    setBookings(body.items);
    setStep('bookings');
    return true;
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const authErrorText = (codeStr?: string) =>
    text.guestAuthErrors[codeStr as keyof typeof text.guestAuthErrors] ?? text.bookingLoadError;

  async function onSendCode(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !email.trim() || !turnstileToken) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/public/auth/code', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), turnstile_token: turnstileToken }),
      });
      const body = (await res.json().catch(() => null)) as { code?: string } | null;
      if (res.ok) {
        setStep('code');
        setNotice(text.guestCodeSent);
        return;
      }
      // 4.7.3: the address has a code already. Let the guest type it.
      if (body?.code === 'CODE_WAIT') {
        setStep('code');
        setNotice(text.guestCodeWait);
        return;
      }
      setError(authErrorText(body?.code));
    } catch {
      setError(text.bookingLoadError);
    } finally {
      setBusy(false);
      resetTurnstile();
    }
  }

  async function onVerifyCode(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !/^\d{6}$/.test(code.trim())) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/public/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      });
      const body = (await res.json().catch(() => null)) as { code?: string } | null;
      if (res.ok) {
        await loadBookings();
        return;
      }
      setError(authErrorText(body?.code));
    } catch {
      setError(text.bookingLoadError);
    } finally {
      setBusy(false);
    }
  }

  async function onSignOut() {
    setBusy(true);
    try {
      await fetch('/api/public/auth/logout', { method: 'POST' });
      setBookings([]);
      setSignedEmail('');
      setCode('');
      setStep('email');
    } finally {
      setBusy(false);
    }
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
      <div className="mx-auto flex max-w-2xl flex-col gap-4 py-2 sm:py-4">
        {step !== 'bookings' ? (
          <Card title={text.guestSignInTitle}>
            <div className="flex flex-col gap-4">
              <p className="text-body text-muted">{text.guestSignInIntro}</p>
              {notice && <Note>{notice}</Note>}
              {error && <Note>{error}</Note>}

              {step === 'email' ? (
                <form onSubmit={(e) => void onSendCode(e)} className="flex flex-col gap-3">
                  <TextField
                    label={text.email}
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {turnstileSiteKey && <div ref={turnstileRef} />}
                  <div>
                    <Button type="submit" kind="main" busy={busy} disabled={!turnstileToken}>
                      {text.guestSendCode}
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={(e) => void onVerifyCode(e)} className="flex flex-col gap-3">
                  <TextField
                    label={text.guestCodeLabel}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" kind="main" busy={busy}>
                      {text.guestVerifyCode}
                    </Button>
                    <Button kind="second" onClick={() => setStep('email')}>
                      {text.changeSearch}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </Card>
        ) : (
          <Card title={text.guestMyBookingsTitle}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-small text-muted">{signedEmail}</p>
                <Button kind="second" busy={busy} onClick={() => void onSignOut()}>
                  {text.guestSignOut}
                </Button>
              </div>
              {bookings.length === 0 ? (
                <Empty message={text.guestNoBookings} />
              ) : (
                <ul className="flex flex-col gap-2">
                  {bookings.map((item) => {
                    const href = `/booking/result?token=${encodeURIComponent(item.booking_token)}${slug ? `&hotel=${encodeURIComponent(slug)}` : ''}`;
                    const label = text.resultStatus[item.status as keyof typeof text.resultStatus] ?? item.status;
                    return (
                      <li
                        key={item.reference}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline p-3"
                      >
                        <div className="flex flex-col gap-1">
                          <span className="font-bold text-ink">{item.reference}</span>
                          <span className="text-small text-muted">
                            {item.hotel}
                            {item.check_in ? ` · ${item.check_in}` : ''} · {formatRupiah(item.total_idr)}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <StatusLabel tone={item.status === 'confirmed' ? 'good' : 'waiting'}>{label}</StatusLabel>
                          <a href={href} className={buttonClass('second')}>
                            {text.guestOpenBooking}
                          </a>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>
        )}
      </div>
    </GuestPage>
  );
}
