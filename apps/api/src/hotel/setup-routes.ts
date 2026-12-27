// The setup list, and the switch that opens online booking (7.1): requests B32, B33 and B80.
import {
  accounts,
  type Pool,
  properties,
  type Transaction,
  unitPhotos,
  units,
  users,
  withAccount,
} from '@rezervate/db';
import { setupSteps, takesBookings } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { and, eq, or, sql } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { currentHotel, namedHotel, recordChange } from './shared.ts';
import { termsAccepted } from './terms-routes.ts';

const goLiveBody = z.object({
  property_id: z.int().positive(),
  // 34.3.2: each booking from a different place blocks its nights here.
  bookings_elsewhere_done: z.literal(true),
});
const closeBody = z.object({ property_id: z.int().positive() });

const setupAnswer = z.object({
  items: z.array(z.object({ key: z.string(), done: z.boolean() })),
  ready: z.boolean(),
  live: z.boolean(),
  /** True when an owner accepted the data terms that apply now (24.1.1). */
  terms_accepted: z.boolean(),
  /** The address of the booking page. */
  booking_url: z.string(),
  hotel: z.object({ id: z.number(), name: z.string() }),
});

interface Deps {
  pool: Pool;
  web: { url: string; baseDomain: string };
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

type Property = typeof properties.$inferSelect;

/** At least 1 active room with a photo of its own or of its room type. */
async function hasRoomWithPhoto(tx: Transaction, propertyId: number) {
  const [found] = await tx
    .select({ id: units.id })
    .from(units)
    .innerJoin(unitPhotos, or(eq(unitPhotos.unitId, units.id), eq(unitPhotos.unitTypeId, units.unitTypeId)))
    .where(and(eq(units.propertyId, propertyId), eq(units.isActive, true)))
    .limit(1);
  return Boolean(found);
}

async function stepsOf(tx: Transaction, hotel: Property) {
  const [business] = await tx.select().from(accounts);
  const owners = await tx
    .select({ app: users.totpEnabledAt, email: users.email2faEnabledAt })
    .from(users)
    .where(and(eq(users.role, 'owner'), eq(users.isActive, true)));
  const steps = setupSteps({
    hotel: {
      name: hotel.name,
      street: hotel.street,
      whatsapp: hotel.whatsappE164,
      email: hotel.email,
      checkInTime: hotel.checkInTime,
      checkOutTime: hotel.checkOutTime,
    },
    taxSaved: Boolean(business?.settings.tax_saved_at),
    // Later steps add rates, rules and payment keys. Until then these steps stay open.
    rooms: await hasRoomWithPhoto(tx, hotel.id),
    rates: false,
    cancelRule: false,
    houseRules: false,
    paymentKeys: false,
    owners: owners.map((owner) => Boolean(owner.app ?? owner.email)),
  });
  return { steps, business };
}

export function setupRoutes(server: FastifyInstance, { pool, web, hotel, now }: Deps) {
  const read = [hotel, requireStaff(pool, 'seeSetup', now)];
  const change = [hotel, requireStaff(pool, 'manageStaff', now)];

  server.get('/admin/setup', { preHandler: read }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      return current ? { current, accepted: await termsAccepted(tx), ...(await stepsOf(tx, current)) } : null;
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const { current, steps, business, accepted } = found;
    const address = new URL('/', web.url);
    address.hostname = business?.customDomain ?? `${business?.slug}.${web.baseDomain}`;
    return setupAnswer.parse({
      items: steps,
      ready: steps.every((step) => step.done),
      live: takesBookings({ openedAt: current.onboardingCompletedAt, settings: current.settings }),
      terms_accepted: accepted,
      booking_url: address.toString(),
      hotel: { id: current.id, name: current.name },
    });
  });

  server.post('/admin/setup/go-live', { preHandler: change }, async (request, reply) => {
    const { property_id: propertyId } = goLiveBody.parse(request.body);
    const failure = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await namedHotel(tx, request.staff as Staff, propertyId);
      if (!current) return { status: 404, body: { code: ERROR_CODES.notFound } };
      // A clear message of its own, before the list of open steps (7.5.14).
      if (!current.email || !current.whatsappE164) {
        return { status: 409, body: { code: ERROR_CODES.supportContactMissing } };
      }
      // 24.1.1. A new version later shows a notice and keeps an open hotel open (24.1.6).
      if (!(await termsAccepted(tx))) return { status: 409, body: { code: ERROR_CODES.termsNotAccepted } };
      const open = (await stepsOf(tx, current)).steps.filter((step) => !step.done).map((step) => step.key);
      if (open.length) {
        return { status: 409, body: { code: ERROR_CODES.setupIncomplete, details: { fields: open } } };
      }
      // The database removes the mark of an earlier close, so a switch that changed in the meantime stays.
      await tx
        .update(properties)
        .set({
          onboardingCompletedAt: current.onboardingCompletedAt ?? now(),
          settings: sql`${properties.settings} - 'online_closed'`,
          updatedAt: now(),
        })
        .where(eq(properties.id, current.id));
      const action = { action: 'hotel.opened', subject: 'property', id: current.id } as const;
      await recordChange(tx, request, action, { online_booking: false }, { online_booking: true });
      return null;
    });
    if (failure) return reply.code(failure.status).send(failure.body);
    return { live: true };
  });

  server.post('/admin/setup/close', { preHandler: change }, async (request, reply) => {
    const { property_id: id } = closeBody.parse(request.body);
    const closed = await withAccount(pool, request.accountId as number, async (tx) => {
      // 1 request at a time, so 2 presses of the button leave 1 record.
      const [found] = await tx.select().from(properties).where(eq(properties.id, id)).for('update');
      if (!found || !takesBookings({ openedAt: found.onboardingCompletedAt, settings: found.settings })) return false;
      await tx
        .update(properties)
        .set({ settings: sql`${properties.settings} || '{"online_closed": true}'::jsonb`, updatedAt: now() })
        .where(eq(properties.id, id));
      const action = { action: 'hotel.closed', subject: 'property', id } as const;
      await recordChange(tx, request, action, { online_booking: true }, { online_booking: false });
      return true;
    });
    if (!closed) return reply.code(409).send({ code: ERROR_CODES.stateNotAllowed });
    return { live: false };
  });
}
