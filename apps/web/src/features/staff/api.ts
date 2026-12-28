// Calls to the server from a staff screen. Each call ends after 10 seconds (34.4.3).
import { NO_ANSWER_AFTER_MS } from '@rezervate/ui';

export type Method = 'app' | 'email';

export interface Answer {
  /** 0 when no answer came. */
  status: number;
  body: {
    code?: string;
    request_id?: string;
    next?: string;
    /** The ways to get a second code that the person turned on. */
    methods?: Method[];
    secret?: string;
    otpauth_url?: string;
    email_sent?: boolean;
    has_email?: boolean;
    temporary_password?: string;
    /** The suggestion of a website scan. */
    colors?: string[];
    fonts?: string[];
    font?: string | null;
    logo?: string | null;
    /** The fields or the setup steps that stop a change. */
    details?: { fields?: string[]; date?: string };
  };
}

/** A form with a file can take longer than 10 seconds on a slow phone line. */
const UPLOAD_ENDS_AFTER_MS = 90_000;

export async function call(
  path: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
): Promise<Answer> {
  const form = body instanceof FormData;
  try {
    const response = await fetch(`/api${path}`, {
      method,
      signal: AbortSignal.timeout(form ? UPLOAD_ENDS_AFTER_MS : NO_ANSWER_AFTER_MS),
      cache: 'no-store',
      // The browser writes the content type of a form itself.
      ...(body === undefined
        ? {}
        : form
          ? { body }
          : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  } catch {
    return { status: 0, body: {} };
  }
}

/** Only a staff page of this website. A link from a different place must not send a person elsewhere. */
export const safeNext = (next: string | undefined) => (next && /^\/admin(\/[\w-]+)*$/.test(next) ? next : '/admin');
