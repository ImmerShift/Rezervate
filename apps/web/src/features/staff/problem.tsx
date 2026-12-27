// The message of a request that did not work.
import { fill, messages } from '@rezervate/i18n';
import type { Answer } from './api.ts';

interface Props {
  answer: Answer;
  language?: 'en' | 'id';
  /** Words for a code that means something different on this screen. */
  also?: Record<string, string>;
}

export function Problem({ answer, language = 'en', also }: Props) {
  const words = messages(language).staff;
  const known: Record<string, string> = {
    LOGIN_FAILED: words.loginFailed,
    VALIDATION_FAILED: words.loginFailed,
    TOO_MANY_ATTEMPTS: words.tooMany,
    NOT_FOUND: words.noHotel,
    CODE_WRONG: words.codeWrong,
    CODE_EXPIRED: words.codeExpired,
    UNAUTHENTICATED: words.timeEnded,
    PASSWORD_WEAK: words.passwordWeak,
    EMAIL_WAIT: words.emailWait,
    PASSWORD_UNCHANGED: words.passwordUnchanged,
    ...also,
  };
  return (
    <div role="alert" className="rounded-md bg-error-soft p-3 text-error">
      <p className="font-semibold">
        {answer.status === 0 ? words.offline : (known[answer.body.code ?? ''] ?? words.fault)}
      </p>
      {answer.body.request_id && (
        <p className="break-all text-small">{fill(words.faultNumber, { number: answer.body.request_id })}</p>
      )}
    </div>
  );
}
