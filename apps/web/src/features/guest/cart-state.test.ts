// Unit tests for guest cart state rules (3.3.1 to 3.3.6, T-15 to T-18).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  addRoomToCart,
  defaultDialPrefix,
  emptyCart,
  parseCartState,
  removeRoomFromCart,
  setExtraQuantity,
} from './cart-state.ts';

describe('guest cart state', () => {
  const flexRoom = {
    offer_id: 'type:1',
    rate_plan_id: 10,
    policy_id: 1,
    room_name: 'Garden Villa',
    rate_name: 'Flexible Rate',
  };
  const nonRefRoom = {
    offer_id: 'room:5',
    rate_plan_id: 20,
    policy_id: 2,
    room_name: 'Lotus Studio',
    rate_name: 'Non-refundable',
  };

  test('T-16 enforces 9-room limit and removes individual rooms cleanly', () => {
    let cart = emptyCart();
    for (let i = 1; i <= 9; i++) {
      const added = addRoomToCart(cart, flexRoom, `r-${i}`);
      assert.equal(added.ok, true);
      if (added.ok) cart = added.state;
    }
    const tenth = addRoomToCart(cart, flexRoom, 'r-10');
    assert.deepEqual(tenth, { ok: false, reason: 'MAX_ROOMS' });

    const afterRemove = removeRoomFromCart(cart, 'r-5');
    assert.equal(afterRemove.rooms.length, 8);
    assert.equal(
      afterRemove.rooms.some((r) => r.id === 'r-5'),
      false,
    );
  });

  test('T-17 refuses a rate with a different cancellation policy', () => {
    const first = addRoomToCart(emptyCart(), flexRoom, 'r-1');
    assert.equal(first.ok, true);
    if (!first.ok) return;
    const mismatch = addRoomToCart(first.state, nonRefRoom, 'r-2');
    assert.deepEqual(mismatch, { ok: false, reason: 'POLICY_MISMATCH' });
  });

  test('3.3.6 clamps extra quantities and removes extras set back to 0', () => {
    let cart = setExtraQuantity(emptyCart(), 7, 2, 3);
    assert.deepEqual(cart.extras, [{ addon_id: 7, quantity: 2 }]);
    cart = setExtraQuantity(cart, 7, 99, 3);
    assert.deepEqual(cart.extras, [{ addon_id: 7, quantity: 3 }]);
    cart = setExtraQuantity(cart, 7, 0, 3);
    assert.deepEqual(cart.extras, []);
  });

  test('parses persisted state safely and derives browser dial prefixes', () => {
    const parsed = parseCartState(
      JSON.stringify({ rooms: [{ ...flexRoom, id: 'a' }], extras: [{ addon_id: 3, quantity: 1 }] }),
    );
    assert.equal(parsed.rooms.length, 1);
    assert.equal(parsed.details.marketing_opt_in, false);
    assert.equal(parsed.details.whatsapp_opt_in, false);
    assert.equal(defaultDialPrefix('en-AU'), '+61 ');
    assert.equal(defaultDialPrefix('id-ID'), '+62 ');
    assert.equal(defaultDialPrefix('en-GB'), '+44 ');
    assert.equal(defaultDialPrefix(undefined), '+62 ');
  });
});
