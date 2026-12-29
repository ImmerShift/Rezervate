import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeIssueSchedule,
  DEPARTMENTS,
  formatIssueEmail,
  isIssueOverdueForEscalation,
  resolveIssueRecipients,
  routeReportedIssue,
  type StaffRecipientCandidate,
  toAlertSeverity,
} from './department-routing.ts';

test('routes broken things to maintenance and front desk immediately (plus housekeeping for broken glass)', () => {
  const lock = routeReportedIssue({ text: 'The balcony door lock is broken and jammed' });
  assert.equal(lock.category, 'broken_thing');
  assert.equal(lock.department, 'maintenance');
  assert.deepEqual(lock.notifyDepartments, ['maintenance', 'front_desk']);
  assert.equal(lock.severity, 'high');
  assert.equal(lock.slaMinutes, 15);
  assert.equal(lock.bypassQuietHours, true);

  const glass = routeReportedIssue({ text: 'Kaca meja pecah di kamar 4' });
  assert.equal(glass.category, 'broken_thing');
  assert.equal(glass.department, 'maintenance');
  assert.deepEqual(glass.notifyDepartments, ['maintenance', 'front_desk', 'housekeeping']);
});

test('routes complaints to management and front desk immediately, plus related department when mentioned', () => {
  const noise = routeReportedIssue({ text: 'I want to complain, the neighbors are too loud and I cannot sleep' });
  assert.equal(noise.category, 'guest_complaint');
  assert.equal(noise.department, 'management');
  assert.deepEqual(noise.notifyDepartments, ['management', 'front_desk']);
  assert.equal(noise.severity, 'high');
  assert.equal(noise.slaMinutes, 15);
  assert.equal(noise.bypassQuietHours, true);

  const dirtyComplaint = routeReportedIssue({ text: 'Keluhan: kamar bau dan kotor sekali, sangat kecewa' });
  assert.equal(dirtyComplaint.category, 'guest_complaint');
  assert.equal(dirtyComplaint.department, 'management');
  assert.deepEqual(dirtyComplaint.notifyDepartments, ['management', 'front_desk', 'housekeeping']);
});

test('routes health emergency and disaster emergency immediately with 5-minute SLA and full fan-out', () => {
  const health = routeReportedIssue({
    category: 'room_cleaning',
    severity: 'low',
    text: 'My husband fainted and has chest pain, please call an ambulance',
  });
  assert.equal(health.category, 'health_emergency');
  assert.equal(health.department, 'management');
  assert.deepEqual(health.notifyDepartments, ['management', 'front_desk', 'housekeeping']);
  assert.equal(health.severity, 'emergency');
  assert.equal(health.isEmergency, true);
  assert.equal(health.slaMinutes, 5);
  assert.equal(health.bypassQuietHours, true);
  assert.equal(toAlertSeverity(health.severity), 'critical');

  const disasterEn = routeReportedIssue({ text: 'There is a strong earthquake right now, walls are shaking!' });
  assert.equal(disasterEn.category, 'disaster_emergency');
  assert.equal(disasterEn.severity, 'emergency');
  assert.deepEqual(disasterEn.notifyDepartments, [...DEPARTMENTS]);
  assert.equal(disasterEn.slaMinutes, 5);

  const disasterId = routeReportedIssue({ text: 'Ada kebakaran dan asap tebal di dekat dapur!' });
  assert.equal(disasterId.category, 'disaster_emergency');
  assert.equal(disasterId.severity, 'emergency');
  assert.deepEqual(disasterId.notifyDepartments, [...DEPARTMENTS]);
});

test('routes routine guest requests in English and Indonesian with billing priority over F&B', () => {
  const ac = routeReportedIssue({ text: 'The AC in villa 3 is leaking water on the floor' });
  assert.equal(ac.department, 'maintenance');
  assert.equal(ac.severity, 'high');

  const towels = routeReportedIssue({ text: 'Bisa minta tambah handuk bersih?' });
  assert.equal(towels.department, 'housekeeping');
  assert.equal(towels.severity, 'normal');
  assert.equal(towels.bypassQuietHours, false);

  const airport = routeReportedIssue({ text: 'Need airport pickup tomorrow at 9am' });
  assert.equal(airport.department, 'transport');
  assert.deepEqual(airport.notifyDepartments, ['transport', 'front_desk']);

  const bill = routeReportedIssue({ text: 'My invoice has a double charge for minibar' });
  assert.equal(bill.department, 'billing');
  assert.equal(bill.severity, 'high');
  assert.ok(bill.targetRoles.includes('accountant'));
});

test('holds normal issues during hotel quiet hours until 07:05 local time, but sends complaints, broken items and emergencies at once', () => {
  // 2026-05-01T15:30:00Z = 23:30 Asia/Makassar (UTC+8), inside 22:00..07:00 quiet hours.
  const lateNight = new Date('2026-05-01T15:30:00Z');
  const held = computeIssueSchedule({
    now: lateNight,
    timeZone: 'Asia/Makassar',
    severity: 'normal',
    slaMinutes: 60,
  });
  assert.equal(held.heldForQuietHours, true);
  assert.equal(held.notifyAfterAt.toISOString(), '2026-05-01T23:05:00.000Z');
  assert.equal(held.slaDueAt.toISOString(), '2026-05-02T00:05:00.000Z');

  // 2026-05-01T21:00:00Z = 05:00 Asia/Makassar (same local day release at 07:05).
  const earlyMorning = new Date('2026-05-01T21:00:00Z');
  const morningHeld = computeIssueSchedule({
    now: earlyMorning,
    timeZone: 'Asia/Makassar',
    severity: 'low',
    slaMinutes: 240,
  });
  assert.equal(morningHeld.heldForQuietHours, true);
  assert.equal(morningHeld.notifyAfterAt.toISOString(), '2026-05-01T23:05:00.000Z');

  // High (broken thing / complaint) and emergency bypass quiet hours.
  const urgent = computeIssueSchedule({
    now: lateNight,
    timeZone: 'Asia/Makassar',
    severity: 'high',
    slaMinutes: 15,
  });
  assert.equal(urgent.heldForQuietHours, false);
  assert.equal(urgent.notifyAfterAt.toISOString(), lateNight.toISOString());
  assert.equal(urgent.slaDueAt.toISOString(), '2026-05-01T15:45:00.000Z');
});

test('resolves multi-department recipients with hotel scope, room scope, IT exclusion and housekeeping PII redaction', () => {
  const staff: StaffRecipientCandidate[] = [
    {
      userId: 1,
      name: 'Owner',
      email: 'owner@hotel.test',
      role: 'owner',
      department: null,
      propertyScope: null,
      unitScope: null,
      isActive: true,
    },
    {
      userId: 2,
      name: 'HK Villa 1',
      email: 'hk1@hotel.test',
      role: 'housekeeping',
      department: 'housekeeping',
      propertyScope: [10],
      unitScope: [101],
      isActive: true,
    },
    {
      userId: 3,
      name: 'HK Other Hotel',
      email: 'hk2@hotel.test',
      role: 'housekeeping',
      department: 'housekeeping',
      propertyScope: [20],
      unitScope: null,
      isActive: true,
    },
    {
      userId: 4,
      name: 'Engineer',
      email: 'eng@hotel.test',
      role: 'reservations',
      department: 'maintenance',
      propertyScope: [10],
      unitScope: null,
      isActive: true,
    },
    {
      userId: 5,
      name: 'IT Support',
      email: 'it@hotel.test',
      role: 'it_support',
      department: null,
      propertyScope: null,
      unitScope: null,
      isActive: true,
    },
  ];

  // Complaint mentioning cleanliness fans out to management + front_desk + housekeeping (redacting PII only for housekeeping).
  const complaintRecipients = resolveIssueRecipients({
    department: 'management',
    notifyDepartments: ['management', 'front_desk', 'housekeeping'],
    severity: 'high',
    propertyId: 10,
    unitId: 101,
    staff,
  });
  assert.deepEqual(complaintRecipients, [
    { email: 'owner@hotel.test', role: 'owner', hideGuestPii: false },
    { email: 'hk1@hotel.test', role: 'housekeeping', hideGuestPii: true },
    { email: 'eng@hotel.test', role: 'reservations', hideGuestPii: false },
  ]);

  // Disaster emergency fans out to all operational staff and external emergency contacts across departments, never IT support or other hotel.
  const disasterRecipients = resolveIssueRecipients({
    department: 'management',
    notifyDepartments: DEPARTMENTS,
    severity: 'emergency',
    propertyId: 10,
    unitId: 101,
    staff,
    rules: [
      { department: 'maintenance', extraEmails: ['vendor@ac-repair.test'] },
      { department: 'management', extraEmails: ['clinic@ubud-med.test'] },
    ],
  });
  assert.deepEqual(disasterRecipients.map((r) => r.email).sort(), [
    'clinic@ubud-med.test',
    'eng@hotel.test',
    'hk1@hotel.test',
    'owner@hotel.test',
    'vendor@ac-repair.test',
  ]);
});

test('formats issue emails with emergency action headers, card-number scrubbing and housekeeping PII redaction', () => {
  const hkEmail = formatIssueEmail({
    hotelName: 'Ubud Villa',
    category: 'broken_thing',
    department: 'maintenance',
    notifyDepartments: ['maintenance', 'front_desk', 'housekeeping'],
    severity: 'high',
    source: 'ai_concierge',
    title: 'Broken glass table',
    summary: 'Guest typed card 4111 1111 1111 1111 by mistake',
    unitLabel: 'Villa 2',
    bookingReference: 'RZV-2026-00012',
    guestName: 'Jane Secret',
    slaDueAt: new Date('2026-05-01T05:00:00Z'),
    hideGuestPii: true,
  });
  assert.ok(hkEmail.subject.startsWith('[BROKEN ITEM] Maintenance (Villa 2)'));
  assert.ok(!hkEmail.text.includes('4111'));
  assert.ok(!hkEmail.text.includes('Jane Secret'));
  assert.ok(!hkEmail.text.includes('RZV-2026-00012'));
  assert.ok(hkEmail.text.includes('Notified departments: Maintenance, Front Desk, Housekeeping'));

  const healthEmail = formatIssueEmail({
    hotelName: 'Ubud Villa',
    category: 'health_emergency',
    department: 'management',
    notifyDepartments: ['management', 'front_desk', 'housekeeping'],
    severity: 'emergency',
    source: 'ai_concierge',
    title: 'Guest fainted in villa',
    summary: 'Needs ambulance',
    unitLabel: 'Villa 2',
    bookingReference: 'RZV-2026-00012',
    guestName: 'Jane Secret',
    slaDueAt: new Date('2026-05-01T05:00:00Z'),
    hideGuestPii: false,
  });
  assert.ok(healthEmail.subject.startsWith('[HEALTH EMERGENCY]'));
  assert.ok(healthEmail.text.includes('emergency medical services'));
  assert.ok(healthEmail.text.includes('Jane Secret'));

  const disasterEmail = formatIssueEmail({
    hotelName: 'Ubud Villa',
    category: 'disaster_emergency',
    department: 'management',
    notifyDepartments: DEPARTMENTS,
    severity: 'emergency',
    source: 'ai_concierge',
    title: 'Earthquake shaking villa',
    summary: 'Strong tremor',
    unitLabel: 'Villa 2',
    bookingReference: 'RZV-2026-00012',
    guestName: 'Jane Secret',
    slaDueAt: new Date('2026-05-01T05:00:00Z'),
    hideGuestPii: false,
  });
  assert.ok(disasterEmail.subject.startsWith('[DISASTER EMERGENCY]'));
  assert.ok(disasterEmail.text.includes('evacuation procedures'));
});

test('detects overdue unacknowledged issues eligible for SLA escalation', () => {
  const now = new Date('2026-05-01T05:00:00Z');
  assert.equal(
    isIssueOverdueForEscalation(
      {
        status: 'open',
        notifyAfterAt: new Date('2026-05-01T04:00:00Z'),
        slaDueAt: new Date('2026-05-01T04:15:00Z'),
        escalatedAt: null,
      },
      now,
    ),
    true,
  );
  assert.equal(
    isIssueOverdueForEscalation(
      {
        status: 'acknowledged',
        notifyAfterAt: new Date('2026-05-01T04:00:00Z'),
        slaDueAt: new Date('2026-05-01T04:15:00Z'),
        escalatedAt: null,
      },
      now,
    ),
    false,
  );
  assert.equal(
    isIssueOverdueForEscalation(
      {
        status: 'open',
        notifyAfterAt: new Date('2026-05-01T04:00:00Z'),
        slaDueAt: new Date('2026-05-01T04:15:00Z'),
        escalatedAt: new Date('2026-05-01T04:20:00Z'),
      },
      now,
    ),
    false,
  );
});
