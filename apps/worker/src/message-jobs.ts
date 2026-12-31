// Outbound message delivery worker, automatic stay message queue and 24-month log purge (23.2, 23.5.7, 23.6, 23.9.3, 23.13.1).
import { randomUUID } from 'node:crypto';
import {
  type DueMessageItem,
  type Keys,
  listActiveAccountIds,
  listDueQueuedMessagesInTx,
  type Pool,
  purgeOldMessageLogsInTx,
  queueDueStayMessagesInTx,
  recordMessageAttemptOutcomeInTx,
  withAccount,
} from '@rezervate/db';
import { isRecipientRefusedError, type MessageAdapters } from '@rezervate/integrations';

async function deliverSingleMessage(
  pool: Pool,
  adapters: MessageAdapters,
  item: DueMessageItem,
  now: Date,
): Promise<'sent' | 'failed' | 'retried'> {
  // 23.2.13: final guard right before external send so bounced addresses never receive email.
  if (item.channel === 'email' && item.guestEmailBounced) {
    await withAccount(pool, item.accountId, (tx) =>
      recordMessageAttemptOutcomeInTx(tx, {
        accountId: item.accountId,
        item,
        outcome: { kind: 'refused', reason: 'Address refused earlier email. Change address first.' },
        now,
      }),
    );
    return 'failed';
  }

  try {
    let providerMessageId = `msg-${randomUUID()}`;
    if (item.channel === 'whatsapp') {
      if (!adapters.sendWhatsApp) {
        throw Object.assign(new Error('WhatsApp provider unavailable'), { refusedAddress: true });
      }
      const res = await adapters.sendWhatsApp({
        to: item.recipient,
        templateCode: item.templateKey,
        locale: item.locale,
        text: item.body,
      });
      if (res?.providerMessageId) providerMessageId = res.providerMessageId;
    } else {
      const res = await adapters.sendEmail({
        to: item.recipient,
        subject: item.subject,
        text: item.body,
        fromName: item.hotelName,
        ...(item.hotelEmail ? { replyTo: item.hotelEmail } : {}),
        ...(item.isMarketing && item.stopLink ? { listUnsubscribeUrl: item.stopLink } : {}),
      });
      if (res?.providerMessageId) providerMessageId = res.providerMessageId;
    }

    await withAccount(pool, item.accountId, (tx) =>
      recordMessageAttemptOutcomeInTx(tx, {
        accountId: item.accountId,
        item,
        outcome: { kind: 'sent', providerMessageId },
        now,
      }),
    );
    return 'sent';
  } catch (error) {
    const err = error as Error;
    const isRefused = isRecipientRefusedError(err);
    const res = await withAccount(pool, item.accountId, (tx) =>
      recordMessageAttemptOutcomeInTx(tx, {
        accountId: item.accountId,
        item,
        outcome: isRefused
          ? { kind: 'refused', reason: err.message || 'Recipient address refused' }
          : { kind: 'transient_error', reason: err.message || err.name || 'Send failed' },
        now,
      }),
    );
    return res.nextStatus === 'failed' ? 'failed' : 'retried';
  }
}

/**
 * Processes due queued/held messages with bounded concurrency so 1,000 messages drain well under 10 minutes (23.2.3, 23.13.1, T-400, T-401, T-414).
 */
export async function processAccountMessageQueue(
  pool: Pool,
  accountId: number,
  adapters: MessageAdapters,
  now = new Date(),
  options: { batchSize?: number; concurrency?: number; reservationId?: number } = {},
): Promise<{ sent: number; failed: number; retried: number }> {
  const batchSize = options.batchSize ?? 1200;
  const concurrency = Math.max(1, options.concurrency ?? 25);
  const due = await withAccount(pool, accountId, (tx) =>
    listDueQueuedMessagesInTx(tx, accountId, now, batchSize, options.reservationId),
  );
  if (!due.length) return { sent: 0, failed: 0, retried: 0 };

  let sent = 0;
  let failed = 0;
  let retried = 0;
  let cursor = 0;

  const workers = Array.from({ length: Math.min(concurrency, due.length) }, async () => {
    for (;;) {
      const idx = cursor++;
      const item = due[idx];
      if (!item) break;
      const result = await deliverSingleMessage(pool, adapters, item, now);
      if (result === 'sent') sent += 1;
      else if (result === 'failed') failed += 1;
      else retried += 1;
    }
  });
  await Promise.all(workers);

  return { sent, failed, retried };
}

/** Job 1 (every 10 seconds): sends queued and released quiet-hour messages across all active businesses (23.2.3, 23.2.4, 23.5.8). */
export async function processMessageQueueJob(
  pool: Pool,
  adapters: MessageAdapters,
  now = new Date(),
  options: { batchSize?: number; concurrency?: number } = {},
): Promise<{ sent: number; failed: number; retried: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let sent = 0;
  let failed = 0;
  let retried = 0;
  const started = Date.now();
  for (const accountId of accountIds) {
    // The time of this claim, not of the start of the job. A slow earlier business must not shorten the lease.
    const time = new Date(now.getTime() + (Date.now() - started));
    const res = await processAccountMessageQueue(pool, accountId, adapters, time, options);
    sent += res.sent;
    failed += res.failed;
    retried += res.retried;
  }
  return { sent, failed, retried };
}

/** Job 2 (every 5 minutes): queues due automatic stay messages such as M26 bill before departure (23.6, T-406). */
export async function queueDueStayMessagesJob(
  pool: Pool,
  encKeys: Keys,
  now = new Date(),
  web: { webUrl: string; baseDomain: string; linkSigningKey?: string | undefined } = {
    webUrl: 'http://localhost:3000',
    baseDomain: 'localhost',
  },
): Promise<{ queued: number; held: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let queued = 0;
  let held = 0;
  for (const accountId of accountIds) {
    const res = await withAccount(pool, accountId, (tx) =>
      queueDueStayMessagesInTx(tx, accountId, encKeys, web.webUrl, web.baseDomain, now, web.linkSigningKey),
    );
    queued += res.queued;
    held += res.held;
  }
  return { queued, held };
}

/** Job 3 (daily 03:00 hotel time): purges message logs older than 24 months and scrubs 30-day payloads (23.9.3, T-408). */
export async function purgeOldMessageLogsJob(
  pool: Pool,
  now = new Date(),
): Promise<{ deleted: number; payloadsCleared: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let deleted = 0;
  let payloadsCleared = 0;
  for (const accountId of accountIds) {
    const res = await withAccount(pool, accountId, (tx) => purgeOldMessageLogsInTx(tx, now));
    deleted += res.deleted;
    payloadsCleared += res.payloadsCleared;
  }
  return { deleted, payloadsCleared };
}
