// The profile and the switches of a hotel, and a second hotel (7.2): requests B30, B31 and B78.
import { type Pool, properties, withAccount } from '@rezervate/db';
import {
  HOTEL_SWITCHES,
  type HotelSwitch,
  hotelSwitches,
  LOST_ITEM_DAYS,
  normalizePhone,
  takesBookings,
} from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { record } from '../staff/finish-sign-in.ts';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { currentHotel, namedHotel, recordChange } from './shared.ts';

const TYPES = ['villa', 'hotel', 'resort'] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** An empty text removes the value. */
const text = (most: number) =>
  z
    .string()
    .trim()
    .max(most)
    .transform((value) => value || null);

const switches = Object.fromEntries(HOTEL_SWITCHES.map((key) => [key, z.boolean().optional()])) as Record<
  HotelSwitch,
  z.ZodOptional<z.ZodBoolean>
>;

const changeBody = z.object({
  property_id: z.int().positive(),
  version: z.int().positive(),
  name: z.string().trim().min(2).max(160).optional(),
  property_type: z.enum(TYPES).optional(),
  address_line: text(255).optional(),
  city: text(80).optional(),
  region: text(80).optional(),
  country_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  postal_code: text(16).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  // A number without a country code is an Indonesian number.
  whatsapp: z
    .string()
    .trim()
    .max(30)
    .transform((value) => (value ? (normalizePhone(value) ?? '') : null))
    .refine((value) => value !== '')
    .optional(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(190)
    .pipe(z.union([z.email(), z.literal('').transform(() => null)]))
    .optional(),
  check_in_time: time.optional(),
  check_out_time: time.optional(),
  ...switches,
  lost_item_days: z.int().min(LOST_ITEM_DAYS.least).max(LOST_ITEM_DAYS.most).optional(),
});

const newBody = z.object({
  name: z.string().trim().min(2).max(160),
  hotel_code: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{2,8}$/),
  property_type: z.enum(TYPES).default('villa'),
});

const hotelAnswer = z.object({
  hotel: z.object({
    id: z.number(),
    code: z.string(),
    name: z.string(),
    property_type: z.string(),
    address_line: z.string().nullable(),
    city: z.string().nullable(),
    region: z.string().nullable(),
    country_code: z.string(),
    postal_code: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    whatsapp: z.string().nullable(),
    email: z.string().nullable(),
    check_in_time: z.string(),
    check_out_time: z.string(),
    ...(Object.fromEntries(HOTEL_SWITCHES.map((key) => [key, z.boolean()])) as Record<HotelSwitch, z.ZodBoolean>),
    lost_item_days: z.number(),
    live: z.boolean(),
    version: z.number(),
  }),
});

type Property = typeof properties.$inferSelect;

/** The values of a hotel with the names of the requests. */
function profile(hotel: Property) {
  const number = (value: string | null) => (value === null ? null : Number(value));
  return {
    name: hotel.name,
    property_type: hotel.propertyType,
    address_line: hotel.street,
    city: hotel.kabupaten,
    region: hotel.province,
    country_code: hotel.countryCode,
    postal_code: hotel.postalCode,
    latitude: number(hotel.latitude),
    longitude: number(hotel.longitude),
    whatsapp: hotel.whatsappE164,
    email: hotel.email,
    check_in_time: hotel.checkInTime.slice(0, 5),
    check_out_time: hotel.checkOutTime.slice(0, 5),
    ...hotelSwitches(hotel.settings),
  };
}

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function profileRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const read = [hotel, requireStaff(pool, 'seeSetup', now)];
  const change = [hotel, requireStaff(pool, 'manageStaff', now)];

  server.get('/admin/hotel', { preHandler: read }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, (tx) =>
      currentHotel(tx, request.staff as Staff),
    );
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return hotelAnswer.parse({
      hotel: {
        ...profile(found),
        id: found.id,
        code: found.code,
        live: takesBookings({ openedAt: found.onboardingCompletedAt, settings: found.settings }),
        version: found.rowVersion,
      },
    });
  });

  server.patch('/admin/hotel', { preHandler: change }, async (request, reply) => {
    const invalid = (fields: unknown[]) =>
      reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields } });
    const parsed = changeBody.safeParse(request.body);
    // The form shows the message below each of these fields (7.2.7).
    if (!parsed.success) return invalid([...new Set(parsed.error.issues.map((issue) => issue.path[0]))]);
    const { property_id: propertyId, version, ...values } = parsed.data;

    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await namedHotel(tx, request.staff as Staff, propertyId);
      if (!current) return { status: 404, body: { code: ERROR_CODES.notFound } };
      const before = profile(current);
      const after = { ...before, ...values };
      // 7.2.3
      if (after.check_out_time > after.check_in_time) {
        return { status: 400, body: { code: ERROR_CODES.validationFailed, details: { fields: ['check_out_time'] } } };
      }
      const chosen = Object.fromEntries(
        [...HOTEL_SWITCHES, 'lost_item_days' as const]
          .filter((key) => values[key] !== undefined)
          .map((key) => [key, values[key]]),
      );
      const done = await tx
        .update(properties)
        .set({
          name: after.name,
          propertyType: after.property_type,
          street: after.address_line,
          kabupaten: after.city,
          province: after.region,
          countryCode: after.country_code,
          postalCode: after.postal_code,
          latitude: after.latitude?.toString() ?? null,
          longitude: after.longitude?.toString() ?? null,
          whatsappE164: after.whatsapp,
          email: after.email,
          checkInTime: after.check_in_time,
          checkOutTime: after.check_out_time,
          // Joins the values in the database, so a close in the meantime stays.
          settings: sql`${properties.settings} || ${JSON.stringify(chosen)}::jsonb`,
          rowVersion: version + 1,
          updatedAt: now(),
        })
        // A second person who saved first wins, and this person loads the form again.
        .where(and(eq(properties.id, current.id), eq(properties.rowVersion, version)))
        .returning({ id: properties.id });
      if (!done.length) return { status: 409, body: { code: ERROR_CODES.versionConflict } };
      await recordChange(tx, request, { action: 'hotel.changed', subject: 'property', id: current.id }, before, after);
      return null;
    });
    if (result) return reply.code(result.status).send(result.body);
    return { saved: true, version: version + 1 };
  });

  server.post('/admin/hotels', { preHandler: change }, async (request, reply) => {
    const body = newBody.parse(request.body);
    const id = await withAccount(pool, request.accountId as number, async (tx) => {
      const taken = await tx.select({ slug: properties.slug }).from(properties);
      let slug = slugOf(body.name) || body.hotel_code.toLowerCase();
      if (taken.some((other) => other.slug === slug)) slug = `${slug}-${body.hotel_code.toLowerCase()}`;
      const [made] = await tx
        .insert(properties)
        .values({
          accountId: request.accountId as number,
          code: body.hotel_code,
          name: body.name,
          slug,
          propertyType: body.property_type,
        })
        .onConflictDoNothing()
        .returning({ id: properties.id });
      if (made) await record(tx, request, (request.staff as Staff).userId, 'hotel.added', made.id, 'property');
      return made?.id;
    });
    if (!id) return reply.code(409).send({ code: ERROR_CODES.codeInUse });
    return reply.code(201).send({ id });
  });
}
