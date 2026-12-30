// Unit tests for Build 10 pure message domain rules (23.2 to 23.13).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, test } from 'node:test';
import {
  formatMessageDate,
  formatMessageRupiah,
  messageRetentionCutoff,
  nextAllowedSendTime,
  nextMessageRetryAt,
  renderTemplateOnce,
  resolveNextMessageStatus,
  scrubSensitiveMessageContent,
  signMessageWebhookPayload,
  tokenEntropyBits,
  validateTemplateText,
  verifyMessageWebhookSignature,
} from './messages.ts';

describe('message domain rules (Build 10)', () => {
  test('T-401 retries at +1m, +5m, +30m and +120m then stops after 5 tries', () => {
    const start = new Date('2027-03-01T10:00:00Z');
    assert.equal(nextMessageRetryAt(1, start)?.toISOString(), '2027-03-01T10:01:00.000Z');
    assert.equal(nextMessageRetryAt(2, start)?.toISOString(), '2027-03-01T10:05:00.000Z');
    assert.equal(nextMessageRetryAt(3, start)?.toISOString(), '2027-03-01T10:30:00.000Z');
    assert.equal(nextMessageRetryAt(4, start)?.toISOString(), '2027-03-01T12:00:00.000Z');
    assert.equal(nextMessageRetryAt(5, start), null);
  });

  test('T-406 holds quiet-hour messages between 22:00 and 07:00 hotel time until 07:05', () => {
    // 23:00 Asia/Makassar (UTC+8) on 12 Mar 2027 = 15:00Z on 12 Mar 2027 -> held to 07:05 Makassar on 13 Mar = 23:05Z on 12 Mar.
    const lateNight = new Date('2027-03-12T15:00:00Z');
    const held = nextAllowedSendTime('Asia/Makassar', lateNight, true);
    assert.equal(held.held, true);
    assert.equal(held.sendAt.toISOString(), '2027-03-12T23:05:00.000Z');

    // 03:00 Makassar on 13 Mar = 19:00Z on 12 Mar -> held to same day 07:05 Makassar = 23:05Z on 12 Mar.
    const earlyMorning = new Date('2027-03-12T19:00:00Z');
    const heldMorning = nextAllowedSendTime('Asia/Makassar', earlyMorning, true);
    assert.equal(heldMorning.held, true);
    assert.equal(heldMorning.sendAt.toISOString(), '2027-03-12T23:05:00.000Z');

    // 07:05 Makassar -> allowed immediately.
    const open = nextAllowedSendTime('Asia/Makassar', new Date('2027-03-12T23:05:00Z'), true);
    assert.equal(open.held, false);

    // Guest-triggered message at 23:00 (respectQuietHours = false) -> allowed immediately.
    assert.equal(nextAllowedSendTime('Asia/Makassar', lateNight, false).held, false);
  });

  test('T-402 T-403 T-404 validates listed/required fields, renders single-pass, scrubs secrets and formats Rp + full dates', () => {
    // Unknown field refused (T-403).
    assert.deepEqual(validateTemplateText('M01', 'Hi', 'Booking {booking_number} {secret_code}'), {
      ok: false,
      code: 'FIELD_UNKNOWN',
      fields: ['secret_code'],
    });
    // Removing required field refused (T-404).
    assert.deepEqual(validateTemplateText('M01', 'Confirmed', 'Hello {guest_name}, see you soon.'), {
      ok: false,
      code: 'FIELD_REQUIRED',
      fields: ['booking_number'],
    });
    // Valid custom text passes.
    assert.deepEqual(validateTemplateText('M01', 'Confirmed {booking_number}', 'Hi {guest_name}!'), { ok: true });

    // Single-pass rendering does not re-expand placeholder syntax inside guest input (23.3.4).
    const rendered = renderTemplateOnce('Hi {guest_name}, ref {booking_number}', {
      guest_name: '{booking_number}',
      booking_number: 'EXV-2027-00001',
    });
    assert.equal(rendered, 'Hi {booking_number}, ref EXV-2027-00001');

    // Secret scrubbing (23.3.5, T-403).
    const scrubbed = scrubSensitiveMessageContent(
      'Password: secret123 Card 4532 0151 1283 0366 NIK: 5171012345678901 data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA',
    );
    assert.equal(scrubbed.includes('secret123'), false);
    assert.equal(scrubbed.includes('4532'), false);
    assert.equal(scrubbed.includes('5171012345678901'), false);
    assert.equal(scrubbed.includes('iVBORw0KGgo'), false);

    // Rupiah & full dates in hotel timezone (23.3.7, 23.3.8, T-402).
    assert.equal(formatMessageRupiah(3_363_800, 'en'), 'Rp 3,363,800');
    assert.equal(formatMessageRupiah(3_363_800, 'id'), 'Rp 3.363.800');
    assert.equal(formatMessageDate('2027-03-12', 'en', 'Asia/Makassar'), '12 March 2027');
    assert.equal(formatMessageDate('2027-03-12', 'id', 'Asia/Makassar'), '12 Maret 2027');
  });

  test('T-408 T-409 T-414 checks webhook signatures, status monotonicity, 24-month cutoff and >= 128-bit tokens', () => {
    const body = JSON.stringify({ states: [{ provider_message_id: 'msg-1', status: 'delivered' }] });
    const sig = signMessageWebhookPayload('whsec_test_key', body);
    assert.equal(verifyMessageWebhookSignature('whsec_test_key', body, sig), true);
    assert.equal(verifyMessageWebhookSignature('whsec_test_key', body, 'sha256=bad'), false);
    assert.equal(verifyMessageWebhookSignature('whsec_test_key', body, undefined), false);

    assert.equal(resolveNextMessageStatus('sent', 'delivered'), 'delivered');
    assert.equal(resolveNextMessageStatus('read', 'delivered'), 'read');
    assert.equal(resolveNextMessageStatus('sent', 'failed'), 'failed');

    const cutoff = messageRetentionCutoff(new Date('2029-04-01T00:00:00Z'));
    assert.equal(cutoff.toISOString(), '2027-04-01T00:00:00.000Z');

    const secret = randomBytes(32).toString('base64url');
    assert.ok(tokenEntropyBits(secret) >= 128);
  });
});
