// Sends a transactional email and keeps the record of it (M02 hold link; M11, M12, M14, M46 staff).
import { messageLogs, type Pool, withAccount } from '@rezervate/db';
import type { Email, SendEmail } from '@rezervate/integrations';

export type EmailTemplate =
  | 'M01'
  | 'M02'
  | 'M03'
  | 'M04'
  | 'M05'
  | 'M06'
  | 'M07'
  | 'M08'
  | 'M09'
  | 'M10'
  | 'M11'
  | 'M12'
  | 'M13'
  | 'M14'
  | 'M15'
  | 'M17'
  | 'M46'
  | 'M51'
  | 'M52'
  | 'M53';

export async function sendStaffEmail(
  { pool, send }: { pool: Pool; send: SendEmail },
  accountId: number,
  template: EmailTemplate,
  email: Email,
): Promise<void> {
  let failure: Error | undefined;
  try {
    // No transaction is open here (project rule 4).
    await send(email);
  } catch (error) {
    failure = error as Error;
  }
  await withAccount(pool, accountId, (tx) =>
    tx.insert(messageLogs).values({
      accountId,
      channel: 'email',
      recipient: email.to,
      templateKey: template,
      status: failure ? 'failed' : 'sent',
      errorMessage: failure?.name,
    }),
  );
  if (failure) throw failure;
}
