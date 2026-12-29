// Hotel and villa IoT domain rules: access gating, PIN time windows, GRMS energy automation,
// standard FIAS (Fidelio Interface Application Specification) codec, and sensor-to-issue routing.
import type { Department, IssueCategory, IssueSeverity } from './department-routing.ts';

export const IOT_PROVIDERS = ['ttlock', 'igloohome', 'tuya', 'salto_ks', 'minut', 'fias_bridge'] as const;
export type IotProvider = (typeof IOT_PROVIDERS)[number];

export const IOT_DEVICE_KINDS = [
  'smart_lock',
  'thermostat_ac',
  'power_meter',
  'leak_sensor',
  'noise_sensor',
  'occupancy_sensor',
  'smoke_gas_sensor',
  'iptv',
  'pabx',
] as const;
export type IotDeviceKind = (typeof IOT_DEVICE_KINDS)[number];

export const IOT_COMMAND_TYPES = [
  'issue_access',
  'extend_access',
  'revoke_access',
  'set_energy_mode',
  'iptv_welcome',
  'iptv_wipe',
  'pabx_state',
] as const;
export type IotCommandType = (typeof IOT_COMMAND_TYPES)[number];

export const IOT_COMMAND_STATUSES = ['pending', 'sent', 'succeeded', 'failed', 'dead_letter'] as const;
export type IotCommandStatus = (typeof IOT_COMMAND_STATUSES)[number];

export const IOT_ENERGY_MODES = ['comfort', 'eco_standby', 'ac_paused', 'deep_off'] as const;
export type IotEnergyMode = (typeof IOT_ENERGY_MODES)[number];

export const IOT_SENSOR_EVENTS = [
  'water_leak',
  'smoke_gas',
  'noise_high',
  'occupancy_detected',
  'door_open_too_long',
  'lock_battery_low',
  'hk_status_clean',
] as const;
export type IotSensorEventType = (typeof IOT_SENSOR_EVENTS)[number];

/** Retry delays in minutes before marking an IoT command dead_letter and alerting Front Desk. */
export const IOT_RETRY_OFFSETS_MINUTES = [1, 5, 15] as const;
export const DEFAULT_CHECKOUT_GRACE_MINUTES = 30;
export const DEFAULT_MAX_DOOR_OPEN_MINUTES = 5;

export interface AccessGateInput {
  bookingStatus: string;
  paymentSettled: boolean;
  managerOverride?: boolean;
  onlineCheckinVerified: boolean;
  requireOnlineCheckin?: boolean;
}

export type AccessGateDecision =
  | { allowed: true }
  | { allowed: false; reason: 'invalid_status' | 'payment_required' | 'checkin_verification_required' };

/**
 * Enforces the smart-lock release gate: PINs and mobile keys are only issued for confirmed or checked-in
 * bookings once required payment and ID verification checks pass (or an explicit manager override is logged).
 */
export function canIssueGuestAccess(input: AccessGateInput): AccessGateDecision {
  if (input.bookingStatus !== 'confirmed' && input.bookingStatus !== 'checked_in') {
    return { allowed: false, reason: 'invalid_status' };
  }
  if (!input.paymentSettled && !input.managerOverride) {
    return { allowed: false, reason: 'payment_required' };
  }
  if ((input.requireOnlineCheckin ?? true) && !input.onlineCheckinVerified && !input.managerOverride) {
    return { allowed: false, reason: 'checkin_verification_required' };
  }
  return { allowed: true };
}

function parseWallClock(hhmm: string): { hour: number; minute: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(hhmm.trim());
  if (!match) return { hour: 15, minute: 0 };
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

function localWallClockToUtc(timeZone: string, isoDate: string, hour: number, minute: number): Date {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const targetAsUtcMs = Date.UTC(y, m - 1, d, hour, minute, 0, 0);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  let utcMs = targetAsUtcMs;
  for (let pass = 0; pass < 2; pass++) {
    const parts = fmt.formatToParts(new Date(utcMs));
    const get = (t: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === t)?.value ?? '0');
    const shownAsUtcMs = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      get('hour'),
      get('minute'),
      get('second'),
      0,
    );
    const diff = targetAsUtcMs - shownAsUtcMs;
    if (diff === 0) break;
    utcMs += diff;
  }
  return new Date(utcMs);
}

/** Computes exact UTC validity window for a smart-lock PIN or mobile key in hotel time with checkout grace. */
export function computeAccessWindow(input: {
  checkInDate: string;
  checkOutDate: string;
  checkInTime: string;
  checkOutTime: string;
  timeZone: string;
  graceMinutes?: number;
}): { validFrom: Date; validUntil: Date } {
  const ci = parseWallClock(input.checkInTime);
  const co = parseWallClock(input.checkOutTime);
  const graceMs = Math.max(0, Math.round(input.graceMinutes ?? DEFAULT_CHECKOUT_GRACE_MINUTES)) * 60_000;

  const validFrom = localWallClockToUtc(input.timeZone, input.checkInDate, ci.hour, ci.minute);
  const checkoutExact = localWallClockToUtc(input.timeZone, input.checkOutDate, co.hour, co.minute);
  const validUntil = new Date(checkoutExact.getTime() + graceMs);
  return { validFrom, validUntil };
}

export interface EnergyModeInput {
  bookingOccupied: boolean;
  roomStatus: 'available' | 'vacant_dirty' | 'vacant_clean' | 'out_of_service' | 'out_of_order';
  balconyDoorOpenMinutes?: number;
  maxDoorOpenMinutes?: number;
  comfortTempC?: number;
  ecoTempC?: number;
}

/** Determines target GRMS / AC energy state without leaking any guest personal data to hardware. */
export function desiredRoomEnergyMode(input: EnergyModeInput): { mode: IotEnergyMode; targetTempC: number | null } {
  if (input.roomStatus === 'out_of_order') {
    return { mode: 'deep_off', targetTempC: null };
  }
  if (!input.bookingOccupied) {
    return { mode: 'eco_standby', targetTempC: input.ecoTempC ?? 27 };
  }
  const doorThreshold = input.maxDoorOpenMinutes ?? DEFAULT_MAX_DOOR_OPEN_MINUTES;
  if ((input.balconyDoorOpenMinutes ?? 0) >= doorThreshold) {
    return { mode: 'ac_paused', targetTempC: null };
  }
  return { mode: 'comfort', targetTempC: input.comfortTempC ?? 22 };
}

/** Computes whole-Rupiah metered electricity or utility charges from start/end kWh readings (0013). */
export function computeMeteredEnergyChargeIdr(input: {
  startKwh: number;
  endKwh: number;
  ratePerKwhIdr: number;
  roundingStepIdr?: number;
}): { usageKwh: number; totalIdr: number } {
  if (!Number.isFinite(input.startKwh) || !Number.isFinite(input.endKwh) || input.endKwh < input.startKwh) {
    throw new Error('End meter reading must be greater than or equal to start reading.');
  }
  if (!Number.isSafeInteger(input.ratePerKwhIdr) || input.ratePerKwhIdr < 0) {
    throw new Error('Rate per kWh must be a non-negative whole Rupiah integer.');
  }
  const usageKwh = Math.round((input.endKwh - input.startKwh) * 100) / 100;
  const raw = Math.round(usageKwh * input.ratePerKwhIdr);
  const step = Math.max(1, Math.round(input.roundingStepIdr ?? 100));
  const totalIdr = Math.round(raw / step) * step;
  return { usageKwh, totalIdr };
}

/** Next retry timestamp for a failed IoT command, or null when retries are exhausted (dead_letter). */
export function nextIotRetryAt(failedAttempts: number, now: Date): Date | null {
  const offset = IOT_RETRY_OFFSETS_MINUTES[failedAttempts - 1];
  if (offset === undefined) return null;
  return new Date(now.getTime() + offset * 60_000);
}

// --- Standard FIAS (Fidelio Interface Application Specification) Protocol Codec ---

const STX = '\x02';
const ETX = '\x03';

function sanitizeFiasValue(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127 || ch === '|') continue;
    out += ch;
  }
  return out.trim();
}

/**
 * Encodes a standard FIAS TCP record: STX + RecordType + |FieldCodeValue|... + ETX.
 * Strips control bytes and pipe delimiters to prevent protocol injection across VingCard, Onity, TESA, GRMS, IPTV and PABX.
 */
export function encodeFiasRecord(recordType: string, fields: Record<string, string | number | undefined>): string {
  const type = sanitizeFiasValue(recordType).toUpperCase().slice(0, 2);
  if (type.length !== 2) throw new Error('FIAS record type must be 2 ASCII characters.');
  const segments = [type];
  for (const [code, raw] of Object.entries(fields)) {
    if (raw === undefined) continue;
    const key = sanitizeFiasValue(code).toUpperCase().slice(0, 2);
    if (key.length !== 2) continue;
    segments.push(`${key}${sanitizeFiasValue(String(raw))}`);
  }
  return `${STX}${segments.join('|')}|${ETX}`;
}

export interface ParsedFiasRecord {
  recordType: string;
  fields: Record<string, string>;
}

/** Parses an inbound FIAS packet (such as Room Equipment HK clean RE or PABX call posting PS). */
export function parseFiasRecord(raw: string): ParsedFiasRecord | null {
  const stripped = raw.replaceAll(STX, '').replaceAll(ETX, '').trim();
  if (!stripped) return null;
  const parts = stripped.split('|').filter((p) => p.length > 0);
  const recordType = parts[0]?.toUpperCase() ?? '';
  if (recordType.length !== 2) return null;

  const fields: Record<string, string> = {};
  for (const segment of parts.slice(1)) {
    if (segment.length < 2) continue;
    fields[segment.slice(0, 2).toUpperCase()] = segment.slice(2);
  }
  return { recordType, fields };
}

/** Builds a FIAS Guest Check-In (GI) record for GRMS/IPTV/PABX with minimal data. */
export function buildFiasGuestIn(input: {
  roomNumber: string;
  reservationId: number;
  guestDisplayName?: string;
  languageCode?: string;
  noPost?: boolean;
}): string {
  return encodeFiasRecord('GI', {
    RN: input.roomNumber,
    'G#': input.reservationId,
    GN: input.guestDisplayName,
    GL: input.languageCode ? input.languageCode.toUpperCase().slice(0, 2) : undefined,
    NP: input.noPost ? 'Y' : 'N',
  });
}

/** Builds a FIAS Guest Check-Out (GO) record to wipe IPTV, restrict PABX and set GRMS standby. */
export function buildFiasGuestOut(input: { roomNumber: string; reservationId: number }): string {
  return encodeFiasRecord('GO', {
    RN: input.roomNumber,
    'G#': input.reservationId,
  });
}

/** Builds a FIAS Key Request (KR) record for RFID card encoders (VingCard, Onity, TESA, Dormakaba). */
export function buildFiasKeyRequest(input: {
  roomNumber: string;
  encoderWorkstation: string;
  keyType: 'N' | 'D';
  departureDateYymmdd: string;
  departureTimeHhmm: string;
  keyCount?: number;
}): string {
  return encodeFiasRecord('KR', {
    RN: input.roomNumber,
    WS: input.encoderWorkstation,
    KT: input.keyType,
    DO: input.departureDateYymmdd,
    DT: input.departureTimeHhmm,
    KC: input.keyCount ?? 1,
  });
}

// --- Sensor Event Classification into 0021 Department Issue Triggers ---

export interface SensorEventInput {
  eventType: IotSensorEventType;
  roomLabel: string;
  roomIsOccupiedInPms: boolean;
  decibels?: number;
  batteryPct?: number;
  detail?: string;
}

export interface SensorIssueMapping {
  shouldCreateIssue: boolean;
  category?: IssueCategory;
  department?: Department;
  severity?: IssueSeverity;
  emergency?: boolean;
  title?: string;
  summary?: string;
}

/**
 * Translates inbound IoT room sensor alerts into 0021 Department Issue Triggers.
 * Includes Sleep Discrepancy detection (occupancy sensor active while PMS marks room vacant).
 */
export function classifySensorEvent(input: SensorEventInput): SensorIssueMapping {
  switch (input.eventType) {
    case 'smoke_gas':
      return {
        shouldCreateIssue: true,
        category: 'disaster_emergency',
        department: 'management',
        severity: 'emergency',
        emergency: true,
        title: `Smoke or gas sensor alarm in ${input.roomLabel}`,
        summary:
          input.detail ?? 'Room smoke/gas detector triggered. Inspect room immediately and initiate safety protocol.',
      };
    case 'water_leak':
      return {
        shouldCreateIssue: true,
        category: 'ac_plumbing_electrical',
        department: 'maintenance',
        severity: 'high',
        title: `Water leak detected in ${input.roomLabel}`,
        summary: input.detail ?? 'IoT leak sensor detected moisture. Shut off valve and inspect plumbing.',
      };
    case 'noise_high':
      return {
        shouldCreateIssue: true,
        category: 'guest_complaint',
        department: 'management',
        severity: 'high',
        title: `High noise alert in ${input.roomLabel}${input.decibels ? ` (${Math.round(input.decibels)} dB)` : ''}`,
        summary:
          input.detail ?? 'Sustained high decibel reading detected. Contact guest politely before neighbor complaints.',
      };
    case 'occupancy_detected':
      if (input.roomIsOccupiedInPms) return { shouldCreateIssue: false };
      return {
        shouldCreateIssue: true,
        category: 'billing_refund',
        department: 'management',
        severity: 'high',
        title: `Sleep discrepancy: motion detected in vacant ${input.roomLabel}`,
        summary:
          input.detail ??
          'Occupancy sensor detected presence while PMS status is Vacant. Verify room immediately with Front Desk and Finance.',
      };
    case 'lock_battery_low':
      return {
        shouldCreateIssue: true,
        category: 'broken_thing',
        department: 'maintenance',
        severity: 'normal',
        title: `Smart lock low battery in ${input.roomLabel}${input.batteryPct !== undefined ? ` (${Math.round(input.batteryPct)}%)` : ''}`,
        summary: input.detail ?? 'Replace smart lock batteries during next room turnover to prevent guest lockout.',
      };
    case 'door_open_too_long':
      return {
        shouldCreateIssue: true,
        category: 'general',
        department: 'front_desk',
        severity: 'normal',
        title: `Room door left open in ${input.roomLabel}`,
        summary: input.detail ?? 'Door contact remained open beyond threshold; AC paused automatically.',
      };
    case 'hk_status_clean':
      return { shouldCreateIssue: false };
  }
}
