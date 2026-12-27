// Who may do what (26.1). Each action is 1 row of the table in build file 02.
// access.test.ts compares them with that table. Add a row here when a request needs it.

export const ROLES = ['owner', 'manager', 'reservations', 'accountant', 'marketing', 'housekeeping'] as const;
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
  changeVouchers: ['owner', 'manager', 'marketing'],
  seeBookingSites: DESK,
  approveRefunds: ['owner', 'manager', 'accountant'],
  // Front desk and marketing see only some reports. The report screens limit them.
  seeReports: OFFICE,
  seeSetup: MANAGERS,
  importData: OWNER,
} as const satisfies Record<string, readonly Role[]>;

export type Action = keyof typeof ACTIONS;

export const can = (role: Role, action: Action): boolean => (ACTIONS[action] as readonly Role[]).includes(role);

/** These roles also enter a second code at sign in (26.3.3). */
export const needsSecondCode = (role: Role): boolean => role === 'owner' || role === 'manager' || role === 'accountant';

/** The hotels that a user can see (26.1.4). Empty (null) means all. An empty list means none. */
export const canSeeHotel = (scope: readonly number[] | null, hotelId: number): boolean =>
  scope === null || scope.includes(hotelId);
