'use client';

// Shared checkout components: 3-step indicator (3.3.8), sticky cart bar and identical price breakdown (3.3.7).
import { fill, type Language, messages } from '@rezervate/i18n';
import { buttonClass, Card } from '@rezervate/ui';
import { formatGuestPrice } from './guest-format.ts';
import type { GuestCurrency } from './load-hotel.ts';

export interface QuoteAvailableExtra {
  addon_id: number;
  name: string;
  description: string;
  pricing_mode: 'per_stay' | 'per_night' | 'per_guest';
  unit_price_idr: number;
  max_quantity: number;
}

export interface QuoteRoomLine {
  offer_id: string;
  rate_plan_id: number;
  room_name: string;
  rate_name: string;
  meals: string;
  guests: number;
  extra_guests: number;
  accommodation_idr: number;
  extra_guest_idr: number;
  cleaning_idr: number;
  discount_idr: number;
  nightly_breakdown: { date: string; price_idr: number }[];
}

export interface QuoteExtraLine {
  addon_id: number;
  name: string;
  pricing_mode: 'per_stay' | 'per_night' | 'per_guest';
  unit_price_idr: number;
  quantity: number;
  total_idr: number;
}

export interface GuestQuoteData {
  nights: number;
  rooms: QuoteRoomLine[];
  extras: QuoteExtraLine[];
  available_extras: QuoteAvailableExtra[];
  accommodation_idr: number;
  extra_guest_idr: number;
  cleaning_idr: number;
  subtotal_idr: number;
  discount_idr: number;
  extras_idr: number;
  service_charge_idr: number;
  tax_idr: number;
  total_idr: number;
  payment_parts: { kind: string; label: string; amount_idr: number; due_date: string }[];
  pay_now_idr: number;
  can_choose_deposit: boolean;
  cancel_rule: {
    policy_id: number;
    name: string;
    text: string;
    free_cancel_until: string | null;
    deposit_percent: number;
    balance_due_days: number;
    schedule: { from: string | null; until: string | null; refund_percent: number }[];
  };
  voucher?: { code: string; valid: boolean };
}

/** 3-step indicator shown on cart (1), details (2) and review (3) pages (3.3.8, T-18). */
export function BookingSteps({ step, language }: { step: 1 | 2 | 3; language: Language }) {
  const text = messages(language).guest;
  const items: { num: 1 | 2 | 3; label: string }[] = [
    { num: 1, label: text.stepRooms },
    { num: 2, label: text.stepDetails },
    { num: 3, label: text.stepPayment },
  ];

  return (
    <nav aria-label={text.stepsNav} className="rounded-lg border border-outline bg-surface px-4 py-3">
      <p className="sr-only">{fill(text.stepOf, { current: step })}</p>
      <ol className="grid grid-cols-3 gap-2">
        {items.map((item) => {
          const active = item.num === step;
          const done = item.num < step;
          return (
            <li
              key={item.num}
              aria-current={active ? 'step' : undefined}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-small ${
                active ? 'bg-info-soft font-bold text-ink' : done ? 'font-semibold text-ink' : 'text-muted'
              }`}
            >
              <span
                className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-small font-bold ${
                  active
                    ? 'bg-action text-on-action'
                    : done
                      ? 'bg-success text-white'
                      : 'border border-muted text-muted'
                }`}
              >
                {item.num}
              </span>
              <span className="truncate">{item.label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Shown on /search and /rooms/[offerId] whenever the guest has rooms in their cart. */
export function CartBar({
  roomCount,
  cartHref,
  language,
}: {
  roomCount: number;
  cartHref: string;
  language: Language;
}) {
  if (roomCount <= 0) return null;
  const text = messages(language).guest;
  const label = roomCount === 1 ? text.cartCountOne : fill(text.cartCountMany, { count: roomCount });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline bg-surface px-4 py-3 shadow-sm">
      <span className="text-body font-semibold text-ink">{label}</span>
      <a href={cartHref} className={buttonClass('main')}>
        {text.goToCart}
      </a>
    </div>
  );
}

/** Shared price summary used identically on /cart and /review-booking (3.3.7, T-18). */
export function PriceBreakdown({
  quote,
  currency,
  currencies,
  language,
}: {
  quote: GuestQuoteData;
  currency: string;
  currencies: readonly GuestCurrency[];
  language: Language;
}) {
  const text = messages(language).guest;
  const priceOf = (idr: number) => formatGuestPrice(idr, currency, currencies);

  return (
    <Card title={text.priceTitle}>
      <dl className="flex flex-col gap-2 text-body">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-muted">{text.lineAccommodation}</dt>
          <dd className="font-semibold text-ink">{priceOf(quote.accommodation_idr)}</dd>
        </div>

        {quote.extra_guest_idr > 0 && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">{text.lineExtraGuests}</dt>
            <dd className="font-semibold text-ink">{priceOf(quote.extra_guest_idr)}</dd>
          </div>
        )}

        {quote.cleaning_idr > 0 && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">{text.lineCleaning}</dt>
            <dd className="font-semibold text-ink">{priceOf(quote.cleaning_idr)}</dd>
          </div>
        )}

        {quote.discount_idr > 0 && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-success">
              {quote.voucher?.valid ? fill(text.lineDiscount, { code: quote.voucher.code }) : text.lineDiscountPlain}
            </dt>
            <dd className="font-semibold text-success">-{priceOf(quote.discount_idr)}</dd>
          </div>
        )}

        {quote.extras.map((extra) => (
          <div key={extra.addon_id} className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">
              {extra.name} x {extra.quantity}
            </dt>
            <dd className="font-semibold text-ink">{priceOf(extra.total_idr)}</dd>
          </div>
        ))}

        {quote.service_charge_idr > 0 && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">{text.lineServiceCharge}</dt>
            <dd className="font-semibold text-ink">{priceOf(quote.service_charge_idr)}</dd>
          </div>
        )}

        {quote.tax_idr > 0 && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">{text.lineTax}</dt>
            <dd className="font-semibold text-ink">{priceOf(quote.tax_idr)}</dd>
          </div>
        )}

        <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-outline pt-3 text-section font-bold text-ink">
          <dt>{text.lineTotal}</dt>
          <dd>{priceOf(quote.total_idr)}</dd>
        </div>
      </dl>
    </Card>
  );
}

/** Maps any A04 or A05 API error code to the guest-facing translated message (3.11). */
export function bookingErrorMessage(code: string | undefined, language: Language): string {
  const guest = messages(language).guest;
  if (!code) return guest.loadError;
  if (code in guest.bookingErrors) {
    return guest.bookingErrors[code as keyof typeof guest.bookingErrors];
  }
  if (code in guest.reasons) {
    return guest.reasons[code as keyof typeof guest.reasons];
  }
  if (code === 'DATE_OUT_OF_RANGE') return guest.dateOutOfRange;
  if (code === 'STAY_TOO_LONG') return guest.stayTooLong;
  if (code === 'TOO_FEW_ADULTS') return guest.tooFewAdults;
  return guest.loadError;
}
