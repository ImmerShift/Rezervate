// Cloudflare Turnstile verification for public booking requests (3.4.8).
import { assertNoOpenTransaction } from '@rezervate/db';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 5_000;

export const DEV_TURNSTILE_TOKEN = 'dev-turnstile-ok';

export type VerifyTurnstile = (token: string, ip?: string | null) => Promise<boolean>;

/** Creates a Turnstile verifier. On localhost without a secret key, accepts only DEV_TURNSTILE_TOKEN. */
export function createTurnstileVerifier(secretKey: string | undefined, allowDevFallback: boolean): VerifyTurnstile {
  if (!secretKey) {
    if (!allowDevFallback) return async () => false;
    // shortcut: accepts a fixed dev token on localhost when TURNSTILE_SECRET_KEY is not set; build 20 sets live keys.
    return async (token: string) => token === DEV_TURNSTILE_TOKEN;
  }

  return async (token: string, ip?: string | null) => {
    assertNoOpenTransaction('Turnstile check');
    if (!token.trim()) return false;
    const body = new URLSearchParams({ secret: secretKey, response: token });
    if (ip) body.set('remoteip', ip);
    try {
      const response = await fetch(VERIFY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return false;
      const json = (await response.json()) as { success?: boolean };
      return json.success === true;
    } catch {
      return false;
    }
  };
}
