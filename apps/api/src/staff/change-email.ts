// M46: tells a person that their password or second code changed (26.5.8).
import type { Pool, users } from '@rezervate/db';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import type { SendEmail } from '@rezervate/integrations';
import type { FastifyRequest } from 'fastify';
import { sendStaffEmail } from './staff-email.ts';

/** A message that fails is in the record of messages. It does not undo the change. */
export async function changeEmail(
  deps: { pool: Pool; send: SendEmail },
  request: FastifyRequest,
  user: typeof users.$inferSelect,
  change: 'secondCodeOn' | 'secondCodeReset' | 'secondCodeResetByIt' | 'passwordChanged' | 'emailChanged',
  time: Date,
  timeZone = 'UTC',
  /** The IT person who did the change. */
  name = '',
): Promise<void> {
  // A person with a phone number only gets no email.
  if (!user.email) return;
  const language = toLanguage(user.preferredLocale);
  const words = messages(language).email;
  const when = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeStyle: 'short', timeZone }).format(time);
  await sendStaffEmail(deps, user.accountId, 'M46', {
    to: user.email,
    subject: words.changeSubject,
    text: fill(words[change], { time: when, name }),
  }).catch((error: Error) => request.log.error({ errorName: error.name }, 'email not sent'));
}
