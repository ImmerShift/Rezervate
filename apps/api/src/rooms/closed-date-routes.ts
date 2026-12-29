// Closed dates of a room (6.5): requests B63 and B64, and the list for the screen.
import { blocks, lockHotel, openNights, type Pool, takeNights, units, unitTypes, withAccount } from '@rezervate/db';
import { nightCount } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { currentHotel, fieldsOf, optionalText, recordChange, sendInvalid } from '../hotel/shared.ts';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { todayOfBusiness, visible } from './room-routes.ts';

const MOST_NIGHTS = 366;
const body = z.object({
  room_id: z.int().positive(),
  from: z.iso.date(),
  // The day on which the room opens again (6.5.6).
  to: z.iso.date(),
  block_type: z.enum(['owner_stay', 'maintenance', 'out_of_service', 'closed', 'staff_use']),
  note: optionalText(200).optional(),
});
const answer = z.object({
  hotel: z.object({ id: z.number(), name: z.string() }),
  today: z.string(),
  rooms: z.array(z.object({ id: z.number(), name: z.string() })),
  items: z.array(
    z.object({
      id: z.number(),
      room_id: z.number(),
      block_type: z.string(),
      from: z.string(),
      to: z.string(),
      note: z.string().nullable(),
    }),
  ),
});
const byId = z.object({ id: z.coerce.number().int().positive() });

/** Ends the transaction, so closed dates that cannot take each night leave nothing behind. */
class Taken extends Error {
  readonly date: string;
  constructor(date: string) {
    super('A night is in use.');
    this.date = date;
  }
}

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function closedDateRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const read = [hotel, requireStaff(pool, 'readRooms', now)];
  const change = [hotel, requireStaff(pool, 'closeDates', now)];

  server.get('/admin/blocks', { preHandler: read }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      const today = await todayOfBusiness(tx, now());
      const rooms = await tx
        .select({ id: units.id, name: units.name })
        .from(units)
        .innerJoin(unitTypes, eq(unitTypes.id, units.unitTypeId))
        .where(and(eq(units.propertyId, current.id), eq(units.isActive, true), eq(unitTypes.isActive, true)))
        .orderBy(asc(units.code));
      const items = await tx
        .select()
        .from(blocks)
        .where(and(eq(blocks.propertyId, current.id), isNull(blocks.releasedAt), gt(blocks.endDate, today)))
        .orderBy(asc(blocks.startDate), asc(blocks.id));
      return { current, today, rooms, items };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return answer.parse({
      hotel: { id: found.current.id, name: found.current.name },
      today: found.today,
      rooms: found.rooms,
      items: found.items.map((block) => ({
        id: block.id,
        room_id: block.unitId,
        block_type: block.blockType,
        from: block.startDate,
        to: block.endDate,
        note: block.note,
      })),
    });
  });

  server.post('/admin/blocks', { preHandler: change }, async (request, reply) => {
    const parsed = body.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const { room_id: roomId, from, to, block_type: blockType, note } = parsed.data;
    // 6.5.5
    if (nightCount(from, to) < 1 || nightCount(from, to) > MOST_NIGHTS) return sendInvalid(reply, ['to']);

    const accountId = request.accountId as number;
    try {
      const result = await withAccount(pool, accountId, async (tx) => {
        const [row] = await tx.select({ propertyId: units.propertyId }).from(units).where(eq(units.id, roomId));
        const room = await visible(tx, request.staff as Staff, row);
        if (!room) return 'no room' as const;
        // Lock the hotel before checking active flags so a room deactivation cannot race this block.
        await lockHotel(tx, room.propertyId);
        const [active] = await tx
          .select({ id: units.id })
          .from(units)
          .innerJoin(unitTypes, eq(unitTypes.id, units.unitTypeId))
          .where(and(eq(units.id, roomId), eq(units.isActive, true), eq(unitTypes.isActive, true)));
        if (!active) return 'no room' as const;
        // 6.5.4
        if (from < (await todayOfBusiness(tx, now()))) return 'past' as const;
        const [made] = await tx
          .insert(blocks)
          .values({
            accountId,
            propertyId: room.propertyId,
            unitId: roomId,
            blockType,
            startDate: from,
            endDate: to,
            note,
            createdBy: request.staff?.userId,
          })
          .returning({ id: blocks.id });
        const blockId = (made as { id: number }).id;
        const date = await takeNights(tx, {
          accountId,
          propertyId: room.propertyId,
          unitId: roomId,
          from,
          to,
          use: { kind: 'block', blockId },
        });
        if (date) throw new Taken(date);
        const what = { action: 'dates.closed', subject: 'closed_dates', id: blockId } as const;
        await recordChange(tx, request, what, {}, { room_id: roomId, from, to, block_type: blockType });
        return { id: blockId };
      });
      if (result === 'no room') return reply.code(404).send({ code: ERROR_CODES.notFound });
      if (result === 'past') return sendInvalid(reply, ['from']);
      return reply.code(201).send(result);
    } catch (error) {
      if (!(error instanceof Taken)) throw error;
      return reply.code(409).send({ code: ERROR_CODES.roomTaken, details: { date: error.date } });
    }
  });

  server.delete('/admin/blocks/:id', { preHandler: change }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const opened = await withAccount(pool, request.accountId as number, async (tx) => {
      const [row] = await tx.select().from(blocks).where(eq(blocks.id, id)).for('no key update');
      const block = await visible(tx, request.staff as Staff, row);
      if (!block || block.releasedAt) return false;
      // A change of the rooms inside copies nights under the same lock.
      await lockHotel(tx, block.propertyId);
      await tx.update(blocks).set({ releasedAt: now() }).where(eq(blocks.id, id));
      await openNights(tx, id, await todayOfBusiness(tx, now()));
      await recordChange(
        tx,
        request,
        { action: 'dates.opened', subject: 'closed_dates', id },
        { closed: true },
        { closed: false },
      );
      return true;
    });
    if (!opened) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return { deleted: true };
  });
}
