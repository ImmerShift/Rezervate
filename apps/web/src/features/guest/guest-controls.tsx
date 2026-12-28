'use client';

// Header language and currency controls plus the Rupiah estimate notice (3.1.10, 3.1.11).
import { fill, type Language, messages } from '@rezervate/i18n';
import { Note } from '@rezervate/ui';
import type { GuestCurrency } from './load-hotel.ts';

interface ControlsProps {
  language: Language;
  languages: readonly Language[];
  currency: string;
  currencies: readonly GuestCurrency[];
  onLanguageChange: (language: Language) => void;
  onCurrencyChange: (currency: string) => void;
}

const selectClass = 'min-h-11 rounded-md border border-muted bg-surface px-2 text-body font-semibold text-ink';

const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  id: 'Bahasa Indonesia',
};

export function GuestHeaderControls({
  language,
  languages,
  currency,
  currencies,
  onLanguageChange,
  onCurrencyChange,
}: ControlsProps) {
  const text = messages(language).guest;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="inline-flex items-center gap-1">
        <span className="sr-only">{text.language}</span>
        <select
          aria-label={text.language}
          value={language}
          onChange={(event) => onLanguageChange(event.target.value as Language)}
          className={selectClass}
        >
          {languages.map((code) => (
            <option key={code} value={code}>
              {LANGUAGE_LABELS[code] ?? code.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      {currencies.length > 0 && (
        <label className="inline-flex items-center gap-1">
          <span className="sr-only">{text.currency}</span>
          <select
            aria-label={text.currency}
            value={currency}
            onChange={(event) => onCurrencyChange(event.target.value)}
            className={selectClass}
          >
            <option value="IDR">IDR</option>
            {currencies.map((item) => (
              <option key={item.code} value={item.code}>
                {item.code}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** Shown on guest pages whenever a currency other than Rupiah is selected (3.1.11, T-07). */
export function CurrencyEstimateNotice({ language, currency }: { language: Language; currency: string }) {
  if (currency === 'IDR') return null;
  const text = messages(language).guest;
  return <Note>{fill(text.estimateNotice, { currency })}</Note>;
}
