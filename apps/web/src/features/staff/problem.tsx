// The message of a sign in request that did not work.
import { fill, messages } from '@rezervate/i18n';
import type { Answer } from './api.ts';

export function Problem({ answer }: { answer: Answer }) {
  const words = messages('en').staff;
  const known: Record<string, string> = {
    LOGIN_FAILED: words.loginFailed,
    VALIDATION_FAILED: words.loginFailed,
    TOO_MANY_ATTEMPTS: words.tooMany,
    NOT_FOUND: words.noHotel,
    CODE_WRONG: words.codeWrong,
    CODE_EXPIRED: words.codeExpired,
    UNAUTHENTICATED: words.timeEnded,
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
