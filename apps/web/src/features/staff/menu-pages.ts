// The address of each menu page, and the action that a role needs to see it (26.1.2).
import { type Action, can, helpsStaff, type Role } from '@rezervate/domain';
import type { MenuKey } from '@rezervate/ui';

const PAGES: Record<MenuKey, { path: string; action: Action }> = {
  alerts: { path: 'alerts', action: 'seeAlerts' },
  calendar: { path: 'calendar', action: 'seeCalendar' },
  bookings: { path: 'bookings', action: 'seeBookings' },
  guests: { path: 'guests', action: 'seeGuests' },
  rooms: { path: 'rooms', action: 'readRooms' },
  rates: { path: 'rates', action: 'readRooms' },
  ratePlans: { path: 'rate-plans', action: 'readRooms' },
  vouchers: { path: 'vouchers', action: 'changeVouchers' },
  bookingSites: { path: 'booking-sites', action: 'seeBookingSites' },
  refunds: { path: 'refunds', action: 'approveRefunds' },
  reports: { path: 'reports', action: 'seeReports' },
  setup: { path: 'setup', action: 'seeSetup' },
  import: { path: 'import', action: 'importData' },
  // A manager reads the hotel profile there (7.2.4). Only an owner changes it.
  settings: { path: 'settings', action: 'seeSetup' },
  staff: { path: 'staff', action: 'manageStaff' },
};

export const hrefFor = (key: MenuKey) => `/admin/${PAGES[key].path}`;
export const mayOpen = (role: Role, key: MenuKey) =>
  // A manager opens the staff page to help with photos and first passwords, IT support to help an owner.
  key === 'staff' ? helpsStaff(role) || can(role, 'helpOwner') : can(role, PAGES[key].action);
export const pageAt = (path: string) => (Object.keys(PAGES) as MenuKey[]).find((key) => PAGES[key].path === path);
