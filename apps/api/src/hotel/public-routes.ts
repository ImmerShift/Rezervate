// What a guest sees of a hotel before signing in to anything. Request A01, the part that exists now.
import { accounts, findAccountByHost, type Pool, properties, withAccount } from '@rezervate/db';
import { takesBookings } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import * as z from 'zod';

const query = z.object({ hotel: z.string().max(120).optional() });

const answer = z.object({
  hotel: z.object({
    name: z.string(),
    address: z.string(),
    whatsapp: z.string().nullable(),
    email: z.string().nullable(),
    check_in_time: z.string(),
    check_out_time: z.string(),
    time_zone: z.string(),
    /** False when the guest cannot book online now (7.1.8). */
    takes_bookings: z.boolean(),
  }),
});

export function publicRoutes(server: FastifyInstance, { pool, baseDomain }: { pool: Pool; baseDomain: string }) {
  // Build file 20 adds the limit for each address.
  server.get('/public/hotel', async (request, reply) => {
    const { hotel: slug } = query.parse(request.query);
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    const found =
      accountId === null
        ? null
        : await withAccount(pool, accountId, async (tx) => {
            const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
            const [hotel] = await tx
              .select()
              .from(properties)
              .where(and(eq(properties.isActive, true), slug ? eq(properties.slug, slug) : undefined))
              .orderBy(asc(properties.id))
              .limit(1);
            return hotel && business ? { hotel, timezone: business.timezone } : null;
          });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const { hotel, timezone } = found;
    return answer.parse({
      hotel: {
        name: hotel.name,
        address: [hotel.street, hotel.kabupaten, hotel.province, hotel.postalCode].filter(Boolean).join(', '),
        whatsapp: hotel.whatsappE164,
        email: hotel.email,
        check_in_time: hotel.checkInTime.slice(0, 5),
        check_out_time: hotel.checkOutTime.slice(0, 5),
        time_zone: timezone,
        takes_bookings: takesBookings({ openedAt: hotel.onboardingCompletedAt, settings: hotel.settings }),
      },
    });
  });
}
