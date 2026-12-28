// Sends a transactional email and keeps the record of it (M02 hold link; M11, M12, M14, M46 staff).
import { messageLogs, type Pool, withAccount } from '@rezervate/db';
import type { Email, SendEmail } from '@rezervate/integrations';

export async function sendStaffEmail(
  { pool, send }: { pool: Pool; send: SendEmail },
  accountId: number,
  template: 'M02' | 'M11' | 'M12' | 'M14' | 'M46',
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
