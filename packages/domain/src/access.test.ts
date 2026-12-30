import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ACTIONS, type Action, can, canHelp, canSeeHotel, needsSecondCode, ROLES, type Role } from './access.ts';

// The row of the table in build file 02 for each action.
// helpOwner and the IT role are not in the table yet. They have their own test below.
// readVouchers (B65/B68), reverseBillLine (11.1.6), workIssues (department issue triggers) and operateIot (Section 37) have their own tests below.
const ROWS: Record<
  Exclude<Action, 'helpOwner' | 'readVouchers' | 'reverseBillLine' | 'workIssues' | 'operateIot'>,
  string
> = {
  changeOwnAccount: 'Change own name, language and password',
  manageStaff: 'Change hotel profile, settings, keys and staff accounts',
  seeAlerts: 'See and close alerts',
  seeCalendar: 'See the calendar',
  seeBookings: 'See bookings',
  seeGuests: 'See guest records',
  readRooms: 'Read rooms, prices, rate plans and rules',
  changeRooms: 'Change rooms, prices, rate plans and rules',
  closeDates: 'Close and open room dates',
  changeVouchers: 'Change extras and vouchers',
  seeBookingSites: 'See booking sites and resolve conflicts',
  approveRefunds: 'Approve and record refunds',
  seeReports: 'See reports (17.5)',
  seeSetup: 'Read the hotel profile and setup list',
  importData: 'Import data and undo an import',
};

// The column order of that table.
const COLUMNS: readonly Role[] = ['owner', 'manager', 'reservations', 'accountant', 'marketing', 'housekeeping'];

test('26.1.2 each action permits the roles that the table of build file 02 shows', () => {
  const file = readFileSync(new URL('../../../docs/build/release-1/02-accounts.md', import.meta.url), 'utf8');
  for (const [action, label] of Object.entries(ROWS) as [keyof typeof ROWS, string][]) {
    const line = file.split('\n').find((row) => row.startsWith(`| ${label} |`));
    assert.ok(line, label);
    const cells = line
      .split('|')
      .slice(2, -1)
      .map((cell) => cell.trim());
    assert.equal(cells.length, COLUMNS.length, label);
    const expected = COLUMNS.filter((_, index) => cells[index] !== 'No');
    const permitted = ACTIONS[action].filter((role) => role !== 'it_support');
    assert.deepEqual(permitted.sort(), [...expected].sort(), label);
  }
});

test('26.3.3 owner, manager, accountant and IT support need a second code', () => {
  assert.deepEqual(ROLES.filter(needsSecondCode), ['owner', 'manager', 'accountant', 'it_support']);
});

test('IT support helps an owner and does nothing else in the business', () => {
  const actions = (Object.keys(ACTIONS) as Action[]).filter((action) => can('it_support', action));
  assert.deepEqual(actions, ['changeOwnAccount', 'helpOwner']);
  assert.equal(can('owner', 'helpOwner'), false);
  assert.equal(canHelp({ role: 'manager', hotels: null }, { role: 'it_support', hotels: null }), false);
});

test('26.1.4 a limit shows only its hotels, and an empty list shows none', () => {
  assert.equal(canSeeHotel(null, 1), true);
  assert.equal(canSeeHotel([1, 2], 2), true);
  assert.equal(canSeeHotel([1, 2], 3), false);
  assert.equal(canSeeHotel([], 1), false);
});

test('a manager helps staff of the same hotels, but no owner and no other manager', () => {
  const manager = { role: 'manager', hotels: [1] } as const;
  assert.equal(canHelp(manager, { role: 'reservations', hotels: [1] }), true);
  assert.equal(canHelp(manager, { role: 'owner', hotels: null }), false);
  assert.equal(canHelp(manager, { role: 'manager', hotels: [1] }), false);
  assert.equal(canHelp(manager, { role: 'housekeeping', hotels: [1, 2] }), false);
  assert.equal(canHelp(manager, { role: 'accountant', hotels: null }), false);
  assert.equal(canHelp({ role: 'manager', hotels: null }, { role: 'accountant', hotels: null }), true);
  assert.equal(canHelp({ role: 'owner', hotels: null }, { role: 'manager', hotels: null }), true);
  assert.equal(canHelp({ role: 'reservations', hotels: null }, { role: 'housekeeping', hotels: [1] }), false);
});

test('B65 and B68: the front desk reads extras and vouchers, and the accountant does not', () => {
  assert.deepEqual(
    ROLES.filter((role) => can(role, 'readVouchers')),
    ['owner', 'manager', 'reservations', 'marketing'],
  );
});

test('operational staff can work department issues, while IT support cannot', () => {
  assert.deepEqual(
    ROLES.filter((role) => can(role, 'workIssues')),
    ['owner', 'manager', 'reservations', 'accountant', 'marketing', 'housekeeping'],
  );
});

test('37.6.1 only owner, manager and front desk can dispatch IoT room access commands', () => {
  assert.deepEqual(
    ROLES.filter((role) => can(role, 'operateIot')),
    ['owner', 'manager', 'reservations'],
  );
});

test('11.1.6 only owner, manager and accountant can reverse a bill line', () => {
  assert.deepEqual(
    ROLES.filter((role) => can(role, 'reverseBillLine')),
    ['owner', 'manager', 'accountant'],
  );
});
