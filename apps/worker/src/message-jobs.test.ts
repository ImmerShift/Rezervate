// Worker tests for Build 10: retry backoff (T-401), quiet hours 22:00-07:00 -> 07:05 (T-406),
// 24-month record deletion (T-408) and 1,000-message queue throughput + 128-bit tokens (T-414).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import {
  createTestDatabase,
  ensureGuestStopTokenInTx,
  queueGuestMessageInTx,
  readKeys,
  withAccount,
} from '@rezervate/db';
import { tokenEntropyBits } from '@rezervate/domain';
import { type Email, RecipientRefusedError } from '@rezervate/integrations';
import { processMessageQueueJob, purgeOldMessageLogsJob, queueDueStayMessagesJob } from './message-jobs.ts';

describe('worker message jobs (T-401, T-406, T-408, T-414)', () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let accountId: number;
  let propertyId: number;
  let unitId: number;
  let unitTypeId: number;
  const encKeys = readKeys(`1:${randomBytes(32).toString('base64')}`);

  async function sql(statement: string, values: unknown[] = []) {
    const client = await db.migrator.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(accountId)]);
      const res = await client.query(statement, values);
      await client.query('COMMIT');
      return res.rows;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  before(async () => {
    db = await createTestDatabase();
    ({ accountId, propertyId } = await db.addBusiness('worker-msg'));
    const [u] = await sql('SELECT id, unit_type_id FROM units LIMIT 1');
    unitId = Number(u.id);
    unitTypeId = Number(u.unit_type_id);
  });

  after(() => db.drop());

  test('T-401 retries 5 times (1, 5, 30, 120 min) when provider is down, marks failed, and falls back to email on refused WhatsApp number', async () => {
    const [guest] = await sql(
      `INSERT INTO guests (account_id, full_name, email, whatsapp_e164)
       VALUES ($1, 'Retry Guest', 'retry@example.test', '+628111111111') RETURNING id`,
      [accountId],
    );
    const guestId = Number(guest.id);
    const start = new Date('2027-03-01T10:00:00Z');

    const queued = await withAccount(db.pool, accountId, (tx) =>
      queueGuestMessageInTx(tx, {
        accountId,
        propertyId,
        guestId,
        templateCode: 'M01',
        channel: 'email',
        locale: 'en',
        fields: { booking_number: 'EXV-RETRY-1', hotel_name: 'Hotel', guest_name: 'Retry Guest' },
        sendKey: 't401-email-retry',
        now: start,
      }),
    );
    assert.equal(queued.kind, 'queued');
    const logId = queued.kind === 'queued' ? queued.logId : 0;

    let attempts = 0;
    const failingAdapter = {
      sendEmail: async () => {
        attempts += 1;
        throw new Error('Provider 503 down');
      },
    };

    // Try 1 at +0m, Try 2 at +1m, Try 3 at +6m (+5m), Try 4 at +36m (+30m), Try 5 at +156m (+120m).
    for (const offsetMin of [0, 1, 6, 36, 156]) {
      await processMessageQueueJob(db.pool, failingAdapter, new Date(start.getTime() + offsetMin * 60_000));
    }
    // 180 minutes (3 hours) later -> no 6th try; status is permanently failed with reason!
    await processMessageQueueJob(db.pool, failingAdapter, new Date(start.getTime() + 180 * 60_000));
    assert.equal(attempts, 5);

    const [afterRow] = await sql('SELECT status, attempts, error_message FROM message_logs WHERE id = $1', [logId]);
    assert.equal(afterRow.status, 'failed');
    assert.equal(Number(afterRow.attempts), 5);
    assert.ok((afterRow.error_message as string).includes('Provider 503 down'));

    // WhatsApp wrong number -> refused -> marks whatsapp_bounced_at AND queues email fallback!
    await sql(
      `INSERT INTO whatsapp_templates (account_id, name, category, language, status)
       VALUES ($1, 'M01', 'utility', 'en', 'approved')
       ON CONFLICT (account_id, name, language) DO UPDATE SET status = 'approved'`,
      [accountId],
    );
    const waQueued = await withAccount(db.pool, accountId, (tx) =>
      queueGuestMessageInTx(tx, {
        accountId,
        propertyId,
        guestId,
        templateCode: 'M01',
        channel: 'whatsapp',
        locale: 'en',
        fields: { booking_number: 'EXV-WA-1', hotel_name: 'Hotel', guest_name: 'Retry Guest' },
        sendKey: 't401-wa-refused',
        now: start,
      }),
    );
    assert.equal(waQueued.kind, 'queued');

    const deliveredFallback: Email[] = [];
    await processMessageQueueJob(
      db.pool,
      {
        sendEmail: async (e) => {
          deliveredFallback.push(e);
        },
        sendWhatsApp: async () => {
          throw new RecipientRefusedError('Invalid WhatsApp number');
        },
      },
      start,
    );
    // Next tick sends the fallback email!
    await processMessageQueueJob(
      db.pool,
      {
        sendEmail: async (e) => {
          deliveredFallback.push(e);
        },
      },
      new Date(start.getTime() + 10_000),
    );
    assert.equal(deliveredFallback.length, 1);
    assert.equal(deliveredFallback[0]?.to, 'retry@example.test');
    const [gAfter] = await sql('SELECT whatsapp_bounced_at FROM guests WHERE id = $1', [guestId]);
    assert.ok(gAfter.whatsapp_bounced_at);
  });

  test('T-406 holds M26 scheduled at 23:00 hotel time until 07:05 and skips cancelled bookings', async () => {
    // Configure M26 send_time = 23:00 on this hotel.
    await sql(
      `INSERT INTO message_templates (account_id, scope_key, event_key, channel, locale, subject, body_template, is_active, send_time)
       VALUES ($1, $2, 'M26', 'email', 'en', 'Bill {booking_number}', 'Departure {departure_date}, balance {balance_due} ({booking_number})', true, '23:00')`,
      [accountId, `property:${propertyId}`],
    );
    const [guest] = await sql(
      `INSERT INTO guests (account_id, full_name, email) VALUES ($1, 'Quiet Guest', 'quiet@example.test') RETURNING id`,
      [accountId],
    );
    const guestId = Number(guest.id);

    // Active stay checking out 2027-03-14.
    const [activeResv] = await sql(
      `INSERT INTO reservations (account_id, property_id, guest_id, reference, status, total_idr, price_snapshot, policy_snapshot)
       VALUES ($1, $2, $3, 'EXV-M26-ACTIVE', 'checked_in', 1500000, '{}'::jsonb, '{}'::jsonb) RETURNING id`,
      [accountId, propertyId, guestId],
    );
    await sql(
      `INSERT INTO reservation_items (account_id, reservation_id, unit_id, unit_type_id, check_in, check_out, nights, adults)
       VALUES ($1, $2, $3, $4, '2027-03-12', '2027-03-14', 2, 2)`,
      [accountId, Number(activeResv.id), unitId, unitTypeId],
    );

    // Cancelled stay with the same departure date (must receive NOTHING).
    const [cancelResv] = await sql(
      `INSERT INTO reservations (account_id, property_id, guest_id, reference, status, total_idr, price_snapshot, policy_snapshot)
       VALUES ($1, $2, $3, 'EXV-M26-CANCEL', 'cancelled', 1500000, '{}'::jsonb, '{}'::jsonb) RETURNING id`,
      [accountId, propertyId, guestId],
    );
    await sql(
      `INSERT INTO reservation_items (account_id, reservation_id, unit_id, unit_type_id, check_in, check_out, nights, adults)
       VALUES ($1, $2, $3, $4, '2027-03-12', '2027-03-14', 2, 2)`,
      [accountId, Number(cancelResv.id), unitId, unitTypeId],
    );

    // 13 Mar 2027 23:00 Asia/Makassar (UTC+8) = 2027-03-13T15:00:00Z.
    const at2300 = new Date('2027-03-13T15:00:00Z');
    const q = await queueDueStayMessagesJob(db.pool, encKeys, at2300);
    assert.equal(q.held, 1);
    assert.equal(q.queued, 0);

    const sent: Email[] = [];
    const sendEmail = async (e: Email) => {
      sent.push(e);
    };
    // At 07:00 Makassar (2027-03-13T23:00:00Z): still held (0 sent).
    assert.equal((await processMessageQueueJob(db.pool, { sendEmail }, new Date('2027-03-13T23:00:00Z'))).sent, 0);
    // At 07:05 Makassar (2027-03-13T23:05:00Z): held message releases and sends!
    assert.equal((await processMessageQueueJob(db.pool, { sendEmail }, new Date('2027-03-13T23:05:00Z'))).sent, 1);
    assert.equal(sent.length, 1);
    assert.ok(sent[0]?.subject.includes('EXV-M26-ACTIVE'));
    assert.equal(
      sent.some((m) => m.subject.includes('EXV-M26-CANCEL')),
      false,
    );
  });

  test('T-408 records 4 booking messages and deletes them after 25 months', async () => {
    const [guest] = await sql(
      `INSERT INTO guests (account_id, full_name, email) VALUES ($1, 'Retention Guest', 'ret@example.test') RETURNING id`,
      [accountId],
    );
    const [resv] = await sql(
      `INSERT INTO reservations (account_id, property_id, guest_id, reference, status, total_idr, price_snapshot, policy_snapshot)
       VALUES ($1, $2, $3, 'EXV-RET-1', 'confirmed', 1000000, '{}'::jsonb, '{}'::jsonb) RETURNING id`,
      [accountId, propertyId, Number(guest.id)],
    );
    const reservationId = Number(resv.id);
    const oldTime = new Date('2025-01-01T10:00:00Z');

    for (const code of ['M01', 'M03', 'M15', 'M26']) {
      await sql(
        `INSERT INTO message_logs (account_id, property_id, reservation_id, guest_id, channel, recipient, template_key, status, created_at)
         VALUES ($1, $2, $3, $4, 'email', 'ret@example.test', $5, 'sent', $6)`,
        [accountId, propertyId, reservationId, Number(guest.id), code, oldTime],
      );
    }

    assert.equal((await sql('SELECT id FROM message_logs WHERE reservation_id = $1', [reservationId])).length, 4);

    // Run purge 25 months later (2027-02-01) -> all 4 old records deleted!
    const purged = await purgeOldMessageLogsJob(db.pool, new Date('2027-02-01T03:00:00Z'));
    assert.ok(purged.deleted >= 4);
    assert.equal((await sql('SELECT id FROM message_logs WHERE reservation_id = $1', [reservationId])).length, 0);
  });

  test('T-414 drains 1,000 queued messages well within 10 minutes and ensures >= 128-bit stop tokens', async () => {
    const [guest] = await sql(
      `INSERT INTO guests (account_id, full_name, email) VALUES ($1, 'Bulk Guest', 'bulk@example.test') RETURNING id`,
      [accountId],
    );
    const stopToken = await withAccount(db.pool, accountId, (tx) =>
      ensureGuestStopTokenInTx(tx, accountId, Number(guest.id), encKeys),
    );
    assert.ok(tokenEntropyBits(stopToken) >= 128);

    const now = new Date('2027-06-01T05:00:00Z');
    // Bulk insert 1,000 queued messages directly in one statement.
    await sql(
      `INSERT INTO message_logs (account_id, property_id, guest_id, channel, recipient, template_key, subject, body, status, next_attempt_at, created_at)
       SELECT $1, $2, $3, 'email', 'bulk@example.test', 'M15', 'Reminder #' || g, 'Body ' || g, 'queued', $4, $4
       FROM generate_series(1, 1000) AS g`,
      [accountId, propertyId, Number(guest.id), now],
    );

    let sentCount = 0;
    const t0 = Date.now();
    const res = await processMessageQueueJob(
      db.pool,
      {
        sendEmail: async () => {
          sentCount += 1;
          return { providerMessageId: `bulk-${sentCount}` };
        },
      },
      now,
      { batchSize: 1200, concurrency: 25 },
    );
    const elapsedMs = Date.now() - t0;

    assert.equal(res.sent, 1000);
    assert.equal(sentCount, 1000);
    assert.ok(elapsedMs < 10 * 60 * 1000, `Expected < 10 min, took ${elapsedMs}ms`);
  });
});
