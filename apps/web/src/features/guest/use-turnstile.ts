'use client';

// Cloudflare Turnstile spam check for the guest pages (3.4.8, 4.11.2).
import { useCallback, useEffect, useRef, useState } from 'react';

/** The local development servers accept this token when no site key is set. */
const DEV_TURNSTILE_TOKEN = 'dev-turnstile-ok';

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}

const turnstileApi = () => (window as Window & { turnstile?: TurnstileApi }).turnstile;

/**
 * Shows the widget in `ref` while `active` is true. `token` is "" until the guest passes the check.
 * A token works 1 time only, so call `reset` after each request that sends it.
 */
export function useTurnstile(siteKey: string | null, active: boolean) {
  const [passed, setPassed] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);

  useEffect(() => {
    const container = ref.current;
    if (!siteKey || !active || !container) return;

    const mount = () => {
      const api = turnstileApi();
      if (!api || widgetId.current || !container.isConnected) return;
      widgetId.current = api.render(container, {
        sitekey: siteKey,
        callback: (token: string) => setPassed(token),
        'expired-callback': () => setPassed(''),
        'error-callback': () => setPassed(''),
      });
    };

    let script = document.querySelector<HTMLScriptElement>('script[data-rzv-turnstile="1"]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.rzvTurnstile = '1';
      document.head.appendChild(script);
    }
    script.addEventListener('load', mount);
    mount();

    return () => {
      script.removeEventListener('load', mount);
      if (widgetId.current) turnstileApi()?.remove(widgetId.current);
      widgetId.current = null;
      setPassed('');
    };
  }, [siteKey, active]);

  const reset = useCallback(() => {
    setPassed('');
    if (widgetId.current) turnstileApi()?.reset(widgetId.current);
  }, []);

  return { ref, reset, token: siteKey ? passed : DEV_TURNSTILE_TOKEN };
}
