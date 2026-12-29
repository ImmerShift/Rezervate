// Timed IoT command outbox dispatcher (every 60s):
// Executes pending/retrying lock, GRMS, IPTV and FIAS bridge commands strictly outside DB transactions.
import {
  type Keys,
  listActiveAccountIds,
  listDueIotCommandsInTx,
  type Pool,
  recordIotCommandOutcomeInTx,
  withAccount,
} from '@rezervate/db';
import { defaultIotRegistry, type IotAdapterRegistry, type SendEmail } from '@rezervate/integrations';
import { dispatchDueIssueNotificationsJob } from './issue-jobs.ts';

export async function dispatchDueIotCommandsJob(
  pool: Pool,
  encKeys: Keys,
  send: SendEmail,
  iotRegistry: IotAdapterRegistry = defaultIotRegistry(),
  now = new Date(),
): Promise<{ executed: number; succeeded: number; deadLettered: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let executed = 0;
  let succeeded = 0;
  let deadLettered = 0;
  let shouldFlushIssueAlerts = false;

  for (const accountId of accountIds) {
    const due = await withAccount(pool, accountId, (tx) => listDueIotCommandsInTx(tx, accountId, encKeys, now));

    for (const item of due) {
      const adapter = iotRegistry.get(item.provider);
      if (!adapter) continue;

      executed += 1;
      let ok = false;
      let externalRef: string | undefined;
      let errorMessage: string | undefined;

      try {
        // External hardware/cloud call strictly outside any DB transaction (project rule 4).
        const res = await adapter.executeCommand({
          provider: item.provider,
          externalDeviceId: item.externalDeviceId,
          commandType: item.commandType,
          idempotencyKey: item.idempotencyKey,
          payload: item.payload,
          credentials: item.credentials,
        });
        ok = true;
        externalRef = res.externalRef;
        succeeded += 1;
      } catch (err) {
        errorMessage = err instanceof Error ? err.message : 'IoT command failed';
      }

      const outcome = await withAccount(pool, accountId, (tx) =>
        recordIotCommandOutcomeInTx(tx, {
          accountId,
          commandId: item.commandId,
          ok,
          externalRef,
          errorMessage,
          now,
        }),
      );
      if (outcome.deadLetterIssueId) {
        deadLettered += 1;
        if (outcome.shouldNotifyNow) shouldFlushIssueAlerts = true;
      }
    }
  }

  if (shouldFlushIssueAlerts) {
    await dispatchDueIssueNotificationsJob(pool, send, now);
  }

  return { executed, succeeded, deadLettered };
}
