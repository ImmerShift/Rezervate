import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildFiasGuestIn,
  buildFiasGuestOut,
  buildFiasKeyRequest,
  canIssueGuestAccess,
  classifySensorEvent,
  computeAccessWindow,
  computeMeteredEnergyChargeIdr,
  desiredRoomEnergyMode,
  encodeFiasRecord,
  nextIotRetryAt,
  parseFiasRecord,
} from './iot.ts';

test('enforces payment and online check-in verification gate before issuing smart-lock access', () => {
  assert.deepEqual(canIssueGuestAccess({ bookingStatus: 'hold', paymentSettled: true, onlineCheckinVerified: true }), {
    allowed: false,
    reason: 'invalid_status',
  });
  assert.deepEqual(
    canIssueGuestAccess({ bookingStatus: 'confirmed', paymentSettled: false, onlineCheckinVerified: true }),
    { allowed: false, reason: 'payment_required' },
  );
  assert.deepEqual(
    canIssueGuestAccess({ bookingStatus: 'confirmed', paymentSettled: true, onlineCheckinVerified: false }),
    { allowed: false, reason: 'checkin_verification_required' },
  );
  assert.deepEqual(
    canIssueGuestAccess({ bookingStatus: 'confirmed', paymentSettled: true, onlineCheckinVerified: true }),
    { allowed: true },
  );
  // Manager override allows issuing key at desk when required.
  assert.deepEqual(
    canIssueGuestAccess({
      bookingStatus: 'checked_in',
      paymentSettled: false,
      onlineCheckinVerified: false,
      managerOverride: true,
    }),
    { allowed: true },
  );
});

test('computes UTC smart-lock validity window in hotel timezone with checkout grace', () => {
  // Asia/Makassar is UTC+8. Check-in 15:00 = 07:00Z, Check-out 10:00 + 30m grace = 10:30 = 02:30Z.
  const win = computeAccessWindow({
    checkInDate: '2026-07-10',
    checkOutDate: '2026-07-12',
    checkInTime: '15:00',
    checkOutTime: '10:00',
    timeZone: 'Asia/Makassar',
    graceMinutes: 30,
  });
  assert.equal(win.validFrom.toISOString(), '2026-07-10T07:00:00.000Z');
  assert.equal(win.validUntil.toISOString(), '2026-07-12T02:30:00.000Z');
});

test('computes GRMS energy mode and whole-Rupiah metered utility charges', () => {
  assert.deepEqual(desiredRoomEnergyMode({ bookingOccupied: true, roomStatus: 'available' }), {
    mode: 'comfort',
    targetTempC: 22,
  });
  assert.deepEqual(
    desiredRoomEnergyMode({ bookingOccupied: true, roomStatus: 'available', balconyDoorOpenMinutes: 6 }),
    { mode: 'ac_paused', targetTempC: null },
  );
  assert.deepEqual(desiredRoomEnergyMode({ bookingOccupied: false, roomStatus: 'vacant_clean' }), {
    mode: 'eco_standby',
    targetTempC: 27,
  });
  assert.deepEqual(desiredRoomEnergyMode({ bookingOccupied: false, roomStatus: 'out_of_order' }), {
    mode: 'deep_off',
    targetTempC: null,
  });

  const bill = computeMeteredEnergyChargeIdr({
    startKwh: 1200.5,
    endKwh: 1350.75,
    ratePerKwhIdr: 2500,
    roundingStepIdr: 1000,
  });
  assert.equal(bill.usageKwh, 150.25);
  assert.equal(bill.totalIdr, 376000);
});

test('encodes and parses FIAS records safely while stripping delimiter injection', () => {
  const gi = buildFiasGuestIn({
    roomNumber: '204|BAD',
    reservationId: 912,
    guestDisplayName: 'Putu\r\nSantika',
    languageCode: 'id',
  });
  assert.ok(gi.startsWith('\x02GI|'));
  assert.ok(gi.endsWith('|\x03'));
  const parsedGi = parseFiasRecord(gi);
  assert.deepEqual(parsedGi, {
    recordType: 'GI',
    fields: { RN: '204BAD', 'G#': '912', GN: 'PutuSantika', GL: 'ID', NP: 'N' },
  });

  const go = parseFiasRecord(buildFiasGuestOut({ roomNumber: '204', reservationId: 912 }));
  assert.deepEqual(go, { recordType: 'GO', fields: { RN: '204', 'G#': '912' } });

  const kr = parseFiasRecord(
    buildFiasKeyRequest({
      roomNumber: '204',
      encoderWorkstation: 'FD01',
      keyType: 'N',
      departureDateYymmdd: '260712',
      departureTimeHhmm: '1030',
      keyCount: 2,
    }),
  );
  assert.equal(kr?.recordType, 'KR');
  assert.equal(kr?.fields.WS, 'FD01');
  assert.equal(kr?.fields.KC, '2');

  // Inbound PABX posting record PS.
  const ps = parseFiasRecord(encodeFiasRecord('PS', { RN: '204', TA: '15000', PT: 'T' }));
  assert.deepEqual(ps, { recordType: 'PS', fields: { RN: '204', TA: '15000', PT: 'T' } });
});

test('maps IoT room sensor alerts into 0021 department issues including Sleep Discrepancy detection', () => {
  const smoke = classifySensorEvent({ eventType: 'smoke_gas', roomLabel: 'Villa 3', roomIsOccupiedInPms: true });
  assert.equal(smoke.shouldCreateIssue, true);
  assert.equal(smoke.category, 'disaster_emergency');
  assert.equal(smoke.emergency, true);

  const leak = classifySensorEvent({ eventType: 'water_leak', roomLabel: 'Villa 3', roomIsOccupiedInPms: true });
  assert.equal(leak.department, 'maintenance');
  assert.equal(leak.severity, 'high');

  // Occupied room motion is normal (no alert); vacant room motion triggers Sleep Discrepancy alert.
  const normalMotion = classifySensorEvent({
    eventType: 'occupancy_detected',
    roomLabel: 'Villa 3',
    roomIsOccupiedInPms: true,
  });
  assert.equal(normalMotion.shouldCreateIssue, false);

  const sleepFraud = classifySensorEvent({
    eventType: 'occupancy_detected',
    roomLabel: 'Villa 3',
    roomIsOccupiedInPms: false,
  });
  assert.equal(sleepFraud.shouldCreateIssue, true);
  assert.equal(sleepFraud.department, 'management');
  assert.equal(sleepFraud.severity, 'high');
});

test('schedules exponential IoT command retries at +1m, +5m, +15m then dead-letters', () => {
  const now = new Date('2026-07-10T10:00:00Z');
  assert.equal(nextIotRetryAt(1, now)?.toISOString(), '2026-07-10T10:01:00.000Z');
  assert.equal(nextIotRetryAt(2, now)?.toISOString(), '2026-07-10T10:05:00.000Z');
  assert.equal(nextIotRetryAt(3, now)?.toISOString(), '2026-07-10T10:15:00.000Z');
  assert.equal(nextIotRetryAt(4, now), null);
});
