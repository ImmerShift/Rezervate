// What a guest sees of a hotel before signing in to anything. Request A01, the part that exists now.
import {
  accounts,
  brandLogos,
  findAccountByHost,
  type Pool,
  properties,
  type Transaction,
  withAccount,
} from '@rezervate/db';
import { keepTimes, TEXT_KINDS, takesBookings } from '@rezervate/domain';
import { LANGUAGES, STANDARD_TEXT_VERSION, standardText } from '@rezervate/i18n';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import * as z from 'zod';
import { latestTexts } from './text-routes.ts';

const query = z.object({ hotel: z.string().max(120).optional() });

const answer = z.object({
  hotel: z.object({
    name: z.string(),
    brand_color: z.string().nullable(),
    font: z.string().nullable(),
    logo_url: z.string().nullable(),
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

/** The hotel that the guest asked for. Without a name, the first hotel of the business. */
async function hotelOf(tx: Transaction, slug: string | undefined) {
  const [hotel] = await tx
    .select()
    .from(properties)
    .where(and(eq(properties.isActive, true), slug ? eq(properties.slug, slug) : undefined))
    .orderBy(asc(properties.id))
    .limit(1);
  return hotel;
}

const addressOf = (hotel: typeof properties.$inferSelect) =>
  [hotel.street, hotel.kabupaten, hotel.province, hotel.postalCode].filter(Boolean).join(', ');

const textParams = z.object({ kind: z.enum(TEXT_KINDS) });
const textQuery = query.extend({ locale: z.enum(LANGUAGES).default('en') });
const textAnswer = z.object({
  body: z.string(),
  /** The version that a booking keeps (7.5.16). */
  version: z.string(),
});

export function publicRoutes(server: FastifyInstance, { pool, baseDomain }: { pool: Pool; baseDomain: string }) {
  // The logo is public: it is on each guest page.
  server.get('/public/logo', async (request, reply) => {
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    const [logo] =
      accountId === null
        ? []
        : await withAccount(pool, accountId, (tx) => tx.select({ image: brandLogos.image }).from(brandLogos));
    if (!logo) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return reply
      .header('content-type', 'image/png')
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'public, max-age=86400')
      .send(logo.image);
  });

  // Request A27. The text of the owner, or the standard text when the owner wrote none.
  server.get('/public/texts/:kind', async (request, reply) => {
    const { kind } = textParams.parse(request.params);
    const { hotel: slug, locale } = textQuery.parse(request.query);
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    const found =
      accountId === null
        ? null
        : await withAccount(pool, accountId, async (tx) => {
            const hotel = await hotelOf(tx, slug);
            const [business] = await tx.select({ settings: accounts.settings }).from(accounts);
            return hotel && business ? { hotel, business, own: (await latestTexts(tx, hotel.id))[kind] } : null;
          });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const { hotel, business, own } = found;
    if (own.body) return textAnswer.parse({ body: own.body, version: `own-${own.version}` });
    const keep = keepTimes(business.settings);
    const body = standardText(kind, locale, {
      hotel: hotel.name,
      address: addressOf(hotel),
      // A new hotel has no email or phone yet, and the sentence must not end empty.
      contact: [hotel.email, hotel.whatsappE164].filter(Boolean).join(', ') || addressOf(hotel),
      arrival: hotel.checkInTime.slice(0, 5),
      departure: hotel.checkOutTime.slice(0, 5),
      idDays: keep.id_photo_keep_days,
      months: keep.guest_data_keep_months,
    });
    return textAnswer.parse({ body, version: STANDARD_TEXT_VERSION });
  });

  // Build file 20 adds the limit for each address.
  server.get('/public/hotel', async (request, reply) => {
    const { hotel: slug } = query.parse(request.query);
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    const found =
      accountId === null
        ? null
        : await withAccount(pool, accountId, async (tx) => {
            const [business] = await tx
              .select({ timezone: accounts.timezone, settings: accounts.settings })
              .from(accounts);
            const [logo] = await tx.select({ updatedAt: brandLogos.updatedAt }).from(brandLogos);
            const hotel = await hotelOf(tx, slug);
            return hotel && business ? { hotel, business, logo } : null;
          });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const { hotel, business, logo } = found;
    return answer.parse({
      hotel: {
        name: hotel.name,
        brand_color: business.settings.brand_color ?? null,
        font: business.settings.font ?? null,
        // The number changes with the logo, so a phone does not keep the old one.
        logo_url: logo ? `/api/public/logo?v=${logo.updatedAt.getTime()}` : null,
        address: addressOf(hotel),
        whatsapp: hotel.whatsappE164,
        email: hotel.email,
        check_in_time: hotel.checkInTime.slice(0, 5),
        check_out_time: hotel.checkOutTime.slice(0, 5),
        time_zone: business.timezone,
        takes_bookings: takesBookings({ openedAt: hotel.onboardingCompletedAt, settings: hotel.settings }),
      },
    });
  });
}
