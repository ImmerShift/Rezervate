'use client';

// Placeholder shell for /search until section 3.2 (room results) is built; keeps search state, language and currency.
import { nightCount } from '@rezervate/domain';
import { fill, type Language, messages } from '@rezervate/i18n';
import { buttonClass, Card, Note } from '@rezervate/ui';
import { formatShortDate } from './date-selector.tsx';
import { CurrencyEstimateNotice, GuestHeaderControls } from './guest-controls.tsx';
import type { GuestHotelData } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import { useGuestSearch } from './use-guest-search.ts';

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
  const nights = state.checkIn && state.checkOut ? nightCount(state.checkIn, state.checkOut) : 0;
  const nightsText = nights === 1 ? text.nightsOne : fill(text.nightsMany, { count: nights });
  const backUrl = slug ? `/?hotel=${encodeURIComponent(slug)}` : '/';

  return (
    <GuestPage
      hotel={hotel}
      language={state.language}
      slug={slug}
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
        <CurrencyEstimateNotice language={state.language} currency={state.currency} />
        <Card
          title={text.resultsTitle}
          action={
            <a href={backUrl} className={buttonClass('second')}>
              {text.changeSearch}
            </a>
          }
        >
          {state.checkIn && state.checkOut && nights > 0 && (
            <p className="font-semibold">
              {fill(text.staySummary, {
                arrival: formatShortDate(state.checkIn, state.language),
                departure: formatShortDate(state.checkOut, state.language),
                nights: nightsText,
              })}
            </p>
          )}
          <p className="text-body text-muted">
            {fill(text.guestsSummary, {
              adults: state.adults,
              children: state.childAges.length,
              rooms: state.rooms,
            })}
            {state.voucherCode ? ` · ${state.voucherCode.toUpperCase()}` : ''}
          </p>
          <Note>{text.resultsNextStep}</Note>
        </Card>
      </div>
    </GuestPage>
  );
}
