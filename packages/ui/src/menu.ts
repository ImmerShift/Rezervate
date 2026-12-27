// The one staff menu. Every staff screen shows this list, in this order.
// It holds the functions of Release 1 only (34.3.3). The Stitch design shows more. A later release adds them here.

export type MenuKey =
  | 'alerts'
  | 'calendar'
  | 'bookings'
  | 'guests'
  | 'rooms'
  | 'rates'
  | 'ratePlans'
  | 'vouchers'
  | 'bookingSites'
  | 'refunds'
  | 'reports'
  | 'setup'
  | 'import'
  | 'settings'
  | 'staff';

export type MenuGroupKey = 'frontDesk' | 'propertySales' | 'finance' | 'workspace';

export const STAFF_MENU: readonly { key: MenuGroupKey; items: readonly MenuKey[] }[] = [
  // "alerts" is the list of things that need a person (8.2). The menu shows the number of open alerts.
  { key: 'frontDesk', items: ['alerts', 'calendar', 'bookings', 'guests'] },
  { key: 'propertySales', items: ['rooms', 'rates', 'ratePlans', 'vouchers', 'bookingSites'] },
  { key: 'finance', items: ['refunds', 'reports'] },
  { key: 'workspace', items: ['setup', 'import', 'settings', 'staff'] },
];
