import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ACTIONS, type Action, canSeeHotel, needsSecondCode, ROLES, type Role } from './access.ts';

// The row of the table in build file 02 for each action.
const ROWS: Record<Action, string> = {
  changeOwnAccount: 'Change own name, language and password',
  manageStaff: 'Change hotel profile, settings, keys and staff accounts',
  seeAlerts: 'See and close alerts',
  seeCalendar: 'See the calendar',
  seeBookings: 'See bookings',
  seeGuests: 'See guest records',
  readRooms: 'Read rooms, prices, rate plans and rules',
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
  for (const [action, label] of Object.entries(ROWS) as [Action, string][]) {
    const line = file.split('\n').find((row) => row.startsWith(`| ${label} |`));
    assert.ok(line, label);
    const cells = line
      .split('|')
      .slice(2, -1)
      .map((cell) => cell.trim());
    assert.equal(cells.length, ROLES.length, label);
    const expected = COLUMNS.filter((_, index) => cells[index] !== 'No');
    assert.deepEqual([...ACTIONS[action]].sort(), [...expected].sort(), label);
  }
});

test('26.3.3 owner, manager and accountant need a second code', () => {
  assert.deepEqual(ROLES.filter(needsSecondCode), ['owner', 'manager', 'accountant']);
});

test('26.1.4 a limit shows only its hotels, and an empty list shows none', () => {
  assert.equal(canSeeHotel(null, 1), true);
  assert.equal(canSeeHotel([1, 2], 2), true);
  assert.equal(canSeeHotel([1, 2], 3), false);
  assert.equal(canSeeHotel([], 1), false);
});
