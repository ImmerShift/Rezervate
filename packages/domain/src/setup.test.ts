import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  guestAges,
  HOTEL_SWITCHES,
  hotelSwitches,
  type SetupFacts,
  setupSteps,
  takesBookings,
  wrongAges,
} from './setup.ts';

const complete: SetupFacts = {
  hotel: {
    name: 'Example Villa',
    street: 'Jalan Contoh 1',
    whatsapp: '+628000000000',
    email: 'hello@example.test',
    checkInTime: '15:00',
    checkOutTime: '10:00',
  },
  taxSaved: true,
  rooms: true,
  rates: true,
  cancelRule: true,
  houseRules: true,
  paymentKeys: true,
  owners: [true],
};
const open = (facts: SetupFacts) =>
  setupSteps(facts)
    .filter((step) => !step.done)
    .map((step) => step.key);

test('7.1.2 the setup list has 8 steps, and names the open ones', () => {
  assert.equal(setupSteps(complete).length, 8);
  assert.deepEqual(open(complete), []);
  assert.deepEqual(open({ ...complete, hotel: { ...complete.hotel, street: '  ' } }), ['details']);
  assert.deepEqual(open({ ...complete, taxSaved: false, paymentKeys: false }), ['tax', 'payment_keys']);
  // 1 owner without a second code keeps the step open.
  assert.deepEqual(open({ ...complete, owners: [true, false] }), ['second_factor']);
  assert.deepEqual(open({ ...complete, owners: [] }), ['second_factor']);
});

test('7.1.1 7.1.7 a hotel takes bookings only while it is open', () => {
  assert.equal(takesBookings({ openedAt: null, settings: {} }), false);
  assert.equal(takesBookings({ openedAt: new Date(), settings: {} }), true);
  assert.equal(takesBookings({ openedAt: new Date(), settings: { online_closed: true } }), false);
});

test('7.2.10 a new hotel has each function off and 90 days for found items', () => {
  const values = hotelSwitches({});
  assert.equal(values.lost_item_days, 90);
  assert.equal(
    HOTEL_SWITCHES.every((key) => values[key] === false),
    true,
  );
  assert.equal(hotelSwitches({ tips_on: true }).tips_on, true);
});

test('7.3.6 a free child is younger than an adult, and an infant is within the free ages', () => {
  assert.deepEqual(wrongAges(guestAges({})), []);
  assert.deepEqual(wrongAges(guestAges({ free_child_max_age: 12 })), ['free_child_max_age']);
  assert.deepEqual(wrongAges(guestAges({ free_child_max_age: 0 })), ['infant_below_age']);
});
