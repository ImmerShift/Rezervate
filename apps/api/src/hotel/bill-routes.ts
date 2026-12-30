// Staff booking bill routes: C12 read bill, C13 add charge, C14 reverse line, C15 move line (11.1, T-228, T-229, T-238).
import { createHash } from 'node:crypto';
import {
  addBillChargeInTx,
  getBookingBillInTx,
  guests,
  idempotencyKeys,
  moveBillLineInTx,
  type Pool,
  reservationItems,
  reservations,
  reverseBillLineInTx,
  withAccount,
} from '@rezervate/db';
import { BILL_CHARGE_CATEGORIES, BILL_PARTS, can, canSeeHotel, MAX_CHARGE_QUANTITY } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { fieldsOf, sendInvalid } from './shared.ts';

const bookingIdParams = z.object({ id: z.coerce.number().int().positive() });
const lineIdParams = z.object({ id: z.coerce.number().int().positive() });
const billQuery = z.object({ part: z.enum(BILL_PARTS).optional() });

const addChargeBody = z.object({
  category: z.enum(BILL_CHARGE_CATEGORIES),
  amount_idr: z.number().int().positive(),
  quantity: z.number().int().min(1).max(MAX_CHARGE_QUANTITY),
  note: z.string().trim().min(1).max(255),
  part: z.enum(BILL_PARTS).default('B'),
  no_tax: z.boolean().default(false),
  reason: z.string().trim().max(500).optional(),
});

const reverseBody = z.object({
  reason: z.string().trim().min(3).max(500),
});

const moveBody = z.object({
  part: z.enum(BILL_PARTS),
});

interface BillRouteDeps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function billRoutes(server: FastifyInstance, { pool, hotel, now }: BillRouteDeps) {
  const canReadBookings = requireStaff(pool, 'seeBookings', now);
  const canReverseLine = requireStaff(pool, 'reverseBillLine', now);

  // Lightweight bookings index for staff to select a booking and open its bill screen.
  server.get('/admin/bookings', { preHandler: [hotel, canReadBookings] }, async (request, reply) => {
    const staff = request.staff as Staff;
    const accountId = request.accountId as number;

    const items = await withAccount(pool, accountId, async (tx) => {
      const scope = staff.propertyScope;
      if (scope !== null && scope.length === 0) return [];
      const rows = await tx
        .select({
          id: reservations.id,
          propertyId: reservations.propertyId,
          reference: reservations.reference,
          status: reservations.status,
          paymentStatus: reservations.paymentStatus,
          totalIdr: reservations.totalIdr,
          guestName: guests.fullName,
        })
        .from(reservations)
        .innerJoin(guests, eq(guests.id, reservations.guestId))
        .where(scope !== null ? inArray(reservations.propertyId, scope) : undefined)
        .orderBy(desc(reservations.id))
        .limit(50);

      const results = [];
      for (const row of rows) {
        const [firstItem] = await tx
          .select({ checkIn: reservationItems.checkIn, checkOut: reservationItems.checkOut })
          .from(reservationItems)
          .where(eq(reservationItems.reservationId, row.id))
          .orderBy(asc(reservationItems.id))
          .limit(1);
        results.push({
          id: row.id,
          property_id: row.propertyId,
          reference: row.reference,
          status: row.status,
          payment_status: row.paymentStatus,
          total_idr: row.totalIdr,
          guest_name: row.guestName,
          check_in: firstItem?.checkIn ?? null,
          check_out: firstItem?.checkOut ?? null,
        });
      }
      return results;
    });

    return reply.send({ items });
  });

  // C12: GET /admin/bookings/:id/bill (11.1.1, 11.1.7, 11.1.8, T-229).
  server.get('/admin/bookings/:id/bill', { preHandler: [hotel, canReadBookings] }, async (request, reply) => {
    const params = bookingIdParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsedQuery = billQuery.safeParse(request.query);
    if (!parsedQuery.success) return sendInvalid(reply, fieldsOf(parsedQuery.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;

    const bill = await withAccount(pool, accountId, (tx) =>
      getBookingBillInTx(tx, accountId, params.data.id, parsedQuery.data.part, now()),
    );
    if (!bill) return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (!canSeeHotel(staff.propertyScope, bill.propertyId)) {
      return reply.code(403).send({ code: ERROR_CODES.forbidden });
    }

    return reply.send({
      booking: bill.booking,
      lines: bill.lines,
      totals: bill.totals,
      links: bill.links,
      can_reverse: can(staff.role, 'reverseBillLine'),
    });
  });

  // C13: POST /admin/bookings/:id/bill/charges (11.1.1, 11.1.2, 11.1.9, 4.3.11, T-95, T-238).
  server.post('/admin/bookings/:id/bill/charges', { preHandler: [hotel, canReadBookings] }, async (request, reply) => {
    const rawKey = request.headers['idempotency-key'];
    const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!idempotencyKey || idempotencyKey.length > 80) {
      return sendInvalid(reply, ['idempotency-key']);
    }

    const params = bookingIdParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = addChargeBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;

    // C13: no_tax is restricted to owner, manager and accountant and requires a reason.
    if (parsed.data.no_tax) {
      if (!can(staff.role, 'reverseBillLine')) {
        return reply.code(403).send({ code: ERROR_CODES.forbidden });
      }
      if (!parsed.data.reason || parsed.data.reason.trim().length < 3) {
        return sendInvalid(reply, ['reason']);
      }
    }

    const reqHash = createHash('sha256')
      .update(JSON.stringify({ bookingId: params.data.id, ...parsed.data }))
      .digest('hex');

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const [existingKey] = await tx
        .select()
        .from(idempotencyKeys)
        .where(and(eq(idempotencyKeys.endpoint, 'C13'), eq(idempotencyKeys.key, idempotencyKey)));
      if (existingKey) {
        if (existingKey.requestHash !== reqHash)
          return { status: 409 as const, body: { code: ERROR_CODES.idempotencyConflict } };
        if (existingKey.responseStatus !== null && existingKey.responseBody !== null) {
          return { status: existingKey.responseStatus, body: existingKey.responseBody };
        }
      }

      const [resvCheck] = await tx
        .select({ propertyId: reservations.propertyId })
        .from(reservations)
        .where(eq(reservations.id, params.data.id))
        .limit(1);
      if (!resvCheck) return { status: 404 as const, body: { code: ERROR_CODES.notFound } };
      if (!canSeeHotel(staff.propertyScope, resvCheck.propertyId)) {
        return { status: 403 as const, body: { code: ERROR_CODES.forbidden } };
      }

      const added = await addBillChargeInTx(tx, {
        accountId,
        reservationId: params.data.id,
        actorUserId: staff.userId,
        category: parsed.data.category,
        amountIdr: parsed.data.amount_idr,
        quantity: parsed.data.quantity,
        note: parsed.data.note,
        part: parsed.data.part,
        noTax: parsed.data.no_tax,
        reason: parsed.data.reason,
        now: now(),
      });

      if (added.kind === 'not_found') return { status: 404 as const, body: { code: ERROR_CODES.notFound } };
      if (added.kind === 'state_not_allowed') {
        return { status: 409 as const, body: { code: ERROR_CODES.stateNotAllowed } };
      }

      const body = { line_ids: added.lineIds, balance_idr: added.balanceIdr };
      await tx
        .insert(idempotencyKeys)
        .values({
          accountId,
          endpoint: 'C13',
          key: idempotencyKey,
          requestHash: reqHash,
          responseStatus: 201,
          responseBody: body,
        })
        .onConflictDoUpdate({
          target: [idempotencyKeys.accountId, idempotencyKeys.endpoint, idempotencyKeys.key],
          set: { responseStatus: 201, responseBody: body },
        });
      return { status: 201 as const, body };
    });

    return reply.code(outcome.status).send(outcome.body);
  });

  // C14: POST /admin/bill-lines/:id/reverse (11.1.5, 11.1.6, T-228). Owner, manager and accountant only.
  server.post('/admin/bill-lines/:id/reverse', { preHandler: [hotel, canReverseLine] }, async (request, reply) => {
    const params = lineIdParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = reverseBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const reversed = await reverseBillLineInTx(tx, {
        accountId,
        lineId: params.data.id,
        actorUserId: staff.userId,
        reason: parsed.data.reason,
        now: now(),
      });
      if (reversed.kind === 'not_found') return { status: 404 as const, body: { code: ERROR_CODES.notFound } };
      if (!canSeeHotel(staff.propertyScope, reversed.propertyId)) {
        throw Object.assign(new Error('Forbidden'), { statusCode: 403, code: 'RZV_FORBIDDEN' });
      }
      if (reversed.kind === 'state_not_allowed') {
        return { status: 409 as const, body: { code: ERROR_CODES.stateNotAllowed } };
      }
      return { status: 201 as const, body: { line_id: reversed.lineId } };
    }).catch((err: { code?: string }) => {
      if (err?.code === 'RZV_FORBIDDEN') return { status: 403 as const, body: { code: ERROR_CODES.forbidden } };
      throw err;
    });

    return reply.code(outcome.status).send(outcome.body);
  });

  // C15: POST /admin/bill-lines/:id/move (11.1.3, 11.2.1). Appends minus and plus lines.
  server.post('/admin/bill-lines/:id/move', { preHandler: [hotel, canReadBookings] }, async (request, reply) => {
    const params = lineIdParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = moveBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const moved = await moveBillLineInTx(tx, {
        accountId,
        lineId: params.data.id,
        targetPart: parsed.data.part,
        actorUserId: staff.userId,
        now: now(),
      });
      if (moved.kind === 'not_found') return { status: 404 as const, body: { code: ERROR_CODES.notFound } };
      if (!canSeeHotel(staff.propertyScope, moved.propertyId)) {
        throw Object.assign(new Error('Forbidden'), { statusCode: 403, code: 'RZV_FORBIDDEN' });
      }
      if (moved.kind === 'state_not_allowed') {
        return { status: 409 as const, body: { code: ERROR_CODES.stateNotAllowed } };
      }
      return { status: 201 as const, body: { line_ids: moved.lineIds } };
    }).catch((err: { code?: string }) => {
      if (err?.code === 'RZV_FORBIDDEN') return { status: 403 as const, body: { code: ERROR_CODES.forbidden } };
      throw err;
    });

    return reply.code(outcome.status).send(outcome.body);
  });
}
