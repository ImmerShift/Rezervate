// Department issue routing, multi-department fan-out, quiet-hours scheduling, recipient resolution and PII redaction.
// Used when guests or staff report an issue via AI Concierge, Guest Guide or admin screens (14.8, 20.5, 23.5).
import { canSeeHotel, type Role } from './access.ts';
import { addDays } from './dates.ts';
import { scrubCardNumbers } from './folio.ts';

export const DEPARTMENTS = [
  'housekeeping',
  'maintenance',
  'front_desk',
  'fnb_kitchen',
  'transport',
  'spa_wellness',
  'billing',
  'management',
] as const;
export type Department = (typeof DEPARTMENTS)[number];

export const ISSUE_SEVERITIES = ['low', 'normal', 'high', 'emergency'] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

export const ISSUE_SOURCES = ['ai_concierge', 'guest_guide', 'staff', 'system'] as const;
export type IssueSource = (typeof ISSUE_SOURCES)[number];

export const ISSUE_STATUSES = ['open', 'acknowledged', 'in_progress', 'resolved', 'cancelled'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const ISSUE_CATEGORIES = [
  'broken_thing',
  'ac_plumbing_electrical',
  'wifi_tv',
  'guest_complaint',
  'health_emergency',
  'disaster_emergency',
  'security_emergency',
  'towels_amenities',
  'room_cleaning',
  'laundry',
  'food_breakfast',
  'airport_transfer',
  'spa_wellness',
  'billing_refund',
  'checkin_booking_change',
  'lost_item',
  'general',
] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const DEFAULT_QUIET_HOURS_START = '22:00';
export const DEFAULT_QUIET_HOURS_END = '07:00';
/** Releases non-urgent night reports 5 minutes after quiet hours end (07:05 hotel time). */
export const QUIET_HOURS_RELEASE_BUFFER_MINUTES = 5;

export const DEFAULT_SLA_MINUTES: Record<IssueSeverity, number> = {
  emergency: 5,
  high: 15,
  normal: 60,
  low: 240,
};

/** Default Rezervate staff roles notified for each department. IT support is never included. */
export const DEFAULT_DEPARTMENT_ROLES: Record<Department, readonly Role[]> = {
  housekeeping: ['housekeeping', 'manager'],
  maintenance: ['manager', 'reservations'],
  front_desk: ['reservations', 'manager'],
  fnb_kitchen: ['reservations', 'manager'],
  transport: ['reservations', 'manager'],
  spa_wellness: ['reservations', 'manager'],
  billing: ['accountant', 'manager', 'owner'],
  management: ['owner', 'manager', 'reservations'],
};

const ALL_OPERATIONAL_ROLES: readonly Role[] = ['owner', 'manager', 'reservations', 'housekeeping'];

interface CategoryDefault {
  department: Department;
  notifyDepartments: readonly Department[];
  severity: IssueSeverity;
}

const CATEGORY_DEFAULTS: Record<IssueCategory, CategoryDefault> = {
  broken_thing: {
    department: 'maintenance',
    notifyDepartments: ['maintenance', 'front_desk'],
    severity: 'high',
  },
  ac_plumbing_electrical: {
    department: 'maintenance',
    notifyDepartments: ['maintenance', 'front_desk'],
    severity: 'high',
  },
  wifi_tv: {
    department: 'maintenance',
    notifyDepartments: ['maintenance'],
    severity: 'high',
  },
  guest_complaint: {
    department: 'management',
    notifyDepartments: ['management', 'front_desk'],
    severity: 'high',
  },
  health_emergency: {
    department: 'management',
    notifyDepartments: ['management', 'front_desk', 'housekeeping'],
    severity: 'emergency',
  },
  disaster_emergency: {
    department: 'management',
    notifyDepartments: DEPARTMENTS,
    severity: 'emergency',
  },
  security_emergency: {
    department: 'management',
    notifyDepartments: ['management', 'front_desk', 'housekeeping'],
    severity: 'emergency',
  },
  towels_amenities: {
    department: 'housekeeping',
    notifyDepartments: ['housekeeping'],
    severity: 'normal',
  },
  room_cleaning: {
    department: 'housekeeping',
    notifyDepartments: ['housekeeping'],
    severity: 'normal',
  },
  laundry: {
    department: 'housekeeping',
    notifyDepartments: ['housekeeping'],
    severity: 'normal',
  },
  food_breakfast: {
    department: 'fnb_kitchen',
    notifyDepartments: ['fnb_kitchen'],
    severity: 'normal',
  },
  airport_transfer: {
    department: 'transport',
    notifyDepartments: ['transport', 'front_desk'],
    severity: 'normal',
  },
  spa_wellness: {
    department: 'spa_wellness',
    notifyDepartments: ['spa_wellness'],
    severity: 'normal',
  },
  billing_refund: {
    department: 'billing',
    notifyDepartments: ['billing', 'front_desk'],
    severity: 'high',
  },
  checkin_booking_change: {
    department: 'front_desk',
    notifyDepartments: ['front_desk'],
    severity: 'high',
  },
  lost_item: {
    department: 'front_desk',
    notifyDepartments: ['front_desk', 'housekeeping'],
    severity: 'normal',
  },
  general: {
    department: 'front_desk',
    notifyDepartments: ['front_desk'],
    severity: 'normal',
  },
};

const DISASTER_EMERGENCY_PATTERN =
  /\b(earthquake|tremor|tsunami|volcan(?:o|ic)|eruption|ashfall|fire|flames|burning|smoke|flood(?:ing)?|landslide|cyclone|typhoon|severe storm|gas leak|explosion|collaps(?:e|ed|ing)|evacuat(?:e|ion)|natural disaster|gempa|gunung meletus|erupsi|kebakaran|banjir|tanah longsor|longsor|badai|bocor gas|ledakan|roboh|evakuasi|bencana)\b/i;

const HEALTH_EMERGENCY_PATTERN =
  /\b(ambulance|medical emergency|need(?:s)? (?:a )?doctor|hospital|heart attack|chest pain|faint(?:ed|ing)|unconscious|not breathing|can'?t breathe|difficulty breathing|chok(?:e|ing)|seizure|anaphylaxis|severe allerg|bleeding|hemorrhag|severe injury|broken bone|fracture|drown(?:ed|ing)|food poisoning|overdose|stroke|collapsed|ambulans|darurat medis|butuh dokter|rumah sakit|serangan jantung|nyeri dada|pingsan|tidak sadar|sesak napas|tersedak|kejang|alergi parah|berdarah|pendarahan|luka parah|patah tulang|tenggelam|keracunan)\b/i;

const SECURITY_EMERGENCY_PATTERN =
  /\b(break[- ]?in|intruder|burglar|robbery|assault|weapon|threat(?:en|ening)|violence|someone in my room|emergency|urgent danger|pencuri|maling|perampokan|ancaman|darurat)\b/i;

const COMPLAINT_PATTERN =
  /\b(complain(?:t|ing)?|unacceptable|terrible|horrible|disappointed|dissatisfied|rude|unprofessional|disgusting|noisy|too loud|loud music|party next door|can'?t sleep|bad service|poor service|speak to (?:the )?manager|komplain|keluhan|kecewa|kasar|berisik|bising|gaduh|tidak bisa tidur|minta manajer)\b/i;

const CLEANLINESS_HINT_PATTERN =
  /\b(dirty|stain|smell|odor|bugs|cockroach|ant|mosquito|clean|housekeep|kotor|bau|kecoa|bersih)\b/i;
const FNB_HINT_PATTERN =
  /\b(breakfast|food|meal|dinner|lunch|restaurant|kitchen|minibar|sarapan|makan|dapur|restoran)\b/i;
const MAINTENANCE_HINT_PATTERN =
  /\b(broken|cracked|damaged|shattered|not working|doesn'?t work|won'?t lock|jammed|ac|air ?con|leak|water|electric|wifi|tv|rusak|pecah|patah|macet|bocor|listrik)\b/i;

const KEYWORD_RULES: readonly { pattern: RegExp; category: IssueCategory }[] = [
  {
    pattern:
      /\b(bill|invoice|receipt|refund|overcharg|double charg|payment|charge|folio|deposit|tagihan|kwitansi|bayar)\b/i,
    category: 'billing_refund',
  },
  {
    pattern:
      /\b(air ?con|a\/c|\bac\b|leak(?:ing)?|water|pipe|toilet|sink|shower|drain|plumb(?:ing|er)|electric(?:al|ity)?|power outage|outlet|bulb|lamp|light|bocor|listrik|mati lampu|air panas|air dingin)\b/i,
    category: 'ac_plumbing_electrical',
  },
  {
    pattern: /\b(wi-?fi|internet|router|tv|television|netflix|remote|signal|sinyal)\b/i,
    category: 'wifi_tv',
  },
  {
    pattern:
      /\b(broken|cracked|damaged|shattered|not working|doesn'?t work|won'?t turn on|won'?t lock|jammed|stuck|detached|loose|falling off|safe|door lock|hinge|window|balcony|hairdryer|kettle|fridge|furniture|bed frame|chair|table|curtain|rusak|pecah|patah|macet|tidak berfungsi|tidak nyala|lepas|retak|kaca pecah)\b/i,
    category: 'broken_thing',
  },
  {
    pattern:
      /\b(towel|pillow|blanket|sheet|linen|soap|shampoo|toothbrush|amenit(?:y|ies)|toilet paper|tissue|handuk|bantal|sabun|selimut)\b/i,
    category: 'towels_amenities',
  },
  {
    pattern:
      /\b(clean(?:ing)?|housekeep(?:ing)?|make up room|dirty|stain|trash|rubbish|mop|sweep|bersih|kotor|sampah)\b/i,
    category: 'room_cleaning',
  },
  {
    pattern: /\b(laundry|iron(?:ing)?|wash clothes|dry clean|cuci baju|setrika)\b/i,
    category: 'laundry',
  },
  {
    pattern:
      /\b(breakfast|dinner|lunch|food|meal|drink|coffee|tea|room service|kitchen|restaurant|minibar|allergy|dietary|sarapan|makan|minum|dapur|restoran)\b/i,
    category: 'food_breakfast',
  },
  {
    pattern:
      /\b(airport|transfer|driver|taxi|pick ?up|drop ?off|shuttle|flight|scooter|car rental|bandara|sopir|antar|jemput)\b/i,
    category: 'airport_transfer',
  },
  {
    pattern: /\b(spa|massage|wellness|yoga|therapist|pijat)\b/i,
    category: 'spa_wellness',
  },
  {
    pattern: /\b(lost|missing|left behind|forgot|hilang|tertinggal)\b/i,
    category: 'lost_item',
  },
  {
    pattern:
      /\b(check[- ]?in|check[- ]?out|late checkout|early checkin|key ?card|extra bed|extend|change room|move room|pindah kamar|kunci)\b/i,
    category: 'checkin_booking_change',
  },
];

export interface IssueRouteInput {
  category?: IssueCategory;
  department?: Department;
  severity?: IssueSeverity;
  emergency?: boolean;
  text?: string;
}

export interface IssueRouteDecision {
  category: IssueCategory;
  department: Department;
  /** All departments that should be alerted (always includes the primary department first). */
  notifyDepartments: readonly Department[];
  severity: IssueSeverity;
  targetRoles: readonly Role[];
  slaMinutes: number;
  bypassQuietHours: boolean;
  isEmergency: boolean;
}

function detectEmergencyCategory(text: string): IssueCategory | null {
  if (DISASTER_EMERGENCY_PATTERN.test(text)) return 'disaster_emergency';
  if (HEALTH_EMERGENCY_PATTERN.test(text)) return 'health_emergency';
  if (SECURITY_EMERGENCY_PATTERN.test(text)) return 'security_emergency';
  return null;
}

function uniqueDepartments(list: readonly Department[]): Department[] {
  return [...new Set(list)];
}

/**
 * Classifies a reported issue and decides its owning department, all notified departments, severity, SLA and target roles.
 * Disaster, health and security emergencies always override non-urgent severities and alert all on-duty operational staff (14.8.9).
 */
export function routeReportedIssue(input: IssueRouteInput): IssueRouteDecision {
  const text = input.text ?? '';
  const detectedEmergencyCategory = detectEmergencyCategory(text);
  const explicitEmergencyCategory =
    input.category === 'disaster_emergency' ||
    input.category === 'health_emergency' ||
    input.category === 'security_emergency';
  const isEmergency =
    Boolean(input.emergency) ||
    input.severity === 'emergency' ||
    explicitEmergencyCategory ||
    detectedEmergencyCategory !== null;

  let category: IssueCategory = input.category ?? 'general';
  if (!input.category) {
    if (detectedEmergencyCategory) {
      category = detectedEmergencyCategory;
    } else if (COMPLAINT_PATTERN.test(text)) {
      category = 'guest_complaint';
    } else {
      const hit = KEYWORD_RULES.find((rule) => rule.pattern.test(text));
      category = hit ? hit.category : 'general';
    }
  } else if (detectedEmergencyCategory && !explicitEmergencyCategory) {
    // Safety net: if caller passed a routine category (e.g. room_cleaning) but text says fire/earthquake/ambulance, upgrade category.
    category = detectedEmergencyCategory;
  }

  const defaults = CATEGORY_DEFAULTS[category];
  const department = input.department ?? defaults.department;
  const severity: IssueSeverity = isEmergency ? 'emergency' : (input.severity ?? defaults.severity);

  const extraNotify: Department[] = [];
  if (category === 'guest_complaint') {
    if (CLEANLINESS_HINT_PATTERN.test(text)) extraNotify.push('housekeeping');
    if (FNB_HINT_PATTERN.test(text)) extraNotify.push('fnb_kitchen');
    if (MAINTENANCE_HINT_PATTERN.test(text)) extraNotify.push('maintenance');
  }
  if (category === 'broken_thing' && /\b(glass|shattered|pecah|kaca)\b/i.test(text)) {
    // Broken glass needs housekeeping cleanup alongside maintenance repair.
    extraNotify.push('housekeeping');
  }

  const notifyDepartments =
    category === 'disaster_emergency'
      ? [...DEPARTMENTS]
      : uniqueDepartments([department, ...defaults.notifyDepartments, ...extraNotify]);

  const targetRoles =
    severity === 'emergency'
      ? ALL_OPERATIONAL_ROLES
      : [...new Set(notifyDepartments.flatMap((dept) => DEFAULT_DEPARTMENT_ROLES[dept]))];

  return {
    category,
    department,
    notifyDepartments,
    severity,
    targetRoles,
    slaMinutes: DEFAULT_SLA_MINUTES[severity],
    bypassQuietHours: severity === 'emergency' || severity === 'high',
    isEmergency: severity === 'emergency',
  };
}

/** Maps issue severity to the existing staff_alerts severity enum. */
export function toAlertSeverity(severity: IssueSeverity): 'low' | 'medium' | 'high' | 'critical' {
  switch (severity) {
    case 'emergency':
      return 'critical';
    case 'high':
      return 'high';
    case 'normal':
      return 'medium';
    case 'low':
      return 'low';
  }
}

function parseClockMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

interface LocalClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  isoDate: string;
  minutesOfDay: number;
}

function localClockIn(timeZone: string, at: Date): LocalClock {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);

  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00';
  const yearStr = get('year');
  const monthStr = get('month');
  const dayStr = get('day');
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  return {
    year: Number(yearStr),
    month: Number(monthStr),
    day: Number(dayStr),
    hour,
    minute,
    second,
    isoDate: `${yearStr}-${monthStr}-${dayStr}`,
    minutesOfDay: hour * 60 + minute,
  };
}

function wallClockToUtc(timeZone: string, isoDate: string, minutesOfDay: number): Date {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const hour = Math.floor(minutesOfDay / 60);
  const minute = minutesOfDay % 60;
  const targetAsUtcMs = Date.UTC(y, m - 1, d, hour, minute, 0, 0);

  let utcMs = targetAsUtcMs;
  for (let pass = 0; pass < 2; pass++) {
    const shown = localClockIn(timeZone, new Date(utcMs));
    const shownAsUtcMs = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second, 0);
    const diff = targetAsUtcMs - shownAsUtcMs;
    if (diff === 0) break;
    utcMs += diff;
  }
  return new Date(utcMs);
}

export interface IssueScheduleInput {
  now: Date;
  timeZone: string;
  severity: IssueSeverity;
  slaMinutes: number;
  quietHoursStart?: string;
  quietHoursEnd?: string;
}

export interface IssueSchedule {
  notifyAfterAt: Date;
  slaDueAt: Date;
  heldForQuietHours: boolean;
}

/**
 * Computes when department staff should be notified and when SLA escalation triggers (20.5.5, 23.5.7).
 * Emergency and high issues notify immediately at any hour; normal and low issues reported during hotel
 * quiet hours wait until quiet_hours_end + 5 minutes (07:05 by default) so non-urgent tasks do not wake staff.
 */
export function computeIssueSchedule(input: IssueScheduleInput): IssueSchedule {
  const slaMs = Math.max(1, Math.round(input.slaMinutes)) * 60_000;
  const bypassQuietHours = input.severity === 'emergency' || input.severity === 'high';
  if (bypassQuietHours) {
    return {
      notifyAfterAt: new Date(input.now.getTime()),
      slaDueAt: new Date(input.now.getTime() + slaMs),
      heldForQuietHours: false,
    };
  }

  const startMin = parseClockMinutes(input.quietHoursStart ?? DEFAULT_QUIET_HOURS_START);
  const endMin = parseClockMinutes(input.quietHoursEnd ?? DEFAULT_QUIET_HOURS_END);
  if (startMin === null || endMin === null || startMin === endMin) {
    return {
      notifyAfterAt: new Date(input.now.getTime()),
      slaDueAt: new Date(input.now.getTime() + slaMs),
      heldForQuietHours: false,
    };
  }

  const local = localClockIn(input.timeZone, input.now);
  const wrapsMidnight = startMin > endMin;
  const inQuietHours = wrapsMidnight
    ? local.minutesOfDay >= startMin || local.minutesOfDay < endMin
    : local.minutesOfDay >= startMin && local.minutesOfDay < endMin;

  if (!inQuietHours) {
    return {
      notifyAfterAt: new Date(input.now.getTime()),
      slaDueAt: new Date(input.now.getTime() + slaMs),
      heldForQuietHours: false,
    };
  }

  const releaseDate = wrapsMidnight && local.minutesOfDay >= startMin ? addDays(local.isoDate, 1) : local.isoDate;
  const rawReleaseMin = endMin + QUIET_HOURS_RELEASE_BUFFER_MINUTES;
  const finalDate = rawReleaseMin >= 1440 ? addDays(releaseDate, 1) : releaseDate;
  const finalMin = rawReleaseMin % 1440;
  const notifyAfterAt = wallClockToUtc(input.timeZone, finalDate, finalMin);

  return {
    notifyAfterAt,
    slaDueAt: new Date(notifyAfterAt.getTime() + slaMs),
    heldForQuietHours: true,
  };
}

export interface StaffRecipientCandidate {
  userId: number;
  name: string;
  email: string | null;
  role: Role;
  department: Department | null;
  propertyScope: readonly number[] | null;
  unitScope: readonly number[] | null;
  isActive: boolean;
}

export interface DepartmentRoutingOverride {
  department?: Department;
  notifyRoles?: readonly Role[];
  extraEmails?: readonly string[];
  isActive?: boolean;
}

export interface ResolvedRecipient {
  email: string;
  role: Role | 'external';
  /** True for housekeeping staff so guest personal data and money stay hidden (12.3.2). */
  hideGuestPii: boolean;
}

/**
 * Resolves who should be notified across one or more target departments, enforcing hotel scope, room scope,
 * IT-support exclusion, emergency all-hands broadcast, and housekeeping guest-PII redaction (12.3.2, 14.8.9).
 */
export function resolveIssueRecipients(input: {
  department: Department;
  notifyDepartments?: readonly Department[];
  severity: IssueSeverity;
  propertyId: number;
  unitId: number | null;
  staff: readonly StaffRecipientCandidate[];
  rule?: DepartmentRoutingOverride | null;
  rules?: readonly DepartmentRoutingOverride[];
}): ResolvedRecipient[] {
  const departments = uniqueDepartments([input.department, ...(input.notifyDepartments ?? [])]);
  const ruleList: DepartmentRoutingOverride[] = [
    ...(input.rules ?? []),
    ...(input.rule ? [{ ...input.rule, department: input.rule.department ?? input.department }] : []),
  ];
  const ruleByDept = new Map<Department, DepartmentRoutingOverride>();
  for (const rule of ruleList) {
    if (rule.department) ruleByDept.set(rule.department, rule);
  }

  const targetRoles = new Set<Role>();
  if (input.severity === 'emergency') {
    for (const role of ALL_OPERATIONAL_ROLES) targetRoles.add(role);
  } else {
    for (const dept of departments) {
      const custom = ruleByDept.get(dept);
      const roles =
        custom && (custom.isActive ?? true) && custom.notifyRoles?.length
          ? custom.notifyRoles
          : DEFAULT_DEPARTMENT_ROLES[dept];
      for (const role of roles) targetRoles.add(role);
    }
  }

  const seen = new Set<string>();
  const resolved: ResolvedRecipient[] = [];

  for (const person of input.staff) {
    if (!person.isActive || !person.email || person.role === 'it_support') continue;
    if (!canSeeHotel(person.propertyScope, input.propertyId)) continue;
    if (person.unitScope !== null && input.unitId !== null && !person.unitScope.includes(input.unitId)) continue;

    const matchesDepartment = person.department !== null && departments.includes(person.department);
    const matchesRole = targetRoles.has(person.role);
    const isEmergencyBroadcast = input.severity === 'emergency';

    if (!matchesDepartment && !matchesRole && !isEmergencyBroadcast) continue;

    const email = person.email.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);

    resolved.push({
      email,
      role: person.role,
      hideGuestPii: person.role === 'housekeeping',
    });
  }

  // Include active external emails configured on any notified department (or all departments on disaster emergency).
  for (const dept of departments) {
    const custom = ruleByDept.get(dept);
    if (!custom || !(custom.isActive ?? true) || !custom.extraEmails?.length) continue;
    for (const raw of custom.extraEmails) {
      const email = raw.trim().toLowerCase();
      if (!email?.includes('@') || seen.has(email)) continue;
      seen.add(email);
      resolved.push({
        email,
        role: 'external',
        // External department contacts (e.g. maintenance vendor) only need room and issue details.
        hideGuestPii: dept === 'housekeeping' || dept === 'maintenance',
      });
    }
  }

  return resolved;
}

/** True when an open issue has passed its SLA deadline without acknowledgement or prior escalation. */
export function isIssueOverdueForEscalation(
  issue: { status: IssueStatus; slaDueAt: Date; notifyAfterAt: Date; escalatedAt: Date | null },
  now: Date,
): boolean {
  return (
    issue.status === 'open' &&
    issue.escalatedAt === null &&
    issue.notifyAfterAt.getTime() <= now.getTime() &&
    issue.slaDueAt.getTime() <= now.getTime()
  );
}

const DEPARTMENT_LABELS: Record<Department, string> = {
  housekeeping: 'Housekeeping',
  maintenance: 'Maintenance',
  front_desk: 'Front Desk',
  fnb_kitchen: 'Food & Beverage',
  transport: 'Transport',
  spa_wellness: 'Spa & Wellness',
  billing: 'Billing',
  management: 'Management',
};

function subjectPrefix(
  category: IssueCategory | undefined,
  severity: IssueSeverity,
  deptLabel: string,
  escalation?: boolean,
) {
  if (escalation) return '[ESCALATION]';
  if (category === 'disaster_emergency') return '[DISASTER EMERGENCY]';
  if (category === 'health_emergency') return '[HEALTH EMERGENCY]';
  if (category === 'security_emergency') return '[SECURITY EMERGENCY]';
  if (severity === 'emergency') return '[EMERGENCY]';
  if (category === 'guest_complaint') return '[COMPLAINT]';
  if (category === 'broken_thing') return '[BROKEN ITEM]';
  if (severity === 'high') return '[URGENT]';
  return `[${deptLabel}]`;
}

/**
 * Formats an email notification for a department issue.
 * Always scrubs card numbers and strips guest personal details for housekeeping/redacted recipients (12.3.2, 23.3.5).
 */
export function formatIssueEmail(input: {
  hotelName: string;
  category?: IssueCategory;
  department: Department;
  notifyDepartments?: readonly Department[];
  severity: IssueSeverity;
  source: IssueSource;
  title: string;
  summary: string;
  unitLabel: string | null;
  bookingReference: string | null;
  guestName: string | null;
  slaDueAt: Date;
  hideGuestPii: boolean;
  escalation?: boolean;
}): { subject: string; text: string } {
  const deptLabel = DEPARTMENT_LABELS[input.department];
  const cleanTitle = scrubCardNumbers(input.title);
  const cleanSummary = scrubCardNumbers(input.summary);
  const prefix = subjectPrefix(input.category, input.severity, deptLabel, input.escalation);

  const roomPart = input.unitLabel ? ` (${input.unitLabel})` : '';
  const subject = `${prefix} ${deptLabel}${roomPart}: ${cleanTitle}`.slice(0, 180);

  const notifiedLabels = uniqueDepartments([input.department, ...(input.notifyDepartments ?? [])]).map(
    (dept) => DEPARTMENT_LABELS[dept],
  );

  const lines = [
    `Hotel: ${input.hotelName}`,
    `Primary department: ${deptLabel}`,
    `Notified departments: ${notifiedLabels.join(', ')}`,
    `Priority: ${input.severity.toUpperCase()}`,
    `Source: ${input.source.replaceAll('_', ' ')}`,
  ];
  if (input.unitLabel) lines.push(`Room: ${input.unitLabel}`);
  if (!input.hideGuestPii) {
    if (input.bookingReference) lines.push(`Booking: ${input.bookingReference}`);
    if (input.guestName) lines.push(`Guest: ${input.guestName}`);
  }
  lines.push(`SLA due: ${input.slaDueAt.toISOString()}`);
  lines.push('', `Issue: ${cleanTitle}`);
  if (cleanSummary) lines.push('', cleanSummary);

  if (input.category === 'health_emergency') {
    lines.push('', 'ACTION REQUIRED: Dispatch on-site assistance and contact emergency medical services immediately.');
  } else if (input.category === 'disaster_emergency') {
    lines.push('', 'ACTION REQUIRED: Activate hotel emergency and evacuation procedures and account for all guests.');
  } else if (input.category === 'security_emergency') {
    lines.push(
      '',
      'ACTION REQUIRED: Alert duty manager and security immediately and contact local authorities if needed.',
    );
  }

  if (input.escalation) {
    lines.push('', 'This issue was not acknowledged before its SLA deadline. Please review and assign it now.');
  }

  return { subject, text: lines.join('\n') };
}
