import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  allocateRoomDiscounts,
  BOOKING_STATUS_ACTIONS,
  calculateCancellationRefund,
  cancelSchedule,
  canGuestCancelBooking,
  canMoveAssignedRoom,
  canRecoverBooking,
  canTransitionBooking,
  formatBookingReference,
  guestDetailsFaults,
  isBookingLinkExpired,
  planRoomMove,
  suggestEmail,
  type UnitSpan,
} from './booking.ts';

describe('booking domain rules (3.3, 3.4)', () => {
  test('3.4.28 enforces Figure 17 booking status transitions', () => {
    assert.equal(canTransitionBooking('hold', 'confirmed'), true);
    assert.equal(canTransitionBooking('hold', 'expired'), true);
    assert.equal(canTransitionBooking('hold', 'cancelled'), true);
    assert.equal(canTransitionBooking('hold', 'checked_in'), false);
    assert.equal(canTransitionBooking('expired', 'paid_needs_rebooking'), true);
    assert.equal(canTransitionBooking('expired', 'confirmed'), false);
    assert.equal(canTransitionBooking('cancelled', 'confirmed'), false);
    assert.equal(canTransitionBooking('confirmed', 'checked_in'), true);
    assert.equal(canTransitionBooking('checked_in', 'checked_out'), true);
  });

  test('T-20 3.3.13 suggests common email domain typos without nagging valid or custom domains', () => {
    assert.equal(suggestEmail('ana@gmial.com'), 'ana@gmail.com');
    assert.equal(suggestEmail('ANA@HOTMIAL.COM'), 'ana@hotmail.com');
    assert.equal(suggestEmail('guest@yaho.com'), 'guest@yahoo.com');
    assert.equal(suggestEmail('guest@gmail.com'), null);
    assert.equal(suggestEmail('stay@examplevillas.co.id'), null);
    assert.equal(suggestEmail('not-an-email'), null);
  });

  test('T-22 3.4.2 turns refund steps into calendar date ranges', () => {
    assert.deepEqual(
      cancelSchedule(
        [
          { days_before: 14, refund_percent: 100 },
          { days_before: 7, refund_percent: 50 },
        ],
        '2027-03-12',
        '2027-02-01',
      ),
      [
        { from: null, until: '2027-02-26', refundPercent: 100 },
        { from: '2027-02-27', until: '2027-03-05', refundPercent: 50 },
        { from: '2027-03-06', until: null, refundPercent: 0 },
      ],
    );
    // Non-refundable policy yields single 0% window.
    assert.deepEqual(cancelSchedule([], '2027-03-12', '2027-02-01'), [{ from: null, until: null, refundPercent: 0 }]);
    // Past full-refund window drops out.
    assert.deepEqual(cancelSchedule([{ days_before: 14, refund_percent: 100 }], '2027-03-12', '2027-03-01'), [
      { from: null, until: null, refundPercent: 0 },
    ]);
  });

  test('T-35 3.4.27 defragments movable pooled bookings without moving blocks or fixed rooms', () => {
    const units = [101, 102];
    const spans: UnitSpan[] = [
      { reservationItemId: 1, unitId: 101, checkIn: '2027-03-12', checkOut: '2027-03-14', movable: true },
      { reservationItemId: 2, unitId: 102, checkIn: '2027-03-14', checkOut: '2027-03-16', movable: true },
    ];
    assert.deepEqual(planRoomMove(units, spans, '2027-03-12', '2027-03-16'), {
      unitId: 101,
      moves: [{ reservationItemId: 1, fromUnitId: 101, toUnitId: 102 }],
    });

    // If Ben's room (101) is fixed by staff, Ben stays put and Sari (102) moves to 101 instead.
    const benFixed: UnitSpan[] = [
      { reservationItemId: 1, unitId: 101, checkIn: '2027-03-12', checkOut: '2027-03-14', movable: false },
      { reservationItemId: 2, unitId: 102, checkIn: '2027-03-14', checkOut: '2027-03-16', movable: true },
    ];
    assert.deepEqual(planRoomMove(units, benFixed, '2027-03-12', '2027-03-16'), {
      unitId: 102,
      moves: [{ reservationItemId: 2, fromUnitId: 102, toUnitId: 101 }],
    });

    // Room 102 can be sold to this guest. Room 103 cannot, but Sari's booking can still move there.
    const threeRooms: UnitSpan[] = [
      { reservationItemId: null, unitId: 101, checkIn: '2027-03-12', checkOut: '2027-03-16', movable: false },
      { reservationItemId: 2, unitId: 102, checkIn: '2027-03-12', checkOut: '2027-03-13', movable: true },
    ];
    assert.equal(planRoomMove([102], threeRooms, '2027-03-12', '2027-03-16'), null);
    assert.deepEqual(planRoomMove([102], threeRooms, '2027-03-12', '2027-03-16', [101, 102, 103]), {
      unitId: 102,
      moves: [{ reservationItemId: 2, fromUnitId: 102, toUnitId: 103 }],
    });

    // If both are blocks or fixed rooms, no move is permitted.
    const bothFixed: UnitSpan[] = [
      { reservationItemId: null, unitId: 101, checkIn: '2027-03-12', checkOut: '2027-03-14', movable: false },
      { reservationItemId: 2, unitId: 102, checkIn: '2027-03-14', checkOut: '2027-03-16', movable: false },
    ];
    assert.equal(planRoomMove(units, bothFixed, '2027-03-12', '2027-03-16'), null);
  });

  test('3.4.9 3.4.19 validates guest fields in one pass, formats reference, and splits discounts exactly', () => {
    assert.equal(formatBookingReference('EXV', 2027, 1), 'EXV-2027-00001');
    assert.deepEqual(allocateRoomDiscounts([1_000_000, 1_000_000, 1_000_000], 100), [34, 33, 33]);
    assert.deepEqual(guestDetailsFaults({ full_name: '123', email: 'bad', phone: '12', accept_terms: false }, true), [
      'full_name',
      'email',
      'phone',
      'accept_terms',
    ]);
    assert.deepEqual(
      guestDetailsFaults(
        {
          full_name: 'Ana Dewi',
          email: 'ana@example.com',
          phone: '+6281234567890',
          country_code: 'ID',
          arrival_time: '15:30',
          accept_terms: true,
        },
        true,
      ),
      [],
    );
  });

  test('IMP-4.2 enforces guarded recovery transitions for undo check-in, check-out, no-show and reinstate', () => {
    // Undo check-in: owner/manager only, same business date, zero post-check-in charges.
    assert.deepEqual(
      canRecoverBooking({
        action: 'undo_check_in',
        status: 'checked_in',
        role: 'manager',
        reason: 'Checked in wrong room',
        currentBusinessDate: '2027-03-12',
        eventBusinessDate: '2027-03-12',
        postCheckInChargesCount: 0,
      }),
      { ok: true, nextStatus: 'confirmed' },
    );
    assert.deepEqual(
      canRecoverBooking({
        action: 'undo_check_in',
        status: 'checked_in',
        role: 'reservations',
        reason: 'Wrong room',
        currentBusinessDate: '2027-03-12',
        eventBusinessDate: '2027-03-12',
      }),
      { ok: false, fault: 'FORBIDDEN' },
    );
    assert.deepEqual(
      canRecoverBooking({
        action: 'undo_check_in',
        status: 'checked_in',
        role: 'owner',
        reason: 'Late mistake',
        currentBusinessDate: '2027-03-13',
        eventBusinessDate: '2027-03-12',
      }),
      { ok: false, fault: 'PAST_BUSINESS_DATE' },
    );
    assert.deepEqual(
      canRecoverBooking({
        action: 'undo_check_in',
        status: 'checked_in',
        role: 'owner',
        reason: 'Guest changed mind',
        currentBusinessDate: '2027-03-12',
        eventBusinessDate: '2027-03-12',
        postCheckInChargesCount: 1,
      }),
      { ok: false, fault: 'CHARGES_POSTED' },
    );

    // Undo check-out: same day and room still free.
    assert.deepEqual(
      canRecoverBooking({
        action: 'undo_check_out',
        status: 'checked_out',
        role: 'owner',
        reason: 'Guest extended stay',
        currentBusinessDate: '2027-03-14',
        eventBusinessDate: '2027-03-14',
        nightsStillFree: true,
      }),
      { ok: true, nextStatus: 'checked_in' },
    );
    assert.deepEqual(
      canRecoverBooking({
        action: 'undo_check_out',
        status: 'checked_out',
        role: 'owner',
        reason: 'Guest extended stay',
        currentBusinessDate: '2027-03-14',
        eventBusinessDate: '2027-03-14',
        nightsStillFree: false,
      }),
      { ok: false, fault: 'ROOM_TAKEN' },
    );

    // Undo no-show and reinstate cancelled require free nights and a reason.
    assert.deepEqual(
      canRecoverBooking({
        action: 'undo_no_show',
        status: 'no_show',
        role: 'manager',
        reason: 'Flight delayed past midnight',
        currentBusinessDate: '2027-03-13',
        nightsStillFree: true,
      }),
      { ok: true, nextStatus: 'confirmed' },
    );
    assert.deepEqual(
      canRecoverBooking({
        action: 'reinstate_cancelled',
        status: 'cancelled',
        role: 'owner',
        reason: 'Guest reconfirmed travel',
        currentBusinessDate: '2027-03-10',
        nightsStillFree: true,
      }),
      { ok: true, nextStatus: 'confirmed' },
    );
    assert.deepEqual(
      canRecoverBooking({
        action: 'reinstate_cancelled',
        status: 'cancelled',
        role: 'owner',
        reason: 'no',
        currentBusinessDate: '2027-03-10',
        nightsStillFree: true,
      }),
      { ok: false, fault: 'REASON_REQUIRED' },
    );
  });

  test('IMP-3.6 guards Do Not Move room lock for non-managers and requires reason on override', () => {
    assert.deepEqual(canMoveAssignedRoom({ roomLocked: false, role: 'reservations' }), { ok: true });
    assert.deepEqual(canMoveAssignedRoom({ roomLocked: true, role: 'reservations', reason: 'VIP move' }), {
      ok: false,
      fault: 'ROOM_LOCKED',
    });
    assert.deepEqual(canMoveAssignedRoom({ roomLocked: true, role: 'manager', reason: '' }), {
      ok: false,
      fault: 'REASON_REQUIRED',
    });
    assert.deepEqual(canMoveAssignedRoom({ roomLocked: true, role: 'manager', reason: 'AC repair in Villa 1' }), {
      ok: true,
    });
  });

  test('T-70, T-73, T-79, T-80, T-81, T-99 guest booking page link expiry, status actions and refund math', () => {
    // 4.1.4 (T-70): 90 days after departure is valid; 91 days after departure is expired.
    assert.equal(isBookingLinkExpired('2027-03-14', '2027-06-12'), false); // +90 days
    assert.equal(isBookingLinkExpired('2027-03-14', '2027-06-13'), true); // +91 days

    // 4.2.5 (T-73): exact action matrix per status.
    assert.deepEqual(BOOKING_STATUS_ACTIONS.hold, ['pay', 'cancel', 'whatsapp']);
    assert.deepEqual(BOOKING_STATUS_ACTIONS.confirmed, [
      'pay_balance',
      'receipts',
      'online_check_in',
      'ask_cancel_or_change',
    ]);
    assert.deepEqual(BOOKING_STATUS_ACTIONS.paid_needs_rebooking, ['receipts', 'whatsapp']);
    assert.deepEqual(BOOKING_STATUS_ACTIONS.checked_in, ['pay_balance', 'receipts', 'whatsapp']);
    assert.deepEqual(BOOKING_STATUS_ACTIONS.checked_out, ['receipts', 'book_again']);
    assert.deepEqual(BOOKING_STATUS_ACTIONS.cancelled, ['receipts', 'book_again']);
    assert.deepEqual(BOOKING_STATUS_ACTIONS.expired, ['book_again']);
    assert.deepEqual(BOOKING_STATUS_ACTIONS.no_show, ['receipts', 'whatsapp']);

    // 4.5.6 (T-81): cancel allowed only on hold or confirmed with arrival strictly after today.
    assert.equal(canGuestCancelBooking('confirmed', '2027-03-12', '2027-03-11'), true);
    assert.equal(canGuestCancelBooking('confirmed', '2027-03-12', '2027-03-12'), false);
    assert.equal(canGuestCancelBooking('checked_in', '2027-03-12', '2027-03-10'), false);

    // 4.5.1 to 4.5.5 (T-79, T-80, T-99): example booking EXV-2027-00001.
    const windows = [
      { days_before: 14, refund_percent: 100 },
      { days_before: 7, refund_percent: 50 },
    ];
    assert.deepEqual(
      calculateCancellationRefund({
        checkIn: '2027-03-12',
        today: '2027-02-26',
        paidIdr: 1_009_140,
        totalIdr: 3_363_800,
        windows,
      }),
      { daysLeft: 14, percent: 100, refundIdr: 1_009_140 },
    );
    assert.deepEqual(
      calculateCancellationRefund({
        checkIn: '2027-03-12',
        today: '2027-02-27',
        paidIdr: 1_009_140,
        totalIdr: 3_363_800,
        windows,
      }),
      { daysLeft: 13, percent: 50, refundIdr: 504_570 },
    );
    assert.deepEqual(
      calculateCancellationRefund({
        checkIn: '2027-03-12',
        today: '2027-03-01',
        paidIdr: 1_009_140,
        totalIdr: 3_363_800,
        windows,
      }),
      { daysLeft: 11, percent: 50, refundIdr: 504_570 },
    );
    assert.deepEqual(
      calculateCancellationRefund({
        checkIn: '2027-03-12',
        today: '2027-03-06',
        paidIdr: 1_009_140,
        totalIdr: 3_363_800,
        windows,
      }),
      { daysLeft: 6, percent: 0, refundIdr: 0 },
    );
    // T-80: percent_of_total never exceeds paid amount (1,009,140).
    assert.deepEqual(
      calculateCancellationRefund({
        checkIn: '2027-03-12',
        today: '2027-03-01',
        paidIdr: 1_009_140,
        totalIdr: 3_363_800,
        windows,
        refundBasis: 'percent_of_total',
      }),
      { daysLeft: 11, percent: 50, refundIdr: 1_009_140 },
    );
  });
});
