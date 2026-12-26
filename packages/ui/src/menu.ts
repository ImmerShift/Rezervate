// The one staff menu. Every staff screen shows this list, in this order.
// An item with release "later" is in the Stitch design but must not show in Release 1 (34.3.3).

import type { IconName } from './icons/paths.ts';

export type MenuKey =
  | 'today'
  | 'alerts'
  | 'calendar'
  | 'bookings'
  | 'groups'
  | 'guests'
  | 'chat'
  | 'rooms'
  | 'rates'
  | 'ratePlans'
  | 'vouchers'
  | 'bookingSites'
  | 'cleaning'
  | 'orders'
  | 'reviews'
  | 'cash'
  | 'refunds'
  | 'roomOwners'
  | 'reports'
  | 'setup'
  | 'import'
  | 'settings'
  | 'staff';

export type MenuGroupKey = 'frontDesk' | 'propertySales' | 'operations' | 'finance' | 'workspace';

export type MenuItem = { key: MenuKey } & ({ release: 1; icon: IconName } | { release: 'later' });

export interface MenuGroup {
  key: MenuGroupKey;
  items: readonly MenuItem[];
}

const now = (key: MenuKey & IconName): MenuItem => ({ key, release: 1, icon: key });
const later = (key: MenuKey): MenuItem => ({ key, release: 'later' });

export const STAFF_MENU: readonly MenuGroup[] = [
  {
    key: 'frontDesk',
    items: [
      later('today'),
      // "Things that need a person" (8.2). The menu shows the number of open alerts.
      now('alerts'),
      now('calendar'),
      now('bookings'),
      later('groups'),
      now('guests'),
      later('chat'),
    ],
  },
  {
    key: 'propertySales',
    items: [now('rooms'), now('rates'), now('ratePlans'), now('vouchers'), now('bookingSites')],
  },
  { key: 'operations', items: [later('cleaning'), later('orders'), later('reviews')] },
  { key: 'finance', items: [later('cash'), now('refunds'), later('roomOwners'), now('reports')] },
  { key: 'workspace', items: [now('setup'), now('import'), now('settings'), now('staff')] },
];

export interface ShownMenuGroup {
  key: MenuGroupKey;
  items: readonly { key: MenuKey; icon: IconName }[];
}

/** What a hotel sees in Release 1. A group with no item does not show. */
export function releaseOneMenu(): ShownMenuGroup[] {
  return STAFF_MENU.flatMap((group) => {
    const items = group.items.flatMap((item) => (item.release === 1 ? [{ key: item.key, icon: item.icon }] : []));
    return items.length > 0 ? [{ key: group.key, items }] : [];
  });
}
