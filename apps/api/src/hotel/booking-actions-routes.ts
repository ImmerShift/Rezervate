// Staff booking actions for Build 11: list/close guest requests (4.5.12, 4.6.2, 4.6.3),
// cancel booking (4.5.15, 4.5.16), process refund (4.5.18), and rotate booking link version (4.1.5).
import {
  cancelBookingByStaffInTx,
  closeBookingRequestInTx,
  type Keys,
  listBookingRequestsInTx,
  type Pool,
  processRefundInTx,
  rotateBookingLinkVersionInTx,
  withAccount,
} from '@rezervate/db';
import { canSeeHotel } from '@rezervate/domain';
import type { SendEmail, SendWhatsApp } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { flushQueuedMessagesForReservation } from './payment-flow.ts';
import { fieldsOf, sendInvalid } from './shared.ts';

const idParams = z.object({ id: z.coerce.number().int().positive() });
const requestParams = z.object({
  id: z.coerce.number().int().positive(),
  request_id: z.coerce.number().int().positive(),
});
const cancelBody = z.object({
  reason: z.string().trim().min(3).max(500),
});
const closeRequestBody = z.object({
  status: z.enum(['done', 'declined']),
  reply: z.string().trim().min(3).max(1000),
});
const processRefundBody = z.object({
  approved_amount_idr: z.number().int().min(0),
  reference_note: z.string().trim().min(1).max(190),
});

interface BookingActionsDeps {
  pool: Pool;
  keys: Keys;
  linkSigningKey?: string | undefined;
  send: SendEmail;
  sendWhatsApp?: SendWhatsApp | undefined;
  webUrl: string;
  baseDomain: string;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

const isFrontDeskOrAbove = (role: string) => role === 'owner' || role === 'manager' || role === 'reservations';

export function bookingActionsRoutes(
  server: FastifyInstance,
  { pool, keys, linkSigningKey, send, sendWhatsApp, webUrl, baseDomain, hotel, now }: BookingActionsDeps,
) {
  const canReadBookings = requireStaff(pool, 'seeBookings', now);
  const canApproveRefunds = requireStaff(pool, 'approveRefunds', now);

  // 4.5.12 (T-100): Lists guest cancel/change requests on a booking with requested_date first.
  server.get('/admin/bookings/:id/requests', { preHandler: [hotel, canReadBookings] }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;

    const list = await withAccount(pool, accountId, (tx) => listBookingRequestsInTx(tx, params.data.id));
    if (!list) return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (!canSeeHotel(staff.propertyScope, list.propertyId)) {
      return reply.code(403).send({ code: ERROR_CODES.forbidden });
    }
    return reply.send({ items: list.items });
  });

  // 4.6.2 & 4.6.3 (T-84): Closes (done or declined) an open guest request with a reply and sends M06.
  server.post(
    '/admin/bookings/:id/requests/:request_id/close',
    { preHandler: [hotel, canReadBookings] },
    async (request, reply) => {
      const staff = request.staff as Staff;
      if (!isFrontDeskOrAbove(staff.role)) return reply.code(403).send({ code: ERROR_CODES.forbidden });

      const params = requestParams.safeParse(request.params);
      if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
      const parsed = closeRequestBody.safeParse(request.body);
      if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

      const accountId = request.accountId as number;
      const time = now();

      const outcome = await withAccount(pool, accountId, async (tx) => {
        const res = await closeBookingRequestInTx(tx, {
          accountId,
          reservationId: params.data.id,
          requestId: params.data.request_id,
          actorUserId: staff.userId,
          status: parsed.data.status,
          reply: parsed.data.reply,
          encKeys: keys,
          linkSigningKey,
          webUrl,
          baseDomain,
          now: time,
        });
        if (res.kind === 'not_found') return { status: 404 as const, body: { code: ERROR_CODES.notFound } };
        if (!canSeeHotel(staff.propertyScope, res.propertyId)) {
          throw Object.assign(new Error('Forbidden'), { code: 'RZV_FORBIDDEN' });
        }
        if (res.kind === 'state_not_allowed') {
          return { status: 409 as const, body: { code: ERROR_CODES.stateNotAllowed } };
        }
        return { status: 200 as const, reservationId: res.reservationId, body: { status: res.status } };
      }).catch((err: { code?: string }) => {
        if (err?.code === 'RZV_FORBIDDEN') return { status: 403 as const, body: { code: ERROR_CODES.forbidden } };
        throw err;
      });

      if ('reservationId' in outcome && outcome.reservationId) {
        await flushQueuedMessagesForReservation(
          { pool, send, sendWhatsApp, now: () => time },
          accountId,
          outcome.reservationId,
          (err, msg) => request.log.error({ errorName: err.name }, msg),
        );
      }

      return reply.code(outcome.status).send(outcome.body);
    },
  );

  // 4.5.15 & 4.5.16 (T-83): Staff cancels a booking, frees nights, closes payment links, returns voucher, sends M04.
  server.post('/admin/bookings/:id/cancel', { preHandler: [hotel, canReadBookings] }, async (request, reply) => {
    const staff = request.staff as Staff;
    if (!isFrontDeskOrAbove(staff.role)) return reply.code(403).send({ code: ERROR_CODES.forbidden });

    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = cancelBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = request.accountId as number;
    const time = now();

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const res = await cancelBookingByStaffInTx(tx, {
        accountId,
        reservationId: params.data.id,
        actorUserId: staff.userId,
        reason: parsed.data.reason,
        now: time,
      });
      if (res.kind === 'not_found') return { status: 404 as const, body: { code: ERROR_CODES.notFound } };
      if (!canSeeHotel(staff.propertyScope, res.propertyId)) {
        throw Object.assign(new Error('Forbidden'), { code: 'RZV_FORBIDDEN' });
      }
      if (res.kind === 'state_not_allowed') {
        return { status: 409 as const, body: { code: ERROR_CODES.stateNotAllowed } };
      }
      return {
        status: 200 as const,
        reservationId: res.reservationId,
        body: {
          status: 'cancelled',
          refund_id: res.refundId,
          refund_idr: res.refundIdr,
        },
      };
    }).catch((err: { code?: string }) => {
      if (err?.code === 'RZV_FORBIDDEN') return { status: 403 as const, body: { code: ERROR_CODES.forbidden } };
      throw err;
    });

    if ('reservationId' in outcome && outcome.reservationId) {
      await flushQueuedMessagesForReservation(
        { pool, send, sendWhatsApp, now: () => time },
        accountId,
        outcome.reservationId,
        (err, msg) => request.log.error({ errorName: err.name }, msg),
      );
    }

    return reply.code(outcome.status).send(outcome.body);
  });

  // 4.5.18 (T-83): Staff approves and records a refund transfer as paid, appends refund folio line and sends M05.
  server.post('/admin/refunds/:id/process', { preHandler: [hotel, canApproveRefunds] }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = processRefundBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;
    const time = now();

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const res = await processRefundInTx(tx, {
        accountId,
        refundId: params.data.id,
        actorUserId: staff.userId,
        approvedAmountIdr: parsed.data.approved_amount_idr,
        referenceNote: parsed.data.reference_note,
        now: time,
      });
      if (res.kind === 'not_found') return { status: 404 as const, body: { code: ERROR_CODES.notFound } };
      if (!canSeeHotel(staff.propertyScope, res.propertyId)) {
        throw Object.assign(new Error('Forbidden'), { code: 'RZV_FORBIDDEN' });
      }
      if (res.kind === 'state_not_allowed') {
        return { status: 409 as const, body: { code: ERROR_CODES.stateNotAllowed } };
      }
      if (res.kind === 'over_paid') {
        return {
          status: 400 as const,
          body: { code: ERROR_CODES.validationFailed, details: { fields: ['approved_amount_idr'] } },
        };
      }
      return {
        status: 200 as const,
        reservationId: res.reservationId,
        body: { refund_id: res.refundId, status: 'processed' },
      };
    }).catch((err: { code?: string }) => {
      if (err?.code === 'RZV_FORBIDDEN') return { status: 403 as const, body: { code: ERROR_CODES.forbidden } };
      throw err;
    });

    if ('reservationId' in outcome && outcome.reservationId) {
      await flushQueuedMessagesForReservation(
        { pool, send, sendWhatsApp, now: () => time },
        accountId,
        outcome.reservationId,
        (err, msg) => request.log.error({ errorName: err.name }, msg),
      );
    }

    return reply.code(outcome.status).send(outcome.body);
  });

  // 4.1.5 (T-70): Increases link_version so every earlier booking link stops working immediately.
  server.post('/admin/bookings/:id/rotate-link', { preHandler: [hotel, canReadBookings] }, async (request, reply) => {
    const staff = request.staff as Staff;
    if (!isFrontDeskOrAbove(staff.role)) return reply.code(403).send({ code: ERROR_CODES.forbidden });

    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const accountId = request.accountId as number;
    const outcome = await withAccount(pool, accountId, async (tx) => {
      const res = await rotateBookingLinkVersionInTx(tx, {
        accountId,
        reservationId: params.data.id,
        actorUserId: staff.userId,
        encKeys: keys,
        linkSigningKey,
        now: now(),
      });
      if (res.kind === 'not_found') return { status: 404 as const, body: { code: ERROR_CODES.notFound } };
      if (!canSeeHotel(staff.propertyScope, res.propertyId)) {
        throw Object.assign(new Error('Forbidden'), { code: 'RZV_FORBIDDEN' });
      }
      return {
        status: 200 as const,
        body: { link_version: res.linkVersion, booking_token: res.token },
      };
    }).catch((err: { code?: string }) => {
      if (err?.code === 'RZV_FORBIDDEN') return { status: 403 as const, body: { code: ERROR_CODES.forbidden } };
      throw err;
    });

    return reply.code(outcome.status).send(outcome.body);
  });
}
