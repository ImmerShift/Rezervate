'use client';

// Shared React hook for guest search inputs, persistence and language/currency sync (3.1.9 to 3.1.11).
import type { Language } from '@rezervate/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GuestCurrency } from './load-hotel.ts';
import {
  defaultSearchState,
  fromSearchParams,
  type GuestSearchState,
  loadStoredSearch,
  readSearchState,
  saveGuestLanguageCookie,
  saveStoredSearch,
} from './search-state.ts';

interface Options {
  initialLanguage: Language;
  currencies: readonly GuestCurrency[];
  maxRooms: number;
  today: string;
  slug?: string | undefined;
  urlParams?: Record<string, string | string[] | undefined> | undefined;
}

export function useGuestSearch({ initialLanguage, currencies, maxRooms, today, slug, urlParams }: Options) {
  const currencyKey = currencies.map((item) => item.code).join(',');
  const urlKey = urlParams ? JSON.stringify(urlParams) : '';

  const [state, setState] = useState<GuestSearchState>(() => {
    const base = defaultSearchState(initialLanguage);
    return urlParams ? fromSearchParams(urlParams, base, maxRooms) : base;
  });
  const stateRef = useRef(state);
  const hydratedRef = useRef(false);

  useEffect(() => {
    const allowed = currencyKey ? currencyKey.split(',') : [];
    const base = defaultSearchState(initialLanguage);
    const saved = readSearchState(loadStoredSearch(slug), base, allowed, maxRooms, today);
    const parsedParams = urlKey ? (JSON.parse(urlKey) as Record<string, string | string[] | undefined>) : undefined;
    const next = parsedParams ? fromSearchParams(parsedParams, saved, maxRooms) : saved;
    stateRef.current = next;
    hydratedRef.current = true;
    setState(next);
    if (parsedParams) saveStoredSearch(slug, next);
    saveGuestLanguageCookie(next.language);
  }, [slug, initialLanguage, currencyKey, maxRooms, today, urlKey]);

  // Stays the same function, because pages call it from effects. A new one each time makes an endless loop.
  const update = useCallback(
    (patch: Partial<GuestSearchState>) => {
      const next = { ...stateRef.current, ...patch };
      stateRef.current = next;
      setState(next);
      if (hydratedRef.current) saveStoredSearch(slug, next);
      if (patch.language) saveGuestLanguageCookie(patch.language);
    },
    [slug],
  );

  return { state, update };
}
