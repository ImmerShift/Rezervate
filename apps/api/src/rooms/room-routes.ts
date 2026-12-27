// Room types, rooms and the rooms inside a whole unit (6.2): requests B38 to B43 and H11.
import {
  accounts,
  firstNightInUse,
  type Pool,
  setRoomsInside,
  type Transaction,
  unitLinks,
  units,
  unitTypes,
  withAccount,
} from '@rezervate/db';
import { todayIn } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { currentHotel, fieldsOf, namedHotel, optionalText, recordChange } from '../hotel/shared.ts';
import { requireStaff, type Staff } from '../staff/require-staff.ts';

const rupiah = (least: number, most: number) => z.int().min(least).max(most);
const roomTexts = z.object({
  id: z
    .object({
      name: z.string().trim().max(120),
      short_description: z.string().trim().max(240),
      description: z.string().trim().max(5000),
      before_you_book_notes: z.string().trim().max(1000),
    })
    .partial(),
});

// No defaults here: a change sends only the fields that the person changed.
const typeFields = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,16}$/),
  name: z.string().trim().min(2).max(120),
  inventory_mode: z.enum(['pooled', 'unique']),
  short_description: optionalText(240).optional(),
  description: optionalText(5000).optional(),
  before_you_book_notes: optionalText(1000).optional(),
  bedrooms: z.int().min(0).max(20),
  bathrooms: z.number().min(0).max(20).multipleOf(0.5),
  size_sqm: z.int().min(1).max(5000).nullable().optional(),
  bed_setup: optionalText(120).optional(),
  guests_included: z.int().min(1).max(30),
  max_guests: z.int().min(1).max(30),
  base_rate_idr: rupiah(10_000, 1_000_000_000),
  extra_guest_fee_idr: rupiah(0, 100_000_000).optional(),
  cleaning_fee_idr: rupiah(0, 100_000_000).optional(),
  default_min_nights: z.int().min(1).max(90).optional(),
  translations: roomTexts.optional(),
});
const roomFields = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{1,16}$/),
  name: z.string().trim().min(1).max(120),
  floor: optionalText(16).optional(),
  floor_rate_idr: rupiah(0, 1_000_000_000).nullable().optional(),
  ceiling_rate_idr: rupiah(0, 1_000_000_000).nullable().optional(),
  bookable_online: z.boolean().optional(),
});

const version = z.int().positive();
const newType = typeFields.extend({ property_id: z.int().positive() });
const typeChange = typeFields.partial().extend({ version, is_active: z.boolean().optional() });
const newRoom = roomFields.extend({ room_type_id: z.int().positive() });
const partIds = z.array(z.int().positive()).max(200);
const linksBody = z.object({ part_ids: partIds });
const roomChange = roomFields
  .partial()
  .extend({ version, is_active: z.boolean().optional(), part_ids: partIds.optional() });
const byId = z.object({ id: z.coerce.number().int().positive() });

const listAnswer = z.object({
  hotel: z.object({ id: z.number(), name: z.string() }),
  items: z.array(
    typeFields.required().extend({
      id: z.number(),
      version: z.number(),
      is_active: z.boolean(),
      // The stored values were valid when they were saved, so the answer keeps only their type.
      code: z.string(),
      name: z.string(),
      short_description: z.string().nullable(),
      description: z.string().nullable(),
      before_you_book_notes: z.string().nullable(),
      bed_setup: z.string().nullable(),
      translations: roomTexts.partial(),
      rooms: z.array(
        z.object({
          id: z.number(),
          version: z.number(),
          code: z.string(),
          name: z.string(),
          floor: z.string().nullable(),
          floor_rate_idr: z.number().nullable(),
          ceiling_rate_idr: z.number().nullable(),
          bookable_online: z.boolean(),
          is_active: z.boolean(),
          /** The rooms inside, when this room is a whole unit. */
          part_ids: z.array(z.number()),
        }),
      ),
    }),
  ),
});

type TypeRow = typeof unitTypes.$inferSelect;
type RoomRow = typeof units.$inferSelect;

/** The values of a room type with the names of the requests. */
const typeValues = (type: TypeRow) => ({
  code: type.code,
  name: type.name,
  inventory_mode: type.inventoryMode as 'pooled' | 'unique',
  short_description: type.shortDescription,
  description: type.description,
  before_you_book_notes: type.beforeYouBookNotes,
  bedrooms: type.bedrooms,
  bathrooms: Number(type.bathrooms),
  size_sqm: type.sizeSqm,
  bed_setup: type.bedSetup,
  guests_included: type.guestsIncluded,
  max_guests: type.maxGuests,
  base_rate_idr: type.baseRateIdr,
  extra_guest_fee_idr: type.extraGuestFeeIdr,
  cleaning_fee_idr: type.cleaningFeeIdr,
  default_min_nights: type.defaultMinNights,
  translations: type.translations,
  is_active: type.isActive,
});

const typeColumns = (values: ReturnType<typeof typeValues>) => ({
  code: values.code,
  name: values.name,
  inventoryMode: values.inventory_mode,
  shortDescription: values.short_description,
  description: values.description,
  beforeYouBookNotes: values.before_you_book_notes,
  bedrooms: values.bedrooms,
  bathrooms: String(values.bathrooms),
  sizeSqm: values.size_sqm,
  bedSetup: values.bed_setup,
  guestsIncluded: values.guests_included,
  maxGuests: values.max_guests,
  baseRateIdr: values.base_rate_idr,
  extraGuestFeeIdr: values.extra_guest_fee_idr,
  cleaningFeeIdr: values.cleaning_fee_idr,
  defaultMinNights: values.default_min_nights,
  translations: values.translations,
  isActive: values.is_active,
});

const roomValues = (room: RoomRow) => ({
  code: room.code,
  name: room.name,
  floor: room.floor,
  floor_rate_idr: room.floorRateIdr,
  ceiling_rate_idr: room.ceilingRateIdr,
  bookable_online: room.bookableOnline,
  is_active: room.isActive,
});

const roomColumns = (values: ReturnType<typeof roomValues>) => ({
  code: values.code,
  name: values.name,
  floor: values.floor,
  floorRateIdr: values.floor_rate_idr,
  ceilingRateIdr: values.ceiling_rate_idr,
  bookableOnline: values.bookable_online,
  isActive: values.is_active,
});

/** A refused change. `details` names the fields or the first date that is in use. */
interface Refusal {
  status: number;
  body: { code: string; details?: { fields?: string[]; date?: string } };
}
const refuse = (status: number, code: string, details?: Refusal['body']['details']): Refusal => ({
  status,
  body: { code, details },
});
export const notFound = () => refuse(404, ERROR_CODES.notFound);
const conflict = () => refuse(409, ERROR_CODES.versionConflict);

/** The only unique rule that a person can break with these forms is the code (6.2.5). */
const codeTaken = (error: unknown): Refusal => {
  if ((error as { cause?: { code?: string } }).cause?.code !== '23505') throw error;
  return refuse(409, ERROR_CODES.codeInUse, { fields: ['code'] });
};

export const todayOfBusiness = async (tx: Transaction, now: Date) => {
  const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
  return todayIn(business?.timezone ?? 'Asia/Makassar', now);
};

/** The record with this number, when it is in a hotel that the person can see. */
export async function visible<T extends { propertyId: number }>(tx: Transaction, staff: Staff, row: T | undefined) {
  return row && (await namedHotel(tx, staff, row.propertyId)) ? row : undefined;
}

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function roomRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const read = [hotel, requireStaff(pool, 'readRooms', now)];
  const change = [hotel, requireStaff(pool, 'changeRooms', now)];
  const invalid = (reply: FastifyReply, fields: string[]) =>
    reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields } });

  server.get('/admin/room-types', { preHandler: read }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      const here = current.id;
      const types = await tx
        .select()
        .from(unitTypes)
        .where(eq(unitTypes.propertyId, here))
        .orderBy(asc(unitTypes.code));
      const rooms = await tx.select().from(units).where(eq(units.propertyId, here)).orderBy(asc(units.code));
      const links = await tx.select().from(unitLinks).where(eq(unitLinks.propertyId, here));
      return { current, types, rooms, links };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const { current, types, rooms, links } = found;
    return listAnswer.parse({
      hotel: { id: current.id, name: current.name },
      items: types.map((type) => ({
        ...typeValues(type),
        id: type.id,
        version: type.rowVersion,
        rooms: rooms
          .filter((room) => room.unitTypeId === type.id)
          .map((room) => ({
            ...roomValues(room),
            id: room.id,
            version: room.rowVersion,
            part_ids: links.filter((link) => link.wholeUnitId === room.id).map((link) => link.partUnitId),
          })),
      })),
    });
  });

  server.post('/admin/room-types', { preHandler: change }, async (request, reply) => {
    const parsed = newType.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { property_id: propertyId, ...values } = parsed.data;
    if (values.guests_included > values.max_guests) return invalid(reply, ['guests_included']);
    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      if (!(await namedHotel(tx, request.staff as Staff, propertyId))) return notFound();
      const [made] = await tx
        .insert(unitTypes)
        .values({
          ...typeColumns({ is_active: true, translations: {}, ...values } as ReturnType<typeof typeValues>),
          accountId: request.accountId as number,
          propertyId,
        })
        .returning();
      const type = made as TypeRow;
      await recordChange(tx, request, { action: 'room_type.added', subject: 'room_type', id: type.id }, {}, values);
      return { id: type.id, version: type.rowVersion };
    }).catch(codeTaken);
    if ('status' in result) return reply.code(result.status).send(result.body);
    return reply.code(201).send(result);
  });

  server.patch('/admin/room-types/:id', { preHandler: change }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const parsed = typeChange.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { version: expected, ...values } = parsed.data;
    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      const staff = request.staff as Staff;
      // 1 change of a type and its rooms at a time.
      const [row] = await tx.select().from(unitTypes).where(eq(unitTypes.id, id)).for('no key update');
      const type = await visible(tx, staff, row);
      if (!type) return notFound();
      if (type.rowVersion !== expected) return conflict();
      const before = typeValues(type);
      const after = { ...before, ...values } as ReturnType<typeof typeValues>;
      if (after.guests_included > after.max_guests) {
        return refuse(400, ERROR_CODES.validationFailed, { fields: ['guests_included'] });
      }
      const rooms = await tx
        .select()
        .from(units)
        .where(and(eq(units.unitTypeId, id), eq(units.isActive, true)));
      // 6.2.3
      if (after.inventory_mode === 'unique' && rooms.length > 1) return refuse(409, ERROR_CODES.uniqueTypeHasRoom);
      // 6.2.11
      if (after.inventory_mode !== before.inventory_mode || (before.is_active && !after.is_active)) {
        const date = await firstNightInUse(tx, {
          propertyId: type.propertyId,
          unitIds: rooms.map((room) => room.id),
          today: await todayOfBusiness(tx, now()),
          bookingsOnly: true,
        });
        if (date) return refuse(409, ERROR_CODES.typeInUse, { date });
      }
      await tx
        .update(unitTypes)
        .set({ ...typeColumns(after), rowVersion: expected + 1, updatedAt: now() })
        .where(eq(unitTypes.id, id));
      await recordChange(tx, request, { action: 'room_type.changed', subject: 'room_type', id }, before, after);
      return { version: expected + 1 };
    }).catch(codeTaken);
    if ('status' in result) return reply.code(result.status).send(result.body);
    return result;
  });

  server.post('/admin/rooms', { preHandler: change }, async (request, reply) => {
    const parsed = newRoom.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { room_type_id: typeId, ...values } = parsed.data;
    if ((values.ceiling_rate_idr ?? Number.MAX_SAFE_INTEGER) < (values.floor_rate_idr ?? 0)) {
      return invalid(reply, ['ceiling_rate_idr']);
    }
    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      // The lock stops 2 requests that each add the 1 room of a one of a kind type.
      const [row] = await tx.select().from(unitTypes).where(eq(unitTypes.id, typeId)).for('no key update');
      const type = await visible(tx, request.staff as Staff, row);
      if (!type?.isActive) return notFound();
      if (type.inventoryMode === 'unique') {
        const [taken] = await tx
          .select({ id: units.id })
          .from(units)
          .where(and(eq(units.unitTypeId, typeId), eq(units.isActive, true)));
        if (taken) return refuse(409, ERROR_CODES.uniqueTypeHasRoom);
      }
      const [made] = await tx
        .insert(units)
        .values({
          ...roomColumns({ bookable_online: true, is_active: true, ...values } as ReturnType<typeof roomValues>),
          accountId: request.accountId as number,
          propertyId: type.propertyId,
          unitTypeId: typeId,
        })
        .returning();
      const room = made as RoomRow;
      await recordChange(tx, request, { action: 'room.added', subject: 'room', id: room.id }, {}, values);
      return { id: room.id, version: room.rowVersion };
    }).catch(codeTaken);
    if ('status' in result) return reply.code(result.status).send(result.body);
    return reply.code(201).send(result);
  });

  /** Sets the rooms inside this room. Returns a refusal, or the rooms inside before and after. */
  async function setParts(tx: Transaction, request: FastifyRequest, room: RoomRow, parts: number[]) {
    const inside = async () =>
      (await tx.select().from(unitLinks).where(eq(unitLinks.wholeUnitId, room.id)))
        .map((link) => link.partUnitId)
        .sort();
    const before = await inside();
    // A room can never be inside itself.
    if (parts.includes(room.id)) return refuse(400, ERROR_CODES.validationFailed, { fields: ['part_ids'] });
    const outcome = await setRoomsInside(tx, {
      accountId: request.accountId as number,
      propertyId: room.propertyId,
      wholeUnitId: room.id,
      partUnitIds: parts,
      today: await todayOfBusiness(tx, now()),
    });
    if (outcome.invalid) return refuse(400, ERROR_CODES.validationFailed, { fields: ['part_ids'] });
    if (outcome.clash) return refuse(409, ERROR_CODES.linkClash, { date: outcome.clash });
    const after = await inside();
    const what = { action: 'room.links_changed', subject: 'room', id: room.id } as const;
    await recordChange(tx, request, what, { part_ids: before }, { part_ids: after });
    return { part_ids: after };
  }

  server.patch('/admin/rooms/:id', { preHandler: change }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const parsed = roomChange.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { version: expected, part_ids: parts, ...values } = parsed.data;
    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      // The lock keeps the version until the end, so the links are not saved for an old form.
      const [row] = await tx.select().from(units).where(eq(units.id, id)).for('no key update');
      const room = await visible(tx, request.staff as Staff, row);
      if (!room) return notFound();
      if (room.rowVersion !== expected) return conflict();
      const [type] = await tx.select().from(unitTypes).where(eq(unitTypes.id, room.unitTypeId)).for('no key update');
      const before = roomValues(room);
      const after = { ...before, ...values } as ReturnType<typeof roomValues>;
      if ((after.ceiling_rate_idr ?? Number.MAX_SAFE_INTEGER) < (after.floor_rate_idr ?? 0)) {
        return refuse(400, ERROR_CODES.validationFailed, { fields: ['ceiling_rate_idr'] });
      }
      if (!before.is_active && after.is_active && type?.inventoryMode === 'unique') {
        const [taken] = await tx
          .select({ id: units.id })
          .from(units)
          .where(and(eq(units.unitTypeId, room.unitTypeId), eq(units.isActive, true)));
        if (taken) return refuse(409, ERROR_CODES.uniqueTypeHasRoom);
      }
      // 6.2.10
      if (before.is_active && !after.is_active) {
        const date = await firstNightInUse(tx, {
          propertyId: room.propertyId,
          unitIds: [id],
          today: await todayOfBusiness(tx, now()),
        });
        if (date) return refuse(409, ERROR_CODES.roomInUse, { date });
      }
      // The links come last of the checks: a refusal writes nothing.
      if (parts) {
        const linked = await setParts(tx, request, room, parts);
        if ('status' in linked) return linked;
      }
      const done = await tx
        .update(units)
        .set({ ...roomColumns(after), rowVersion: expected + 1, updatedAt: now() })
        .where(and(eq(units.id, id), eq(units.rowVersion, expected)))
        .returning({ id: units.id });
      if (!done.length) return conflict();
      await recordChange(tx, request, { action: 'room.changed', subject: 'room', id }, before, after);
      return { version: expected + 1 };
    }).catch(codeTaken);
    if ('status' in result) return reply.code(result.status).send(result.body);
    return result;
  });

  server.put('/admin/rooms/:id/links', { preHandler: change }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const { part_ids: parts } = linksBody.parse(request.body);
    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      const [row] = await tx.select().from(units).where(eq(units.id, id));
      const room = await visible(tx, request.staff as Staff, row);
      if (!room) return notFound();
      return setParts(tx, request, room, parts);
    });
    if ('status' in result) return reply.code(result.status).send(result.body);
    return result;
  });
}
