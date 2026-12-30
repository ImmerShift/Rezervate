// Who may do what (26.1). Each action is 1 row of the table in build file 02.
// access.test.ts compares them with that table. Add a row here when a request needs it.

// "it_support" is the IT person of the business. It helps a locked out owner, and sees no guests or money.
export const ROLES = [
  'owner',
  'manager',
  'reservations',
  'accountant',
  'marketing',
  'housekeeping',
  'it_support',
] as const;
/** "reservations" is the front desk role. */
export type Role = (typeof ROLES)[number];

const OWNER: readonly Role[] = ['owner'];
const MANAGERS: readonly Role[] = ['owner', 'manager'];
const DESK: readonly Role[] = ['owner', 'manager', 'reservations'];
const DESK_AND_MONEY: readonly Role[] = ['owner', 'manager', 'reservations', 'accountant'];
const OFFICE: readonly Role[] = ['owner', 'manager', 'reservations', 'accountant', 'marketing'];

export const ACTIONS = {
  changeOwnAccount: ROLES,
  manageStaff: OWNER,
  seeAlerts: DESK_AND_MONEY,
  seeCalendar: DESK_AND_MONEY,
  seeBookings: DESK_AND_MONEY,
  seeGuests: OFFICE,
  readRooms: OFFICE,
  changeRooms: MANAGERS,
  closeDates: DESK,
  // B65 and B68: the front desk reads extras and vouchers, and only these roles change them.
  readVouchers: ['owner', 'manager', 'reservations', 'marketing'],
  changeVouchers: ['owner', 'manager', 'marketing'],
  seeBookingSites: DESK,
  approveRefunds: ['owner', 'manager', 'accountant'],
  // 11.1.6 (T-228): only owner, manager and accountant can reverse a bill line.
  reverseBillLine: ['owner', 'manager', 'accountant'],
  // Front desk and marketing see only some reports. The report screens limit them.
  seeReports: OFFICE,
  seeSetup: MANAGERS,
  // Operational hotel staff see and work reported department issues (housekeeping is filtered to own department, no PII).
  workIssues: ['owner', 'manager', 'reservations', 'accountant', 'marketing', 'housekeeping'],
  // Front desk and management dispatch room access and smart-room hardware commands (Section 37).
  operateIot: DESK,
  importData: OWNER,
  helpOwner: ['it_support'],
} as const satisfies Record<string, readonly Role[]>;

export type Action = keyof typeof ACTIONS;

export const can = (role: Role, action: Action): boolean => (ACTIONS[action] as readonly Role[]).includes(role);

/** The owner and the managers help other staff with their photo and first password. */
export const helpsStaff = (role: Role): boolean => (MANAGERS as readonly Role[]).includes(role);

export interface Member {
  role: Role;
  /** The hotels of the limit. Null means all. */
  hotels: readonly number[] | null;
}

/**
 * True when `actor` may set the photo or the first password of `target`. A manager does not reach an owner,
 * a different manager or a person who works outside the hotels of the manager. With the password of a person,
 * the helper could sign in as that person.
 */
export function canHelp(actor: Member, target: Member): boolean {
  if (actor.role === 'owner') return true;
  // The IT person can reset the second code of an owner, so a manager does not reach that account.
  if (actor.role !== 'manager' || helpsStaff(target.role) || target.role === 'it_support') return false;
  if (actor.hotels === null) return true;
  return target.hotels?.every((id) => actor.hotels?.includes(id)) ?? false;
}

/** These roles also enter a second code at sign in (26.3.3). */
export const needsSecondCode = (role: Role): boolean =>
  role === 'owner' || role === 'manager' || role === 'accountant' || role === 'it_support';

/** The hotels that a user can see (26.1.4). Empty (null) means all. An empty list means none. */
export const canSeeHotel = (scope: readonly number[] | null, hotelId: number): boolean =>
  scope === null || scope.includes(hotelId);
