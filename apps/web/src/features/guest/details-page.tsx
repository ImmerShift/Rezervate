'use client';

// Guest details page (Step 2 of 3: 3.3.8 to 3.3.15, 23.5.2, T-19 to T-21).
import { guestDetailsFaults, suggestEmail } from '@rezervate/domain';
import { fill, type Language, messages } from '@rezervate/i18n';
import { Button, buttonClass, Card, Loading, Note, SelectField, TextAreaField, TextField } from '@rezervate/ui';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BookingSteps } from './booking-parts.tsx';
import { defaultDialPrefix } from './cart-state.ts';
import { CurrencyEstimateNotice, GuestHeaderControls } from './guest-controls.tsx';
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

const COUNTRIES: { code: string; name: string }[] = [
  { code: 'ID', name: 'Indonesia' },
  { code: 'AU', name: 'Australia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'JP', name: 'Japan' },
  { code: 'KR', name: 'South Korea' },
  { code: 'CA', name: 'Canada' },
  { code: 'IN', name: 'India' },
  { code: 'TH', name: 'Thailand' },
  { code: 'PH', name: 'Philippines' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'IT', name: 'Italy' },
  { code: 'ES', name: 'Spain' },
  { code: 'SE', name: 'Sweden' },
  { code: 'CN', name: 'China' },
  { code: 'HK', name: 'Hong Kong' },
  { code: 'TW', name: 'Taiwan' },
];

// shortcut: decodes Google ID token payload client-side for name/email prefill only; verify server-side if guest accounts are added later.
function decodeGoogleJwt(credential: string): { name?: string; email?: string } | null {
  try {
    const part = credential.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      Array.from(atob(base64), (ch) => `%${ch.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''),
    );
    const parsed = JSON.parse(json) as { name?: unknown; email?: unknown };
    return {
      ...(typeof parsed.name === 'string' ? { name: parsed.name } : {}),
      ...(typeof parsed.email === 'string' ? { email: parsed.email } : {}),
    };
  } catch {
    return null;
  }
}

export function GuestDetailsPage({ data, initialLanguage, params, slug }: Props) {
  const { hotel, currencies, languages, limits, google_client_id: googleClientId } = data;
  const router = useRouter();
  const { state, update } = useGuestSearch({
    initialLanguage,
    currencies,
    maxRooms: limits.max_rooms,
    today: hotel.today,
    slug,
    urlParams: params,
  });
  const { cart, hydrated, updateDetails } = useGuestCart(slug, limits.max_rooms);

  const text = messages(state.language).guest;
  const stateWords = {
    loading: text.loadingRooms,
    noAnswer: text.loadTimeout,
    failed: text.loadError,
    tryAgain: text.tryAgain,
  };

  const queryString = toSearchQuery(state, slug);
  const hotelQuery = slug ? `?hotel=${encodeURIComponent(slug)}` : '';
  const searchHref = `/${hotelQuery}`;
  const cartHref = `/cart?${queryString}`;
  const reviewHref = `/review-booking?${queryString}`;
  const privacyHref = `/privacy${hotelQuery}`;

  const [emailSuggestion, setEmailSuggestion] = useState<string | null>(null);
  const [faults, setFaults] = useState<string[]>([]);
  const [googleNotice, setGoogleNotice] = useState(false);
  const phoneInitRef = useRef(false);
  const googleButtonRef = useRef<HTMLDivElement>(null);

  // 3.3.11: prefill WhatsApp country calling code from browser locale on a fresh form.
  useEffect(() => {
    if (!hydrated || phoneInitRef.current) return;
    phoneInitRef.current = true;
    if (!cart.details.phone) {
      updateDetails({ phone: defaultDialPrefix(navigator.language) });
    }
  }, [hydrated, cart.details.phone, updateDetails]);

  // 3.3.10: optional Sign in with Google fills full name and email when google_client_id is configured.
  useEffect(() => {
    if (!googleClientId || !hydrated || !googleButtonRef.current) return;
    const container = googleButtonRef.current;

    const initGsi = () => {
      const gsi = (
        window as Window & {
          google?: {
            accounts?: {
              id?: {
                initialize: (opts: {
                  client_id: string;
                  callback: (response: { credential?: string }) => void;
                }) => void;
                renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
              };
            };
          };
        }
      ).google?.accounts?.id;
      if (!gsi) return;
      gsi.initialize({
        client_id: googleClientId,
        callback: (response) => {
          if (!response.credential) return;
          const profile = decodeGoogleJwt(response.credential);
          if (!profile) return;
          updateDetails({
            ...(profile.name ? { full_name: profile.name } : {}),
            ...(profile.email ? { email: profile.email } : {}),
          });
          setEmailSuggestion(null);
          setFaults((prev) => prev.filter((item) => item !== 'full_name' && item !== 'email'));
          setGoogleNotice(true);
        },
      });
      container.innerHTML = '';
      gsi.renderButton(container, { theme: 'outline', size: 'large', text: 'continue_with' });
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-rzv-gsi="1"]');
    if (existing) {
      initGsi();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.rzvGsi = '1';
    script.onload = initGsi;
    document.head.appendChild(script);
  }, [googleClientId, hydrated, updateDetails]);

  const fieldError = (name: keyof typeof text.fieldErrors) =>
    faults.includes(name) ? text.fieldErrors[name] : undefined;

  function clearFault(name: string) {
    setFaults((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : prev));
  }

  function onEmailBlur() {
    setEmailSuggestion(suggestEmail(cart.details.email));
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const bad = guestDetailsFaults(cart.details, false);
    if (bad.length > 0) {
      setFaults(bad);
      return;
    }
    setFaults([]);
    router.push(reviewHref);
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
        <BookingSteps step={2} language={state.language} />

        <CurrencyEstimateNotice language={state.language} currency={state.currency} />

        {!hydrated ? (
          <Loading words={stateWords} onRetry={() => {}} />
        ) : cart.rooms.length === 0 ? (
          <Card title={text.detailsTitle}>
            <div className="flex flex-col items-start gap-3">
              <p>{text.cartEmpty}</p>
              <a href={searchHref} className={buttonClass('main')}>
                {text.backToSearch}
              </a>
            </div>
          </Card>
        ) : (
          <Card title={text.detailsTitle}>
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
              <p className="text-body text-muted">{text.detailsIntro}</p>

              {googleClientId && (
                <div className="flex flex-col items-start gap-2">
                  <div ref={googleButtonRef} />
                  {googleNotice && <Note>{text.googleFilled}</Note>}
                </div>
              )}

              <TextField
                label={text.fullName}
                name="full_name"
                autoComplete="name"
                required
                maxLength={160}
                value={cart.details.full_name}
                error={fieldError('full_name')}
                onChange={(event) => {
                  clearFault('full_name');
                  updateDetails({ full_name: event.target.value });
                }}
              />

              <div className="flex flex-col gap-1.5">
                <TextField
                  label={text.email}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={190}
                  value={cart.details.email}
                  error={fieldError('email')}
                  onChange={(event) => {
                    clearFault('email');
                    setEmailSuggestion(null);
                    updateDetails({ email: event.target.value });
                  }}
                  onBlur={onEmailBlur}
                />
                {emailSuggestion && (
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        updateDetails({ email: emailSuggestion });
                        setEmailSuggestion(null);
                        clearFault('email');
                      }}
                      className="text-small font-semibold text-link underline"
                    >
                      {fill(text.emailSuggestion, { email: emailSuggestion })}
                    </button>
                  </div>
                )}
              </div>

              <TextField
                label={text.whatsappNumber}
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                maxLength={40}
                hint={text.whatsappHint}
                value={cart.details.phone}
                error={fieldError('phone')}
                onChange={(event) => {
                  clearFault('phone');
                  updateDetails({ phone: event.target.value });
                }}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SelectField
                  label={text.country}
                  name="country_code"
                  value={cart.details.country_code}
                  error={fieldError('country_code')}
                  onChange={(event) => {
                    clearFault('country_code');
                    updateDetails({ country_code: event.target.value });
                  }}
                >
                  <option value="">{text.countrySelect}</option>
                  {COUNTRIES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name}
                    </option>
                  ))}
                </SelectField>

                <TextField
                  label={text.arrivalTime}
                  name="arrival_time"
                  type="time"
                  hint={fill(text.arrivalTimeHint, { time: hotel.check_in_time })}
                  value={cart.details.arrival_time}
                  error={fieldError('arrival_time')}
                  onChange={(event) => {
                    clearFault('arrival_time');
                    updateDetails({ arrival_time: event.target.value });
                  }}
                />
              </div>

              <TextAreaField
                label={text.specialRequests}
                name="special_requests"
                rows={3}
                maxLength={1000}
                hint={text.specialRequestsHint}
                value={cart.details.special_requests}
                error={fieldError('special_requests')}
                onChange={(event) => {
                  clearFault('special_requests');
                  updateDetails({ special_requests: event.target.value });
                }}
              />

              <div className="flex flex-col gap-3 rounded-md border border-outline bg-info-soft/40 p-3">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body text-ink">
                  <input
                    type="checkbox"
                    name="marketing_opt_in"
                    checked={cart.details.marketing_opt_in}
                    onChange={(event) => updateDetails({ marketing_opt_in: event.target.checked })}
                    className="size-5 shrink-0 accent-action"
                  />
                  <span>{text.marketingOptIn}</span>
                </label>

                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body text-ink">
                  <input
                    type="checkbox"
                    name="whatsapp_opt_in"
                    checked={cart.details.whatsapp_opt_in}
                    onChange={(event) => updateDetails({ whatsapp_opt_in: event.target.checked })}
                    className="size-5 shrink-0 accent-action"
                  />
                  <span>{text.whatsappOptIn}</span>
                </label>

                <p className="text-small text-muted">
                  {text.privacyLine}{' '}
                  <a
                    href={privacyHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-link underline"
                  >
                    {text.privacy}
                  </a>
                  .
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <a href={cartHref} className={buttonClass('second')}>
                  {text.backToCart}
                </a>
                <Button type="submit" kind="main">
                  {text.continueToReview}
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </GuestPage>
  );
}
