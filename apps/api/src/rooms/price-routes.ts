// Prices for dates (6.4): the rate grid, seasons and weekday rules. Requests B56 to B62 and B74.
import {
  dateOverrides,
  lockHotel,
  type Pool,
  seasonRates,
  seasons,
  type Transaction,
  units,
  unitTypes,
  weekdayRules,
  withAccount,
} from '@rezervate/db';
import { addDays, addYears, nightCount, nightPrice, nightsBetween, weekdayOf } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { currentHotel, day, fieldsOf, namedHotel, recordChange, sendInvalid } from '../hotel/shared.ts';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { NO_CHANGE, pricedRooms, priceNights, priceStep } from './price-data.ts';
import { todayOfBusiness } from './room-routes.ts';

const MOST_ROOMS = 200;
const MOST_NIGHTS = 366;
const date = day;
const roomIds = z.array(z.int().positive()).min(1).max(MOST_ROOMS);
const price = z.int().min(10_000).max(1_000_000_000);
const minNights = z.int().min(1).max(90);

const CLEARABLE = [
  'price_idr',
  'min_nights',
  'min_stay_through',
  'max_nights',
  'closed_to_arrival',
  'closed_to_departure',
  'stop_sell',
  'note',
] as const;
const gridQuery = z.object({
  from: date.optional(),
  days: z.coerce.number().int().min(7).max(62).default(14),
  room_type_id: z.coerce.number().int().positive().optional(),
});
const gridChange = z.object({
  room_ids: roomIds,
  from: date,
  to: date,
  weekdays: z.array(z.int().min(1).max(7)).max(7).optional(),
  price_idr: price.optional(),
  min_nights: minNights.optional(),
  min_stay_through: minNights.optional(),
  max_nights: minNights.optional(),
  closed_to_arrival: z.boolean().optional(),
  closed_to_departure: z.boolean().optional(),
  stop_sell: z.boolean().optional(),
  note: z.string().trim().min(1).max(200).optional(),
  clear: z.array(z.enum(CLEARABLE)).optional(),
  loaded_at: z.iso.datetime({ offset: true }).optional(),
});

const gridAnswer = z.object({
  hotel: z.object({ id: z.number(), name: z.string() }),
  today: z.string(),
  from: z.string(),
  loaded_at: z.string(),
  types: z.array(z.object({ id: z.number(), name: z.string() })),
  rooms: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      type: z.string(),
      nights: z.array(
        z.object({
          date: z.string(),
          price_idr: z.number(),
          source: z.enum(['date', 'season', 'base']),
          season_name: z.string().nullable(),
          min_nights: z.number(),
          min_stay_through: z.number().nullable(),
          max_nights: z.number().nullable(),
          closed_to_arrival: z.boolean(),
          closed_to_departure: z.boolean(),
          stop_sell: z.boolean(),
          used_by: z.enum(['hold', 'booking', 'block']).nullable(),
          reason: z.string().nullable(),
          note: z.string().nullable(),
        }),
      ),
    }),
  ),
});

const seasonBody = z.object({
  id: z.int().positive().optional(),
  // The version that the person read. A change needs it (6.1.3).
  version: z.int().positive().optional(),
  name: z.string().trim().min(2).max(80),
  start_date: date,
  end_date: date,
  priority: z.int().min(0).max(1000).default(10),
  rates: z
    .array(
      z.object({
        room_id: z.int().positive(),
        // 0 is the room price (6.4.21). Any other price has the minimum of a room price (6.2.7).
        price_idr: z.union([z.literal(0), price]),
        min_nights: minNights.nullable().optional(),
      }),
    )
    .min(1)
    .max(MOST_ROOMS),
});
const seasonAnswer = z.object({
  hotel: z.object({ id: z.number(), name: z.string() }),
  rooms: z.array(z.object({ id: z.number(), name: z.string(), base_rate_idr: z.number() })),
  items: z.array(
    z.object({
      id: z.number(),
      version: z.number(),
      name: z.string(),
      start_date: z.string(),
      end_date: z.string(),
      priority: z.number(),
      rates: z.array(z.object({ room_id: z.number(), price_idr: z.number(), min_nights: z.number().nullable() })),
    }),
  ),
});
const copyBody = z.object({
  property_id: z.int().positive(),
  from_year: z.int().min(2020).max(2100),
  to_year: z.int().min(2020).max(2100),
  price_change_percent: z.int().min(-50).max(200).default(0),
});

const dayRule = z.object({
  weekday: z.int().min(1).max(7),
  adjustment_type: z.enum(['none', 'percent', 'fixed_idr']),
  adjustment_value: z.int().min(-1_000_000_000).max(1_000_000_000),
  arrival_allowed: z.boolean(),
});
const weekdayBody = z.object({
  room_ids: roomIds,
  loaded_at: z.iso.datetime({ offset: true }).optional(),
  days: z
    .array(dayRule)
    .length(7)
    .refine((days) => new Set(days.map((day) => day.weekday)).size === 7)
    .refine((days) =>
      days.every(({ adjustment_type: type, adjustment_value: value }) =>
        type === 'percent' ? value >= -90 && value <= 200 : type === 'fixed_idr' || value === 0,
      ),
    ),
});
const weekdayAnswer = z.object({
  loaded_at: z.string(),
  hotel: z.object({ id: z.number(), name: z.string() }),
  rooms: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      // 1 sample week with the night price of the room type (6.4.14).
      days: z.array(dayRule.extend({ adjustment_value: z.number(), sample_price_idr: z.number() })),
    }),
  ),
});
const byId = z.object({ id: z.coerce.number().int().positive() });

/** The hotel that holds each of these active rooms. Undefined when the person cannot see each of them. */
export async function hotelOfRooms(tx: Transaction, staff: Staff, ids: readonly number[], kept: number[] = []) {
  const wanted = [...new Set(ids)];
  // `kept` are rooms that the record already has. They can stay when they or their room type are switched off.
  const found = await tx
    .select({ propertyId: units.propertyId })
    .from(units)
    .innerJoin(unitTypes, eq(unitTypes.id, units.unitTypeId))
    .where(
      and(
        inArray(units.id, wanted),
        or(and(eq(units.isActive, true), eq(unitTypes.isActive, true)), inArray(units.id, kept)),
      ),
    );
  const [first] = found;
  if (!first || found.length !== wanted.length || found.some((room) => room.propertyId !== first.propertyId)) {
    return undefined;
  }
  return namedHotel(tx, staff, first.propertyId);
}

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

/** The time of the database now, to compare with `updated_at` at the next save. */
const clockNow = async (tx: Transaction) => {
  const found = await tx.execute<{ now: string }>(
    sql`SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS now`,
  );
  return found.rows[0]?.now;
};

/** The prices of a season, for the change record (7.2.8). */
const ratesOf = async (tx: Transaction, seasonId: number) =>
  (await tx.select().from(seasonRates).where(eq(seasonRates.seasonId, seasonId)).orderBy(asc(seasonRates.unitId))).map(
    (rate) => ({ room_id: rate.unitId, price_idr: rate.nightlyRateIdr, min_nights: rate.minNights }),
  );

export function priceRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const read = [hotel, requireStaff(pool, 'readRooms', now)];
  const change = [hotel, requireStaff(pool, 'changeRooms', now)];

  server.get('/admin/rate-grid', { preHandler: read }, async (request, reply) => {
    const parsed = gridQuery.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields: fieldsOf(parsed.error) } });
    }
    const { days, room_type_id: typeId } = parsed.data;
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      // Waits for a change that is being saved, so each later change has a later time than `loaded_at`.
      await tx.execute(sql`SELECT 1 FROM properties WHERE id = ${current.id} FOR SHARE`);
      const loadedAt = await clockNow(tx);
      const today = await todayOfBusiness(tx, now());
      const from = parsed.data.from ?? today;
      const all = await pricedRooms(tx, current.id);
      const rooms = await priceNights(
        tx,
        current.id,
        typeId ? all.filter((room) => room.typeId === typeId) : all,
        nightsBetween(from, addDays(from, days)),
      );
      const types = [...new Map(all.map((room) => [room.typeId, { id: room.typeId, name: room.type }])).values()];
      return { hotel: current, today, from, loaded_at: loadedAt, types, rooms };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return gridAnswer.parse(found);
  });

  server.put('/admin/rate-grid', { preHandler: change }, async (request, reply) => {
    const parsed = gridChange.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const { room_ids: ids, from, to, weekdays = [], clear = [], loaded_at: loadedAt, ...set } = parsed.data;
    const nights = nightCount(from, to) + 1;
    // 6.4.16
    if (nights < 1 || nights > MOST_NIGHTS) return sendInvalid(reply, ['to']);
    if (set.max_nights !== undefined && set.min_nights !== undefined && set.max_nights < set.min_nights) {
      return sendInvalid(reply, ['max_nights']);
    }
    if (set.max_nights !== undefined && set.min_stay_through !== undefined && set.max_nights < set.min_stay_through) {
      return sendInvalid(reply, ['max_nights']);
    }
    // 6.4.6: only the fields that the person set or removed are written.
    const values: Partial<typeof dateOverrides.$inferInsert> = {
      nightlyRateIdr: set.price_idr,
      minNights: set.min_nights,
      minStayThrough: set.min_stay_through,
      maxNights: set.max_nights,
      closedToArrival: set.closed_to_arrival,
      closedToDeparture: set.closed_to_departure,
      stopSell: set.stop_sell,
      note: set.note,
    };
    const removed = {
      price_idr: { nightlyRateIdr: null },
      min_nights: { minNights: null },
      min_stay_through: { minStayThrough: null },
      max_nights: { maxNights: null },
      closed_to_arrival: { closedToArrival: false },
      closed_to_departure: { closedToDeparture: false },
      stop_sell: { stopSell: false },
      note: { note: null },
    };
    for (const field of clear) {
      if (set[field] !== undefined) return sendInvalid(reply, ['clear']);
      Object.assign(values, removed[field]);
    }
    const written = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
    if (!Object.keys(written).length) return sendInvalid(reply, ['nothing']);
    const dates = nightsBetween(from, addDays(to, 1)).filter(
      (night) => !weekdays.length || weekdays.includes(weekdayOf(night)),
    );
    if (!dates.length) return sendInvalid(reply, ['weekdays']);

    const accountId = request.accountId as number;
    const rooms = [...new Set(ids)];
    const result = await withAccount(pool, accountId, async (tx) => {
      const found = await hotelOfRooms(tx, request.staff as Staff, rooms);
      if (!found) return 'no room' as const;
      // 6.4.8
      if (from < (await todayOfBusiness(tx, now()))) return 'past' as const;
      await lockHotel(tx, found.id);
      // 6.4.18
      if (loadedAt) {
        const [changed] = await tx
          .select({ night: dateOverrides.nightDate })
          .from(dateOverrides)
          .where(
            and(
              inArray(dateOverrides.unitId, rooms),
              inArray(dateOverrides.nightDate, dates),
              gt(dateOverrides.updatedAt, sql`${loadedAt}::timestamptz`),
            ),
          )
          .orderBy(asc(dateOverrides.nightDate))
          .limit(1);
        if (changed) return { conflict: changed.night };
      }
      // Log a compact summary instead of dumping up to 73,200 rows into append-only activity_logs.
      const [existing] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(dateOverrides)
        .where(and(inArray(dateOverrides.unitId, rooms), inArray(dateOverrides.nightDate, dates)));
      const updatedAt = sql`clock_timestamp()`;
      const rows = rooms.flatMap((unitId) =>
        dates.map((nightDate) => ({ ...written, accountId, unitId, nightDate, updatedAt })),
      );
      // A statement can take 65,535 values, so a long change goes in parts of 1 transaction (6.4.7).
      for (let start = 0; start < rows.length; start += 2000) {
        await tx
          .insert(dateOverrides)
          .values(rows.slice(start, start + 2000))
          .onConflictDoUpdate({
            target: [dateOverrides.accountId, dateOverrides.unitId, dateOverrides.nightDate],
            set: { ...written, updatedAt },
          });
      }
      await recordChange(
        tx,
        request,
        { action: 'prices.changed', subject: 'property', id: found.id },
        { overwritten_nights: existing?.count ?? 0 },
        { rooms, from, to, weekdays, ...set, removed: clear, nights: rows.length },
      );
      return { nights_changed: rows.length };
    });
    if (result === 'no room') return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (result === 'past') return sendInvalid(reply, ['from']);
    if ('conflict' in result) {
      return reply.code(409).send({ code: ERROR_CODES.versionConflict, details: { date: result.conflict } });
    }
    return result;
  });

  server.get('/admin/seasons', { preHandler: read }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      const items = await tx
        .select()
        .from(seasons)
        .where(eq(seasons.propertyId, current.id))
        .orderBy(asc(seasons.startDate), asc(seasons.id));
      const rates = await tx.select().from(seasonRates).where(eq(seasonRates.propertyId, current.id));
      return { current, items, rates, rooms: await pricedRooms(tx, current.id) };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return seasonAnswer.parse({
      hotel: found.current,
      rooms: found.rooms.map((room) => ({ id: room.id, name: room.name, base_rate_idr: room.base })),
      items: found.items.map((season) => ({
        id: season.id,
        version: season.rowVersion,
        name: season.name,
        start_date: season.startDate,
        end_date: season.endDate,
        priority: season.priority,
        rates: found.rates
          .filter((rate) => rate.seasonId === season.id)
          .map((rate) => ({ room_id: rate.unitId, price_idr: rate.nightlyRateIdr, min_nights: rate.minNights })),
      })),
    });
  });

  server.post('/admin/seasons', { preHandler: change }, async (request, reply) => {
    const parsed = seasonBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const { id, version, name, start_date: startDate, end_date: endDate, priority, rates } = parsed.data;
    if (id && !version) return sendInvalid(reply, ['version']);
    // 6.4.19
    if (endDate < startDate) return sendInvalid(reply, ['end_date']);
    if (new Set(rates.map((rate) => rate.room_id)).size !== rates.length) return sendInvalid(reply, ['rates']);
    const accountId = request.accountId as number;
    const submitted = rates.map((rate) => rate.room_id);
    const made = await withAccount(pool, accountId, async (tx) => {
      const staff = request.staff as Staff;
      const values = { name, startDate, endDate, priority };
      let seasonId = id;
      let propertyId: number;
      let before = {};
      if (seasonId) {
        const [old] = await tx.select().from(seasons).where(eq(seasons.id, seasonId)).for('no key update');
        if (!old || !(await namedHotel(tx, staff, old.propertyId))) return null;
        if (old.rowVersion !== version) return 'changed' as const;
        const previousRates = await ratesOf(tx, seasonId);
        // Rooms already in this season may stay when switched off while the form is open.
        const kept = previousRates.map((rate) => rate.room_id);
        if ((await hotelOfRooms(tx, staff, submitted, kept))?.id !== old.propertyId) return null;
        propertyId = old.propertyId;
        before = {
          name: old.name,
          startDate: old.startDate,
          endDate: old.endDate,
          priority: old.priority,
          rates: previousRates,
        };
        await tx
          .update(seasons)
          .set({ ...values, rowVersion: old.rowVersion + 1 })
          .where(eq(seasons.id, seasonId));
        // Untouched rooms that were switched off keep their saved price; active or submitted rooms are replaced.
        await tx.delete(seasonRates).where(
          and(
            eq(seasonRates.seasonId, seasonId),
            or(
              inArray(seasonRates.unitId, submitted),
              inArray(
                seasonRates.unitId,
                tx
                  .select({ id: units.id })
                  .from(units)
                  .innerJoin(unitTypes, eq(unitTypes.id, units.unitTypeId))
                  .where(and(eq(units.isActive, true), eq(unitTypes.isActive, true))),
              ),
            ),
          ),
        );
      } else {
        const found = await hotelOfRooms(tx, staff, submitted);
        if (!found) return null;
        propertyId = found.id;
        const [row] = await tx
          .insert(seasons)
          .values({ ...values, accountId, propertyId })
          .returning({ id: seasons.id });
        seasonId = (row as { id: number }).id;
      }
      await tx.insert(seasonRates).values(
        rates.map((rate) => ({
          accountId,
          propertyId,
          seasonId: seasonId as number,
          unitId: rate.room_id,
          nightlyRateIdr: rate.price_idr,
          minNights: rate.min_nights,
        })),
      );
      const what = { action: id ? 'season.changed' : 'season.added', subject: 'season', id: seasonId } as const;
      await recordChange(tx, request, what, before, { ...values, rates });
      return { id: seasonId };
    });
    if (!made) return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (made === 'changed') return reply.code(409).send({ code: ERROR_CODES.versionConflict });
    return reply.code(id ? 200 : 201).send(made);
  });

  server.delete('/admin/seasons/:id', { preHandler: change }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const removed = await withAccount(pool, request.accountId as number, async (tx) => {
      const [season] = await tx.select().from(seasons).where(eq(seasons.id, id)).for('update');
      if (!season || !(await namedHotel(tx, request.staff as Staff, season.propertyId))) return false;
      const before = {
        name: season.name,
        startDate: season.startDate,
        endDate: season.endDate,
        priority: season.priority,
        rates: await ratesOf(tx, id),
      };
      await tx.delete(seasons).where(eq(seasons.id, id));
      const what = { action: 'season.removed', subject: 'season', id } as const;
      const after = { name: null, startDate: null, endDate: null, priority: null, rates: null };
      await recordChange(tx, request, what, before, after);
      return true;
    });
    if (!removed) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return { deleted: true };
  });

  server.post('/admin/seasons/copy', { preHandler: change }, async (request, reply) => {
    const parsed = copyBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const {
      property_id: propertyId,
      from_year: fromYear,
      to_year: toYear,
      price_change_percent: percent,
    } = parsed.data;
    if (toYear <= fromYear) return sendInvalid(reply, ['to_year']);
    const accountId = request.accountId as number;
    const result = await withAccount(pool, accountId, async (tx) => {
      if (!(await namedHotel(tx, request.staff as Staff, propertyId))) return 'no hotel' as const;
      // 1 copy at a time, so 2 clicks cannot make the seasons 2 times.
      await lockHotel(tx, propertyId);
      const all = await tx.select().from(seasons).where(eq(seasons.propertyId, propertyId)).orderBy(asc(seasons.id));
      const startsIn = (year: number) => all.filter((season) => season.startDate.startsWith(`${year}-`));
      const sources = startsIn(fromYear);
      const years = toYear - fromYear;
      if (sources.some((season) => addYears(season.endDate, years) > '2100-12-31')) return 'range' as const;
      const taken = new Set(startsIn(toYear).map((season) => season.name));
      // 6.4.22
      if (sources.some((season) => taken.has(season.name))) return 'exists' as const;
      const rates = await tx.select().from(seasonRates).where(eq(seasonRates.propertyId, propertyId));
      const rounding = await priceStep(tx);
      const changed = (price: number) =>
        price === 0
          ? 0
          : nightPrice({
              ...rounding,
              date: '2000-01-01',
              base: price,
              datePrice: null,
              seasons: [],
              weekday: NO_CHANGE,
              rate: { type: 'percent', value: percent },
              // Keep copied prices above the Rp 10,000 minimum so they stay editable and never collapse to 0.
              floor: 10_000,
              ceiling: 1_000_000_000,
            }).price;
      // In the order in which they were made, so the later season still wins (6.4.11).
      for (const season of sources) {
        const [row] = await tx
          .insert(seasons)
          .values({
            accountId,
            propertyId,
            name: season.name,
            startDate: addYears(season.startDate, years),
            endDate: addYears(season.endDate, years),
            priority: season.priority,
          })
          .returning({ id: seasons.id });
        const seasonId = (row as { id: number }).id;
        const copies = rates
          .filter((rate) => rate.seasonId === season.id)
          .map((rate) => ({ ...rate, seasonId, nightlyRateIdr: changed(rate.nightlyRateIdr) }));
        if (copies.length) await tx.insert(seasonRates).values(copies);
      }
      await recordChange(
        tx,
        request,
        { action: 'seasons.copied', subject: 'property', id: propertyId },
        {},
        { from_year: fromYear, to_year: toYear, price_change_percent: percent },
      );
      return { seasons_created: sources.length };
    });
    if (result === 'no hotel') return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (result === 'range') return sendInvalid(reply, ['to_year']);
    if (result === 'exists') return reply.code(409).send({ code: ERROR_CODES.seasonExists });
    return result;
  });

  server.get('/admin/weekday-rules', { preHandler: read }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      // As the grid does: wait for a save, then read the time.
      await tx.execute(sql`SELECT 1 FROM properties WHERE id = ${current.id} FOR SHARE`);
      const loadedAt = await clockNow(tx);
      const rooms = await pricedRooms(tx, current.id);
      const rules = await tx
        .select()
        .from(weekdayRules)
        .where(
          inArray(
            weekdayRules.unitId,
            rooms.map((room) => room.id),
          ),
        );
      return { current, loadedAt, rooms, rules, rounding: await priceStep(tx) };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return weekdayAnswer.parse({
      hotel: found.current,
      loaded_at: found.loadedAt,
      rooms: found.rooms.map((room) => ({
        id: room.id,
        name: room.name,
        days: [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
          const rule = found.rules.find((row) => row.unitId === room.id && row.weekday === weekday);
          const day = {
            weekday,
            adjustment_type: rule?.adjustmentType ?? 'none',
            adjustment_value: rule?.adjustmentValue ?? 0,
            arrival_allowed: rule?.arrivalAllowed ?? true,
          };
          const sample = nightPrice({
            ...found.rounding,
            date: '2000-01-01',
            base: room.base,
            datePrice: null,
            seasons: [],
            weekday: { type: day.adjustment_type, value: day.adjustment_value },
            rate: NO_CHANGE,
            floor: room.floor,
            ceiling: room.ceiling,
          });
          return { ...day, sample_price_idr: sample.price };
        }),
      })),
    });
  });

  server.put('/admin/weekday-rules', { preHandler: change }, async (request, reply) => {
    const parsed = weekdayBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields: fieldsOf(parsed.error) } });
    }
    const { room_ids: ids, days, loaded_at: loadedAt } = parsed.data;
    const accountId = request.accountId as number;
    const saved = await withAccount(pool, accountId, async (tx) => {
      const found = await hotelOfRooms(tx, request.staff as Staff, ids);
      if (!found) return 'no room' as const;
      await lockHotel(tx, found.id);
      // 6.1.3
      const old = await tx
        .select()
        .from(weekdayRules)
        .where(inArray(weekdayRules.unitId, ids))
        .orderBy(asc(weekdayRules.unitId), asc(weekdayRules.weekday));
      if (loadedAt) {
        const [changed] = await tx
          .select({ weekday: weekdayRules.weekday })
          .from(weekdayRules)
          .where(and(inArray(weekdayRules.unitId, ids), gt(weekdayRules.updatedAt, sql`${loadedAt}::timestamptz`)))
          .limit(1);
        if (changed) return 'changed' as const;
      }
      // A night after these rules must not cost almost nothing. The floor of the room helps.
      const rounding = await priceStep(tx);
      const tooLow = (await pricedRooms(tx, found.id))
        .filter((room) => ids.includes(room.id))
        .some((room) =>
          days.some(
            (rule) =>
              nightPrice({
                ...rounding,
                date: '2000-01-01',
                base: room.base,
                datePrice: null,
                seasons: [],
                weekday: { type: rule.adjustment_type, value: rule.adjustment_value },
                rate: NO_CHANGE,
                floor: room.floor,
                ceiling: room.ceiling,
              }).price < 10_000,
          ),
        );
      if (tooLow) return 'too low' as const;
      await tx
        .insert(weekdayRules)
        .values(
          [...new Set(ids)].flatMap((unitId) =>
            days.map((day) => ({
              accountId,
              unitId,
              weekday: day.weekday,
              adjustmentType: day.adjustment_type,
              adjustmentValue: day.adjustment_value,
              arrivalAllowed: day.arrival_allowed,
              updatedAt: sql`clock_timestamp()`,
            })),
          ),
        )
        .onConflictDoUpdate({
          target: [weekdayRules.accountId, weekdayRules.unitId, weekdayRules.weekday],
          set: {
            adjustmentType: sql`excluded.adjustment_type`,
            adjustmentValue: sql`excluded.adjustment_value`,
            arrivalAllowed: sql`excluded.arrival_allowed`,
            updatedAt: sql`clock_timestamp()`,
          },
        });
      await recordChange(
        tx,
        request,
        { action: 'weekday_rules.changed', subject: 'property', id: found.id },
        {
          days: old.map((rule) => ({
            room_id: rule.unitId,
            weekday: rule.weekday,
            adjustment_type: rule.adjustmentType,
            adjustment_value: rule.adjustmentValue,
            arrival_allowed: rule.arrivalAllowed,
          })),
        },
        { rooms: ids, days },
      );
      return 'saved' as const;
    });
    if (saved === 'no room') return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (saved === 'changed') return reply.code(409).send({ code: ERROR_CODES.versionConflict });
    if (saved === 'too low') {
      return reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields: ['days'] } });
    }
    return { saved: true };
  });
}
