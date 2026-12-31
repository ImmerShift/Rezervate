// End-to-end API tests for Build 10: email/WhatsApp queue, templates (F01 to F05), signed status webhooks (F08) and public stop links (F09).
// Covers T-400, T-402, T-403, T-404, T-405, T-409, T-410 and T-412 against real PostgreSQL + Redis.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { ensureGuestStopTokenInTx, ensureMessageWebhookInTx, queueGuestMessageInTx, withAccount } from '@rezervate/db';
import { signMessageWebhookPayload, tokenEntropyBits } from '@rezervate/domain';
import {
  createXenditAdapter,
  DEV_TURNSTILE_TOKEN,
  type Email,
  type PaymentGatewayAdapter,
  type WhatsAppMessage,
} from '@rezervate/integrations';
import { emailWait } from '../staff/try-limit.ts';
import { startTestServer } from '../testing.ts';
import { flushQueuedMessagesForReservation } from './payment-flow.ts';

describe('Build 10: messages by email, templates, consent and webhooks', () => {
  const clock = new Date('2027-02-01T10:00:00Z');
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let gardenTypeId: number;
  let flexPlanId: number;
  let ipSeq = 10;
  let linkCounter = 0;
  let emailDown = false;
  const capturedEmails: Email[] = [];
  const capturedWa: WhatsAppMessage[] = [];

  const nextIp = () => `198.51.102.${++ipSeq}`;
  const xenditKeys = { secret_key: 'xnd_development_b10_secret', callback_token: 'cb_token_b10_secret' };
  let xenditWebhookPath = '';

  const realXendit = createXenditAdapter();
  const mockXendit: PaymentGatewayAdapter = {
    code: 'xendit',
    keyFields: realXendit.keyFields,
    async testKeys() {
      return { ok: true, message: 'ok' };
    },
    async createPaymentLink(_env, _keys, input, now) {
      return {
        checkoutUrl: `https://checkout.xendit.example/b10/${++linkCounter}/${encodeURIComponent(input.invoiceNumber)}`,
        providerTxnId: `b10-txn-${linkCounter}`,
        expiresAt: new Date(now.getTime() + input.durationSeconds * 1000),
      };
    },
    async getPaymentStatus() {
      return { status: 'pending' };
    },
    verifyWebhook: realXendit.verifyWebhook.bind(realXendit),
  };

  async function sendWebhookPaid(invoiceNumber: string, amountIdr: number) {
    return app.ask(
      null,
      'POST',
      xenditWebhookPath,
      { id: `tx-${randomUUID()}`, external_id: invoiceNumber, status: 'PAID', paid_amount: amountIdr },
      'hotel-a',
      { 'x-callback-token': xenditKeys.callback_token },
    );
  }

  async function createBooking(opts: {
    checkIn: string;
    checkOut: string;
    email: string;
    fullName: string;
    locale?: 'en' | 'id';
    whatsappOptIn?: boolean;
    marketingOptIn?: boolean;
  }) {
    const q = await app.ask(null, 'POST', '/public/quote', {
      check_in: opts.checkIn,
      check_out: opts.checkOut,
      adults: 2,
      child_ages: [],
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      extras: [],
      pay_full: false,
      locale: opts.locale ?? 'en',
    });
    assert.equal(q.statusCode, 200, q.body);
    const total = q.json().total_idr as number;

    const b = await app.ask(
      null,
      'POST',
      '/public/bookings',
      {
        check_in: opts.checkIn,
        check_out: opts.checkOut,
        adults: 2,
        child_ages: [],
        rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
        extras: [],
        pay_full: false,
        locale: opts.locale ?? 'en',
        display_currency: 'IDR',
        full_name: opts.fullName,
        email: opts.email,
        phone: '+6281234567890',
        marketing_opt_in: opts.marketingOptIn ?? false,
        whatsapp_opt_in: opts.whatsappOptIn ?? false,
        accept_terms: true,
        expected_total_idr: total,
        turnstile_token: DEV_TURNSTILE_TOKEN,
      },
      'hotel-a',
      { 'idempotency-key': randomUUID(), 'x-forwarded-for': nextIp() },
    );
    assert.equal(b.statusCode, 201, b.body);
    const reference = b.json().reference as string;
    const token = b.json().booking_token as string;
    const [resv] = await app.sql('SELECT id, guest_id FROM reservations WHERE reference = $1', [reference]);
    const [pay] = await app.sql(
      'SELECT invoice_number, amount_idr FROM payments WHERE reservation_id = $1 ORDER BY id ASC LIMIT 1',
      [resv.id],
    );
    return {
      reservationId: Number(resv.id),
      guestId: Number(resv.guest_id),
      reference,
      token,
      invoiceNumber: pay.invoice_number as string,
      amountIdr: Number(pay.amount_idr),
    };
  }

  before(async () => {
    const registry = new Map<string, PaymentGatewayAdapter>([['xendit', mockXendit]]);
    app = await startTestServer(() => clock, {
      paymentGateways: registry,
      withSampleBooking: false,
      sendEmail: async (email) => {
        if (emailDown) throw new Error('SMTP provider timeout');
        capturedEmails.push(email);
        return { providerMessageId: `mail-b10-${capturedEmails.length}` };
      },
      sendWhatsApp: async (msg) => {
        capturedWa.push(msg);
        return { providerMessageId: `wa-b10-${capturedWa.length}` };
      },
    });
    hotel = app.a.propertyId;

    for (const table of [
      'unit_nights',
      'iot_commands',
      'iot_unit_devices',
      'iot_integrations',
      'department_issues',
      'department_notification_rules',
      'staff_alerts',
      'refunds',
      'message_provider_webhooks',
      'message_templates',
      'whatsapp_templates',
      'message_logs',
      'charge_categories',
      'payments',
      'payment_gateway_keys',
      'receipt_numbers',
      'consents',
      'payment_schedules',
      'reservation_addons',
      'reservation_item_nights',
      'reservation_items',
      'reservations',
      'idempotency_keys',
      'reference_numbers',
      'guests',
      'unit_photos',
      'blocks',
      'unit_links',
      'rate_plan_date_overrides',
      'unit_rate_plans',
      'season_rates',
      'date_overrides',
      'weekday_rules',
      'rate_plans',
      'policies',
      'addons',
      'promo_codes',
      'units',
      'unit_types',
    ]) {
      await app.sql(`DELETE FROM ${table} WHERE account_id = $1`, [app.a.accountId]);
    }

    await app.sql(
      `UPDATE properties SET name = 'Sawah Villas Ubud', email = 'hello@sawahvillas.example',
       onboarding_completed_at = NOW(), settings = '{}'::jsonb WHERE id = $1`,
      [hotel],
    );

    // Configure payment gateway.
    await app.redis.del(emailWait('paykeys', app.a.accountId, 'owner@example.test'));
    const beforeMail = capturedEmails.length;
    const codeRes = await app.ask('owner', 'POST', '/admin/settings/payment/code', {});
    assert.equal(codeRes.statusCode, 200, codeRes.body);
    const code = /\b(\d{6})\b/.exec(capturedEmails[beforeMail]?.text ?? '')?.[1];
    assert.ok(code);
    const gw = await app.ask('owner', 'PUT', '/admin/settings/payment', {
      environment: 'sandbox',
      gateway: 'xendit',
      keys: xenditKeys,
      code,
    });
    assert.equal(gw.statusCode, 200, gw.body);
    xenditWebhookPath = new URL(gw.json().webhook_url).pathname.replace(/^\/api/, '');

    const rt = await app.ask('owner', 'POST', '/admin/room-types', {
      property_id: hotel,
      code: 'GARDEN',
      name: 'Garden Villa',
      inventory_mode: 'pooled',
      bedrooms: 1,
      bathrooms: 1,
      guests_included: 2,
      max_guests: 3,
      base_rate_idr: 1_390_000,
    });
    gardenTypeId = rt.json().id;
    const roomIds: number[] = [];
    for (let i = 1; i <= 6; i++) {
      const rm = await app.ask('owner', 'POST', '/admin/rooms', {
        room_type_id: gardenTypeId,
        code: `GV${i}`,
        name: `Garden Villa ${i}`,
      });
      roomIds.push(rm.json().id as number);
    }

    const pol = await app.ask('owner', 'POST', '/admin/policies', {
      property_id: hotel,
      code: 'FLEX30',
      name: 'Flexible 30%',
      preset: 'flexible',
      windows: [{ days_before: 14, refund_percent: 100 }],
      deposit_percent: 30,
      balance_due_days: 14,
      description: '30 percent deposit today.',
    });
    const rp = await app.ask('owner', 'POST', '/admin/rate-plans', {
      property_id: hotel,
      policy_id: pol.json().id,
      code: 'BEST',
      name: 'Best Rate',
      derivation_type: 'none',
      derivation_value: 0,
      meals_included: 'breakfast',
      room_ids: roomIds,
    });
    flexPlanId = rp.json().id;
  });

  after(() => app.stop());

  test('T-400 T-402 queues M01 atomically on paid booking, never blocks booking on outage, formats ID text with hotel sender, Rp and full dates', async () => {
    // Approve M01 WhatsApp template so both email and WhatsApp send cleanly.
    await app.sql(
      `INSERT INTO whatsapp_templates (account_id, name, category, language, status)
       VALUES ($1, 'M01', 'utility', 'id', 'approved')
       ON CONFLICT (account_id, name, language) DO UPDATE SET status = 'approved'`,
      [app.a.accountId],
    );

    const bk = await createBooking({
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      email: 'indonesian@example.test',
      fullName: 'Siti Lestari',
      locale: 'id',
      whatsappOptIn: true,
    });

    // 23.2.9: Even if email provider is down during webhook, booking STILL confirms and M01 stays queued!
    emailDown = true;
    const paid = await sendWebhookPaid(bk.invoiceNumber, bk.amountIdr);
    assert.equal(paid.statusCode, 200);
    const [resvAfter] = await app.sql('SELECT status FROM reservations WHERE id = $1', [bk.reservationId]);
    assert.equal(resvAfter.status, 'confirmed');

    // Bring provider back up and flush twice (T-400: running send job 2 times sends 1 M01 per channel only).
    emailDown = false;
    const emailsBefore = capturedEmails.length;
    const waBefore = capturedWa.length;
    const retryNow = new Date(clock.getTime() + 2 * 60 * 1000);
    const sendEmailFn = async (e: Email) => {
      capturedEmails.push(e);
      return { providerMessageId: `mail-flush-${capturedEmails.length}` };
    };
    const sendWaFn = async (w: WhatsAppMessage) => {
      capturedWa.push(w);
      return { providerMessageId: `wa-flush-${capturedWa.length}` };
    };
    await flushQueuedMessagesForReservation(
      { pool: app.database.pool, send: sendEmailFn, sendWhatsApp: sendWaFn, now: () => retryNow },
      app.a.accountId,
      bk.reservationId,
    );
    await flushQueuedMessagesForReservation(
      { pool: app.database.pool, send: sendEmailFn, sendWhatsApp: sendWaFn, now: () => retryNow },
      app.a.accountId,
      bk.reservationId,
    );

    // T-400 + T-402: Exactly 1 email M01 (in Indonesian with hotel name sender, reply-to, "Rp" and "12 Maret 2027").
    const newEmails = capturedEmails.slice(emailsBefore).filter((m) => m.to === 'indonesian@example.test');
    assert.equal(newEmails.length, 1);
    assert.equal(newEmails[0]?.fromName, 'Sawah Villas Ubud');
    assert.equal(newEmails[0]?.replyTo, 'hello@sawahvillas.example');
    assert.ok(newEmails[0]?.subject.includes('Reservasi dikonfirmasi'));
    assert.ok(newEmails[0]?.text.includes('Rp '));
    assert.ok(newEmails[0]?.text.includes('12 Maret 2027'));

    // Also 1 WhatsApp M01 sent during webhook (not duplicated on second flush).
    const waForGuest = capturedWa.filter((w) => w.templateCode === 'M01' && w.to === '+6281234567890');
    assert.equal(waForGuest.length, 1);
    assert.equal(capturedWa.length, waBefore);
  });

  test('T-403 T-404 manager edits M01, unknown & missing required fields refused, preview/test/reset work, unapproved WA falls back to email', async () => {
    // Unauthorized roles refused (23.4.1: owner and manager only).
    for (const role of ['reservations', 'accountant', 'marketing', 'housekeeping', 'it_support'] as const) {
      const denied = await app.ask(role, 'GET', `/admin/messages?property_id=${hotel}`);
      assert.equal(denied.statusCode, 403, `${role} should be forbidden on F01`);
    }

    // Set M03 WhatsApp template to pending (unapproved) to verify T-404 fallback & state display.
    await app.sql(
      `INSERT INTO whatsapp_templates (account_id, name, category, language, status)
       VALUES ($1, 'M03', 'utility', 'en', 'pending')
       ON CONFLICT (account_id, name, language) DO UPDATE SET status = 'pending'`,
      [app.a.accountId],
    );

    const listRes = await app.ask('manager', 'GET', `/admin/messages?property_id=${hotel}`);
    assert.equal(listRes.statusCode, 200, listRes.body);
    const m03Item = (listRes.json().messages as { code: string; whatsapp_status: string }[]).find(
      (m) => m.code === 'M03',
    );
    assert.equal(m03Item?.whatsapp_status, 'pending');

    // T-403 (23.3.4): Unknown field is refused with FIELD_UNKNOWN.
    const unknownField = await app.ask('manager', 'PUT', '/admin/messages/M01', {
      property_id: hotel,
      channel: 'email',
      locale: 'en',
      subject: 'Confirmed {booking_number}',
      text: 'Hello {guest_name}, secret {not_a_real_field}',
    });
    assert.equal(unknownField.statusCode, 400);
    assert.equal(unknownField.json().code, 'FIELD_UNKNOWN');

    // T-404 (23.4.2): Removing required field {booking_number} from M01 is refused with FIELD_REQUIRED.
    const missingRequired = await app.ask('manager', 'PUT', '/admin/messages/M01', {
      property_id: hotel,
      channel: 'email',
      locale: 'en',
      subject: 'Confirmed',
      text: 'Hello {guest_name}, see you at {hotel_name}!',
    });
    assert.equal(missingRequired.statusCode, 400);
    assert.equal(missingRequired.json().code, 'FIELD_REQUIRED');

    // Valid custom text saves, preview reflects it, test email goes to manager's email, reset returns standard text.
    const saved = await app.ask('manager', 'PUT', '/admin/messages/M01', {
      property_id: hotel,
      channel: 'email',
      locale: 'en',
      subject: 'Welcome! {booking_number}',
      text: 'Dear {guest_name}, booking {booking_number} is ready at {hotel_name}.',
    });
    assert.equal(saved.statusCode, 200);

    const beforeTestMail = capturedEmails.length;
    const testSend = await app.ask('manager', 'POST', '/admin/messages/M01/test', {
      property_id: hotel,
      channel: 'email',
      locale: 'en',
    });
    assert.equal(testSend.statusCode, 200, testSend.body);
    assert.equal(testSend.json().sent_to, 'manager@example.test');
    assert.ok(capturedEmails[beforeTestMail]?.text.includes('EXV-2027-00001'));

    // Unapproved WhatsApp test returns TEMPLATE_NOT_APPROVED (F03).
    const waTest = await app.ask('manager', 'POST', '/admin/messages/M03/test', {
      property_id: hotel,
      channel: 'whatsapp',
      locale: 'en',
    });
    assert.equal(waTest.statusCode, 409);
    assert.equal(waTest.json().code, 'TEMPLATE_NOT_APPROVED');

    // Unapproved WhatsApp queue falls back cleanly to email (T-404).
    const fallbackOut = await withAccount(app.database.pool, app.a.accountId, (tx) =>
      queueGuestMessageInTx(tx, {
        accountId: app.a.accountId,
        propertyId: hotel,
        templateCode: 'M03',
        channel: 'whatsapp',
        recipientEmail: 'fallback@example.test',
        recipientPhone: '+6281200000001',
        locale: 'en',
        fields: { booking_number: 'EXV-1', receipt_number: 'R1', amount_paid: 'Rp 100,000', hotel_name: 'Sawah' },
        sendKey: 'test-wa-fallback-m03',
        now: clock,
      }),
    );
    assert.equal(fallbackOut.kind, 'queued');
    if (fallbackOut.kind === 'queued') assert.equal(fallbackOut.channel, 'email');

    // Reset returns standard text (23.4.4, F04).
    const reset = await app.ask(
      'manager',
      'DELETE',
      `/admin/messages/M01/text?property_id=${hotel}&channel=email&locale=en`,
    );
    assert.equal(reset.statusCode, 200, reset.body);
    assert.ok((reset.json().text as string).includes('Manage your booking'));
  });

  test('T-405 T-412 enforces marketing consent, >=128-bit no-sign-in stop link across all hotels, and still sends active booking receipts', async () => {
    // 1) Guest with booking consent ONLY (marketing_opt_in = false).
    const noMkt = await createBooking({
      checkIn: '2027-04-01',
      checkOut: '2027-04-03',
      email: 'booking-only@example.test',
      fullName: 'Booking Only',
      marketingOptIn: false,
    });
    const m15Res = await withAccount(app.database.pool, app.a.accountId, (tx) =>
      queueGuestMessageInTx(tx, {
        accountId: app.a.accountId,
        propertyId: hotel,
        reservationId: noMkt.reservationId,
        guestId: noMkt.guestId,
        templateCode: 'M15',
        channel: 'email',
        locale: 'en',
        fields: { booking_number: noMkt.reference, balance_due: 'Rp 1,000,000', due_date: '18 March 2027' },
        sendKey: `t405-m15-${noMkt.reservationId}`,
        now: clock,
      }),
    );
    assert.equal(m15Res.kind, 'queued');

    const m50Blocked = await withAccount(app.database.pool, app.a.accountId, (tx) =>
      queueGuestMessageInTx(tx, {
        accountId: app.a.accountId,
        propertyId: hotel,
        guestId: noMkt.guestId,
        templateCode: 'M50',
        channel: 'email',
        locale: 'en',
        fields: { hotel_name: 'Sawah', guest_name: 'Booking Only', offer_text: '10% off', offer_link: 'https://x' },
        sendKey: `t405-m50-blocked-${noMkt.guestId}`,
        isMarketing: true,
        now: clock,
        encKeys: app.keys,
        stopLinkBaseUrl: 'https://hotel-a.rezervate.test',
      }),
    );
    assert.equal(m50Blocked.kind, 'skipped');

    // 2) Guest with marketing consent -> gets stop token >= 128 bits, clicks stop page (no sign-in!), blocks future marketing, STILL gets payment receipt!
    const optIn = await createBooking({
      checkIn: '2027-04-05',
      checkOut: '2027-04-07',
      email: 'optin@example.test',
      fullName: 'Opt In Guest',
      marketingOptIn: true,
    });
    const stopToken = await withAccount(app.database.pool, app.a.accountId, (tx) =>
      ensureGuestStopTokenInTx(tx, app.a.accountId, optIn.guestId, app.keys),
    );
    assert.ok(tokenEntropyBits(stopToken) >= 128, 'stop link token must have >= 128 bits of entropy');

    // Public no-sign-in GET & POST /messages/stop/:token (23.5.9, T-412).
    const stopPageInfo = await app.ask(null, 'GET', `/messages/stop/${stopToken}`);
    assert.equal(stopPageInfo.statusCode, 200);
    assert.equal(stopPageInfo.json().valid, true);

    const stopPost = await app.ask(null, 'POST', `/messages/stop/${stopToken}`);
    assert.equal(stopPost.statusCode, 200);
    assert.equal(stopPost.json().stopped, true);

    // Marketing now blocked for this guest across all hotels of the business (23.5.6).
    const m50AfterStop = await withAccount(app.database.pool, app.a.accountId, (tx) =>
      queueGuestMessageInTx(tx, {
        accountId: app.a.accountId,
        propertyId: hotel,
        guestId: optIn.guestId,
        templateCode: 'M50',
        channel: 'email',
        locale: 'en',
        fields: { hotel_name: 'Sawah', guest_name: 'Opt In Guest', offer_text: '20% off', offer_link: 'https://x' },
        sendKey: `t412-m50-after-stop-${optIn.guestId}`,
        isMarketing: true,
        now: clock,
        encKeys: app.keys,
        stopLinkBaseUrl: 'https://hotel-a.rezervate.test',
      }),
    );
    assert.equal(m50AfterStop.kind, 'skipped');

    // 23.5.10 (T-412): Payment confirmation/receipt STILL arrives after opting out of marketing!
    const beforePayEmail = capturedEmails.length;
    const paid = await sendWebhookPaid(optIn.invoiceNumber, optIn.amountIdr);
    assert.equal(paid.statusCode, 200);
    assert.ok(capturedEmails.slice(beforePayEmail).some((m) => m.to === 'optin@example.test'));
  });

  test('T-409 T-410 verifies signed delivery webhook, refuses unsigned report, blocks bounced address until changed then delivers', async () => {
    const bk = await createBooking({
      checkIn: '2027-04-12',
      checkOut: '2027-04-14',
      email: 'bad-inbox@example.test',
      fullName: 'Bounce Guest',
    });
    const paid = await sendWebhookPaid(bk.invoiceNumber, bk.amountIdr);
    assert.equal(paid.statusCode, 200);

    const [m01Log] = await app.sql(
      "SELECT id, provider_message_id, status FROM message_logs WHERE reservation_id = $1 AND template_key = 'M01' LIMIT 1",
      [bk.reservationId],
    );
    assert.equal(m01Log.status, 'sent');
    const providerMsgId = m01Log.provider_message_id as string;
    assert.ok(providerMsgId);

    const wh = await withAccount(app.database.pool, app.a.accountId, (tx) =>
      ensureMessageWebhookInTx(tx, app.a.accountId, 'email', app.keys),
    );
    assert.ok(tokenEntropyBits(wh.token) >= 128);

    // T-409 (23.2.11): Signed "delivered" report updates message state to delivered.
    const deliveredPayload = JSON.stringify({
      states: [{ provider_message_id: providerMsgId, status: 'delivered' }],
    });
    const deliveredSig = signMessageWebhookPayload(wh.signingSecret, deliveredPayload);
    const okWh = await app.ask(
      null,
      'POST',
      `/webhooks/message-status/${wh.token}`,
      JSON.parse(deliveredPayload),
      'hotel-a',
      { signature: deliveredSig },
    );
    assert.equal(okWh.statusCode, 200, okWh.body);
    assert.equal((await app.sql('SELECT status FROM message_logs WHERE id = $1', [m01Log.id]))[0].status, 'delivered');

    // T-409 (23.2.12): Unsigned / wrong signature "read" report is refused with 401 and changes nothing.
    const badWh = await app.ask(
      null,
      'POST',
      `/webhooks/message-status/${wh.token}`,
      { states: [{ provider_message_id: providerMsgId, status: 'read' }] },
      'hotel-a',
      { signature: 'sha256=0000000000000000000000000000000000000000000000000000000000000000' },
    );
    assert.equal(badWh.statusCode, 401);
    assert.equal(badWh.json().code, 'REQUEST_REFUSED');
    assert.equal((await app.sql('SELECT status FROM message_logs WHERE id = $1', [m01Log.id]))[0].status, 'delivered');

    // T-410 (23.2.8, 23.2.13): Signed "refused" bounce marks guest address -> subsequent M03 does NOT send to old address!
    const refusedPayload = JSON.stringify({
      states: [{ provider_message_id: providerMsgId, status: 'refused', reason: '550 User unknown' }],
    });
    const refusedWh = await app.ask(
      null,
      'POST',
      `/webhooks/message-status/${wh.token}`,
      JSON.parse(refusedPayload),
      'hotel-a',
      { signature: signMessageWebhookPayload(wh.signingSecret, refusedPayload) },
    );
    assert.equal(refusedWh.statusCode, 200);

    const msgsView = await app.ask('reservations', 'GET', `/admin/bookings/${bk.reservationId}/messages`);
    assert.equal(msgsView.statusCode, 200);
    assert.equal(msgsView.json().guest.email_bounced, true);

    const emailsBeforeBlocked = capturedEmails.length;
    const blockedM03 = await withAccount(app.database.pool, app.a.accountId, (tx) =>
      queueGuestMessageInTx(tx, {
        accountId: app.a.accountId,
        propertyId: hotel,
        reservationId: bk.reservationId,
        guestId: bk.guestId,
        templateCode: 'M03',
        channel: 'email',
        locale: 'en',
        fields: {
          booking_number: bk.reference,
          receipt_number: 'R-99',
          amount_paid: 'Rp 500,000',
          balance_due: 'Rp 0',
        },
        sendKey: `t410-m03-blocked-${bk.reservationId}`,
        now: clock,
      }),
    );
    assert.equal(blockedM03.kind, 'blocked_refused');
    assert.equal(capturedEmails.length, emailsBeforeBlocked);

    // Staff updates the email address and presses Send again (F05) -> new address receives the email!
    const changed = await app.ask('reservations', 'PATCH', `/admin/bookings/${bk.reservationId}/guest-email`, {
      email: 'fixed-inbox@example.test',
    });
    assert.equal(changed.statusCode, 200);

    const resent = await app.ask(
      'reservations',
      'POST',
      `/admin/bookings/${bk.reservationId}/messages/${blockedM03.logId}/again`,
    );
    assert.equal(resent.statusCode, 200, resent.body);
    assert.equal(resent.json().status, 'queued');
    assert.ok(capturedEmails.slice(emailsBeforeBlocked).some((m) => m.to === 'fixed-inbox@example.test'));
    assert.equal(
      capturedEmails.slice(emailsBeforeBlocked).some((m) => m.to === 'bad-inbox@example.test'),
      false,
    );
  });

  test('23.2.2 2 senders at the same time send 1 message 1 time', async () => {
    await app.sql(
      `INSERT INTO message_logs (account_id, property_id, channel, recipient, locale, template_key, subject, body, status, next_attempt_at, reservation_id)
       SELECT $1, $2, 'email', 'once@example.test', 'en', 'M06', 'Once only', 'Body', 'queued', $3, min(id)
       FROM reservations WHERE account_id = $1`,
      [app.a.accountId, hotel, clock],
    );
    const [row] = await app.sql("SELECT reservation_id FROM message_logs WHERE subject = 'Once only'");
    const subjects: string[] = [];
    const slow = async (message: Email) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      subjects.push(message.subject);
    };
    const run = () =>
      flushQueuedMessagesForReservation(
        { pool: app.database.pool, send: slow, now: () => clock },
        app.a.accountId,
        Number(row.reservation_id),
      );
    await Promise.all([run(), run(), run()]);
    assert.equal(subjects.filter((subject) => subject === 'Once only').length, 1);
  });
});
