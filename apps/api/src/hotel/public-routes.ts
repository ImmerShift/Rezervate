// What a guest sees of a hotel before signing in to anything. Requests A01, A18, A27, logo and public photos.
import {
  accounts,
  brandLogos,
  exchangeRates,
  findAccountByHost,
  idempotencyKeys,
  type Keys,
  type Pool,
  properties,
  reservations,
  type Transaction,
  unitPhotos,
  units,
  unitTypes,
  withAccount,
} from '@rezervate/db';
import {
  BOOKING_MAX_DAYS_AHEAD,
  BOOKING_MAX_NIGHTS,
  BOOKING_MAX_ROOMS,
  type Currency,
  guestAges,
  guestDetailsFaults,
  keepTimes,
  shownRate,
  TEXT_KINDS,
  type TextKind,
  takesBookings,
  todayIn,
} from '@rezervate/domain';
import { formatRupiah, LANGUAGES, STANDARD_TEXT_VERSION, standardText, toLanguage } from '@rezervate/i18n';
import {
  createTurnstileVerifier,
  defaultPaymentGateways,
  type FileStore,
  type PaymentGatewayRegistry,
  type SendEmail,
  type SendWhatsApp,
  type VerifyTurnstile,
} from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq, exists, isNull, or, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { sendStaffEmail } from '../staff/staff-email.ts';
import { guestAuthRoutes } from './guest-auth-routes.ts';
import { publicIotWebhookRoutes } from './iot-routes.ts';
import { publicIssueRoutes } from './issue-routes.ts';
import { publicMessageRoutes } from './message-routes.ts';
import { issuePaymentLinkForBooking, sendConfirmedNotifications } from './payment-flow.ts';
import { paymentRoutes } from './payment-routes.ts';
import { isPaymentTestMode } from './payment-settings-routes.ts';
import { createPublicBooking, quotePublicCart } from './public-booking.ts';
import { loadPublicCalendar } from './public-calendar.ts';
import { loadPublicOffer, runPublicSearch } from './public-search.ts';
import { day, fieldsOf, sendInvalid } from './shared.ts';
import { latestTexts } from './text-routes.ts';

const query = z.object({ hotel: z.string().max(120).optional() });
// 34.4.18: an unknown language falls back to English instead of failing with 400.
const localeQuery = query.extend({
  locale: z
    .string()
    .max(16)
    .optional()
    .transform((value) => toLanguage(value)),
});
const photoParams = z.object({
  id: z.coerce.number().int().positive(),
  size: z.enum(['400', '800', '1600']),
});
const calendarQuery = query.extend({
  from: day,
  months: z.coerce.number().int().min(1).max(3).default(2),
  offer_id: z
    .string()
    .regex(/^(type|room):[1-9]\d*$/)
    .optional(),
});

/** Parses child_ages as either comma-separated ("8,3") or repeated query params (["8", "3"]). */
const childAgesParam = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value, ctx) => {
    if (value === undefined) return [];
    const tokens = (Array.isArray(value) ? value : value.split(',')).map((item) => item.trim()).filter(Boolean);
    if (tokens.length > 30) {
      ctx.addIssue({ code: 'custom', message: 'too many children' });
      return z.NEVER;
    }
    const ages: number[] = [];
    for (const token of tokens) {
      if (!/^\d{1,2}$/.test(token)) {
        ctx.addIssue({ code: 'custom', message: 'invalid age' });
        return z.NEVER;
      }
      const age = Number(token);
      if (age < 0 || age > 17) {
        ctx.addIssue({ code: 'custom', message: 'age out of range' });
        return z.NEVER;
      }
      ages.push(age);
    }
    return ages;
  });

const searchQuery = localeQuery.extend({
  check_in: day,
  check_out: day,
  adults: z.coerce.number().int().min(1).max(30),
  child_ages: childAgesParam,
  rooms: z.coerce.number().int().min(1).max(BOOKING_MAX_ROOMS).default(1),
  voucher_code: z.string().trim().max(40).optional(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/)
    .optional(),
});

const offerQuery = localeQuery.extend({
  check_in: day.optional(),
  check_out: day.optional(),
  adults: z.coerce.number().int().min(1).max(30).default(2),
  child_ages: childAgesParam,
  rooms: z.coerce.number().int().min(1).max(BOOKING_MAX_ROOMS).default(1),
  voucher_code: z.string().trim().max(40).optional(),
});

const offerParams = z.object({
  offer_id: z.string().regex(/^(type|room):[1-9]\d*$/),
});

const cartRoomSchema = z.object({
  offer_id: z.string().regex(/^(type|room):[1-9]\d*$/),
  rate_plan_id: z.number().int().positive(),
});

const cartExtraSchema = z.object({
  addon_id: z.number().int().positive(),
  quantity: z.number().int().min(1).max(99),
});

const quoteBody = z.object({
  hotel: z.string().max(120).optional(),
  check_in: day,
  check_out: day,
  adults: z.number().int().min(1).max(30),
  child_ages: z.array(z.number().int().min(0).max(17)).max(30).default([]),
  rooms: z.array(cartRoomSchema).min(1).max(BOOKING_MAX_ROOMS),
  extras: z.array(cartExtraSchema).max(50).default([]),
  voucher_code: z.string().trim().max(40).optional(),
  pay_full: z.boolean().default(false),
  locale: z
    .string()
    .max(16)
    .optional()
    .transform((value) => toLanguage(value)),
});

const bookingBody = z.object({
  hotel: z.string().max(120).optional(),
  check_in: day,
  check_out: day,
  adults: z.number().int().min(1).max(30),
  child_ages: z.array(z.number().int().min(0).max(17)).max(30).default([]),
  rooms: z.array(cartRoomSchema).min(1).max(BOOKING_MAX_ROOMS),
  extras: z.array(cartExtraSchema).max(50).default([]),
  voucher_code: z.string().trim().max(40).optional(),
  pay_full: z.boolean().default(false),
  locale: z
    .string()
    .max(16)
    .optional()
    .transform((value) => toLanguage(value)),
  display_currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/)
    .default('IDR'),
  full_name: z.string().default(''),
  email: z.string().default(''),
  phone: z.string().default(''),
  country_code: z.string().optional(),
  arrival_time: z.string().optional(),
  special_requests: z.string().optional(),
  marketing_opt_in: z.boolean().default(false),
  whatsapp_opt_in: z.boolean().default(false),
  accept_terms: z.boolean().default(false),
  expected_total_idr: z.number().int().min(0),
  source_tags: z.record(z.string().max(40), z.string().max(120)).default({}),
  visit_id: z.string().uuid().optional(),
  turnstile_token: z.string().default(''),
});

const ipAddress = z.union([z.ipv4(), z.ipv6()]).nullable().catch(null);

const BOOKING_RATE_LIMIT = 10;
const BOOKING_RATE_WINDOW_SEC = 60;

async function takeBookingTurn(redis: Redis, ip: string): Promise<boolean> {
  const key = `rl:a05:${ip}`;
  const replies = await redis.multi().incr(key).expire(key, BOOKING_RATE_WINDOW_SEC, 'NX').exec();
  const [error, count] = replies?.[0] ?? [new Error('No answer from Redis')];
  if (error) throw error;
  return (count as number) <= BOOKING_RATE_LIMIT;
}

const answer = z.object({
  hotel: z.object({
    name: z.string(),
    brand_color: z.string().nullable(),
    font: z.string().nullable(),
    logo_url: z.string().nullable(),
    photo: z
      .object({
        id: z.number(),
        url_400: z.string(),
        url_800: z.string(),
        alt_text: z.string(),
      })
      .nullable(),
    address: z.string(),
    whatsapp: z.string().nullable(),
    email: z.string().nullable(),
    check_in_time: z.string(),
    check_out_time: z.string(),
    time_zone: z.string(),
    /** Current calendar date in hotel time (3.1.8, 3.8.3). */
    today: z.string(),
    /** False when the guest cannot book online now (7.1.8). */
    takes_bookings: z.boolean(),
  }),
  languages: z.array(z.enum(LANGUAGES)),
  currencies: z.array(
    z.object({
      code: z.string(),
      idr_per_unit: z.number(),
      fetched_at: z.string().nullable(),
    }),
  ),
  limits: z.object({
    max_nights: z.number(),
    max_rooms: z.number(),
    max_days_ahead: z.number(),
    free_child_max_age: z.number(),
    adult_from_age: z.number(),
    infant_below_age: z.number(),
  }),
  privacy_notice: z.string(),
  turnstile_site_key: z.string().nullable(),
  google_client_id: z.string().nullable(),
  /** True while the hotel payment gateway uses sandbox/test keys (7.4.5, T-160). */
  payment_test_mode: z.boolean(),
});

const calendarAnswer = z.object({
  days: z.array(
    z.object({
      date: z.string(),
      can_arrive: z.boolean(),
      can_depart: z.boolean(),
      min_nights: z.number().nullable(),
      sold_out: z.boolean(),
      lowest_price_idr: z.number().nullable(),
    }),
  ),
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

/** Photo belongs to an active hotel and an online-bookable room or room type with an online room (3.1.12). */
const publicPhotoFilter = (tx: Transaction) =>
  and(
    eq(properties.isActive, true),
    eq(unitTypes.isActive, true),
    or(
      and(
        isNull(unitPhotos.unitId),
        exists(
          tx
            .select({ id: units.id })
            .from(units)
            .where(and(eq(units.unitTypeId, unitTypes.id), eq(units.isActive, true), eq(units.bookableOnline, true))),
        ),
      ),
      and(eq(units.isActive, true), eq(units.bookableOnline, true)),
    ),
  );

function resolveText(
  kind: TextKind,
  locale: 'en' | 'id',
  hotel: typeof properties.$inferSelect,
  settings: Record<string, unknown>,
  own: { body: string; version: number },
) {
  if (own.body) return { body: own.body, version: `own-${own.version}` };
  const keep = keepTimes(settings);
  return {
    body: standardText(kind, locale, {
      hotel: hotel.name,
      address: addressOf(hotel),
      // A new hotel has no email or phone yet, and the sentence must not end empty.
      contact: [hotel.email, hotel.whatsappE164].filter(Boolean).join(', ') || addressOf(hotel),
      arrival: hotel.checkInTime.slice(0, 5),
      departure: hotel.checkOutTime.slice(0, 5),
      idDays: keep.id_photo_keep_days,
      months: keep.guest_data_keep_months,
    }),
    version: STANDARD_TEXT_VERSION,
  };
}

const textParams = z.object({ kind: z.enum(TEXT_KINDS) });
const textAnswer = z.object({
  body: z.string(),
  /** The version that a booking keeps (7.5.16). */
  version: z.string(),
});

interface PublicDeps {
  pool: Pool;
  redis: Redis;
  keys: Keys;
  linkSigningKey?: string | undefined;
  baseDomain: string;
  webUrl: string;
  files: FileStore;
  send: SendEmail;
  sendWhatsApp?: SendWhatsApp | undefined;
  now: () => Date;
  verifyTurnstile?: VerifyTurnstile;
  turnstileSiteKey?: string | null;
  googleClientId?: string | null;
  paymentGateways?: PaymentGatewayRegistry;
  renderReceiptPdf?: (input: import('@rezervate/domain').ReceiptPdfInput) => Uint8Array;
}

export function publicRoutes(
  server: FastifyInstance,
  {
    pool,
    redis,
    keys,
    linkSigningKey,
    baseDomain,
    webUrl,
    files,
    send,
    sendWhatsApp,
    now,
    verifyTurnstile = createTurnstileVerifier(undefined, baseDomain === 'localhost' || baseDomain === 'rezervate.test'),
    turnstileSiteKey = null,
    googleClientId = null,
    paymentGateways = defaultPaymentGateways(),
    renderReceiptPdf,
  }: PublicDeps,
) {
  paymentRoutes(server, {
    pool,
    redis,
    keys,
    linkSigningKey,
    send,
    sendWhatsApp,
    baseDomain,
    webUrl,
    now,
    paymentGateways,
    renderReceiptPdf,
  });
  guestAuthRoutes(server, {
    pool,
    redis,
    keys,
    linkSigningKey,
    send,
    baseDomain,
    webUrl,
    now,
    verifyTurnstile,
  });
  publicIssueRoutes(server, { pool, send, baseDomain, now });
  publicIotWebhookRoutes(server, { pool, send, now });
  publicMessageRoutes(server, { pool, keys, now });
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

  // Public resized room and hotel photos (3.1.12). The original stays private (decision 0011).
  server.get('/public/photos/:id/:size', async (request, reply) => {
    const parsed = photoParams.safeParse(request.params);
    if (!parsed.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const [photo] = await withAccount(pool, accountId, (tx) =>
      tx
        .select({ key400: unitPhotos.key400, key800: unitPhotos.key800, key1600: unitPhotos.key1600 })
        .from(unitPhotos)
        .innerJoin(properties, eq(properties.id, unitPhotos.propertyId))
        .leftJoin(units, eq(units.id, unitPhotos.unitId))
        .leftJoin(unitTypes, eq(unitTypes.id, sql`coalesce(${unitPhotos.unitTypeId}, ${units.unitTypeId})`))
        .where(and(eq(unitPhotos.id, parsed.data.id), publicPhotoFilter(tx)))
        .limit(1),
    );
    const key = photo && { '400': photo.key400, '800': photo.key800, '1600': photo.key1600 }[parsed.data.size];
    const content = key ? await files.get(accountId, key) : null;
    if (!content) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return reply
      .header('content-type', 'image/webp')
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'public, max-age=86400')
      .send(content);
  });

  // Request A27. The text of the owner, or the standard text when the owner wrote none.
  server.get('/public/texts/:kind', async (request, reply) => {
    const { kind } = textParams.parse(request.params);
    const { hotel: slug, locale } = localeQuery.parse(request.query);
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
    return textAnswer.parse(resolveText(kind, locale, found.hotel, found.business.settings, found.own));
  });

  // Request A01. Build file 20 adds the limit for each address.
  server.get('/public/hotel', async (request, reply) => {
    const parsed = localeQuery.safeParse(request.query);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const { hotel: slug, locale } = parsed.data;
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    const time = now();
    const found =
      accountId === null
        ? null
        : await withAccount(pool, accountId, async (tx) => {
            const [business] = await tx
              .select({ timezone: accounts.timezone, settings: accounts.settings })
              .from(accounts);
            const [logo] = await tx.select({ updatedAt: brandLogos.updatedAt }).from(brandLogos);
            const hotel = await hotelOf(tx, slug);
            if (!hotel || !business) return null;
            const [hero] = await tx
              .select({ id: unitPhotos.id, altText: unitPhotos.altText })
              .from(unitPhotos)
              .innerJoin(properties, eq(properties.id, unitPhotos.propertyId))
              .leftJoin(units, eq(units.id, unitPhotos.unitId))
              .leftJoin(unitTypes, eq(unitTypes.id, sql`coalesce(${unitPhotos.unitTypeId}, ${units.unitTypeId})`))
              .where(and(eq(unitPhotos.propertyId, hotel.id), publicPhotoFilter(tx)))
              .orderBy(asc(unitPhotos.position), asc(unitPhotos.id))
              .limit(1);
            const rates = await tx.select().from(exchangeRates);
            const privacy = (await latestTexts(tx, hotel.id)).privacy;
            const paymentTestMode = await isPaymentTestMode(tx);
            return { hotel, business, logo, hero, rates, privacy, paymentTestMode };
          });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const { hotel, business, logo, hero, rates, privacy, paymentTestMode } = found;
    const enabled = (business.settings.currencies ?? []) as Currency[];
    const fixed = (business.settings.fixed_rates ?? {}) as Partial<Record<Currency, number>>;
    const fetched = new Map(rates.map((row) => [row.currency, row]));
    const currencies = enabled.flatMap((code) => {
      const row = fetched.get(code);
      const market = row && { idrPerUnit: Number(row.idrPerUnit), fetchedAt: row.fetchedAt };
      const rate = shownRate(fixed[code], market, time);
      if (rate === null) return [];
      return [
        {
          code,
          idr_per_unit: rate,
          fetched_at: fixed[code] !== undefined ? null : (row?.fetchedAt.toISOString() ?? null),
        },
      ];
    });
    return answer.parse({
      hotel: {
        name: hotel.name,
        brand_color: (business.settings.brand_color as string | null | undefined) ?? null,
        font: (business.settings.font as string | null | undefined) ?? null,
        // The number changes with the logo, so a phone does not keep the old one.
        logo_url: logo ? `/api/public/logo?v=${logo.updatedAt.getTime()}` : null,
        photo: hero
          ? {
              id: hero.id,
              url_400: `/api/public/photos/${hero.id}/400`,
              url_800: `/api/public/photos/${hero.id}/800`,
              alt_text: hero.altText,
            }
          : null,
        address: addressOf(hotel),
        whatsapp: hotel.whatsappE164,
        email: hotel.email,
        check_in_time: hotel.checkInTime.slice(0, 5),
        check_out_time: hotel.checkOutTime.slice(0, 5),
        time_zone: business.timezone,
        today: todayIn(business.timezone, time),
        takes_bookings: takesBookings({ openedAt: hotel.onboardingCompletedAt, settings: hotel.settings }),
      },
      languages: [...LANGUAGES],
      currencies,
      limits: {
        max_nights: BOOKING_MAX_NIGHTS,
        max_rooms: BOOKING_MAX_ROOMS,
        max_days_ahead: BOOKING_MAX_DAYS_AHEAD,
        ...guestAges(business.settings),
      },
      privacy_notice: resolveText('privacy', locale, hotel, business.settings, privacy).body,
      turnstile_site_key: turnstileSiteKey,
      google_client_id: googleClientId,
      payment_test_mode: paymentTestMode,
    });
  });

  // Request A18: dates to close and lowest nightly price for the date selector (3.1.5, 3.1.6, 3.1.13 to 3.1.15).
  server.get('/public/calendar', async (request, reply) => {
    const parsed = calendarQuery.safeParse(request.query);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const days = await withAccount(pool, accountId, async (tx) => {
      const hotel = await hotelOf(tx, parsed.data.hotel);
      if (!hotel) return null;
      return loadPublicCalendar(tx, {
        propertyId: hotel.id,
        takesBookings: takesBookings({ openedAt: hotel.onboardingCompletedAt, settings: hotel.settings }),
        from: parsed.data.from,
        months: parsed.data.months,
        offerId: parsed.data.offer_id,
        now: now(),
      });
    });
    if (!days) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return reply.header('cache-control', 'no-store').send(calendarAnswer.parse({ days }));
  });

  // Request A02: available rooms, total prices, voucher check, alternatives and anonymous search log (3.2.1 to 3.2.12).
  server.get('/public/search', async (request, reply) => {
    const parsed = searchQuery.safeParse(request.query);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const outcome = await withAccount(pool, accountId, async (tx) => {
      const hotel = await hotelOf(tx, parsed.data.hotel);
      if (!hotel) return null;
      return runPublicSearch(tx, {
        accountId,
        propertyId: hotel.id,
        takesBookings: takesBookings({ openedAt: hotel.onboardingCompletedAt, settings: hotel.settings }),
        checkIn: parsed.data.check_in,
        checkOut: parsed.data.check_out,
        adults: parsed.data.adults,
        childAges: parsed.data.child_ages,
        rooms: parsed.data.rooms,
        voucherCode: parsed.data.voucher_code,
        locale: parsed.data.locale,
        currency: parsed.data.currency,
        now: now(),
      });
    });
    if (!outcome) return reply.code(404).send({ code: ERROR_CODES.notFound });
    if ('fault' in outcome) return reply.code(400).send({ code: outcome.fault });
    return reply.header('cache-control', 'no-store').send(outcome.answer);
  });

  // Request A03: full room or room type details, photos, before-you-book text and rates (3.2.13, 3.2.14).
  server.get('/public/offers/:offer_id', async (request, reply) => {
    const params = offerParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = offerQuery.safeParse(request.query);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    if (Boolean(parsed.data.check_in) !== Boolean(parsed.data.check_out)) {
      return sendInvalid(reply, ['check_in', 'check_out']);
    }
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const outcome = await withAccount(pool, accountId, async (tx) => {
      const hotel = await hotelOf(tx, parsed.data.hotel);
      if (!hotel) return null;
      return loadPublicOffer(tx, {
        propertyId: hotel.id,
        takesBookings: takesBookings({ openedAt: hotel.onboardingCompletedAt, settings: hotel.settings }),
        offerId: params.data.offer_id,
        checkIn: parsed.data.check_in,
        checkOut: parsed.data.check_out,
        adults: parsed.data.adults,
        childAges: parsed.data.child_ages,
        rooms: parsed.data.rooms,
        voucherCode: parsed.data.voucher_code,
        locale: parsed.data.locale,
        now: now(),
      });
    });
    if (!outcome) return reply.code(404).send({ code: ERROR_CODES.notFound });
    if ('fault' in outcome) return reply.code(400).send({ code: outcome.fault });
    return reply.header('cache-control', 'no-store').send(outcome.detail);
  });

  // Request A04: calculates the exact price of a cart without reserving any room (3.3.1 to 3.3.7).
  server.post('/public/quote', async (request, reply) => {
    const parsed = quoteBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const outcome = await withAccount(pool, accountId, async (tx) => {
      const hotel = await hotelOf(tx, parsed.data.hotel);
      if (!hotel) return null;
      return quotePublicCart(tx, {
        propertyId: hotel.id,
        takesBookings: takesBookings({ openedAt: hotel.onboardingCompletedAt, settings: hotel.settings }),
        checkIn: parsed.data.check_in,
        checkOut: parsed.data.check_out,
        adults: parsed.data.adults,
        childAges: parsed.data.child_ages,
        rooms: parsed.data.rooms,
        extras: parsed.data.extras,
        voucherCode: parsed.data.voucher_code,
        payFull: parsed.data.pay_full,
        locale: parsed.data.locale,
        now: now(),
      });
    });
    if (!outcome) return reply.code(404).send({ code: ERROR_CODES.notFound });
    if ('fault' in outcome) {
      const status = outcome.fault === ERROR_CODES.policyMismatch || outcome.fault === ERROR_CODES.noRooms ? 409 : 400;
      return reply.code(status).send({ code: outcome.fault });
    }
    return reply.header('cache-control', 'no-store').send(outcome.answer);
  });

  // Request A05: creates a 45-minute room hold (or immediate confirmation when pay-at-hotel, 3.4.8 to 3.4.28).
  server.post('/public/bookings', async (request, reply) => {
    // 3.4.8: check request key, rate limit and bot check before reading or writing booking data.
    const rawKey = request.headers['idempotency-key'];
    const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!idempotencyKey || idempotencyKey.length > 80) {
      return sendInvalid(reply, ['idempotency-key']);
    }

    const clientIp = ipAddress.parse(request.ip);
    if (!(await takeBookingTurn(redis, clientIp ?? 'unknown'))) {
      return reply.code(429).send({ code: ERROR_CODES.rateLimited });
    }

    const rawBody = (request.body ?? {}) as Record<string, unknown>;
    const token = typeof rawBody.turnstile_token === 'string' ? rawBody.turnstile_token : '';
    if (!(await verifyTurnstile(token, clientIp))) {
      return reply.code(400).send({ code: ERROR_CODES.botCheckFailed });
    }

    // 3.4.9: collect and return ALL field errors in one response before reading or writing booking data.
    const parsed = bookingBody.safeParse(rawBody);
    const schemaFields = parsed.success ? [] : fieldsOf(parsed.error);
    const guestFields = guestDetailsFaults(
      {
        full_name: typeof rawBody.full_name === 'string' ? rawBody.full_name : '',
        email: typeof rawBody.email === 'string' ? rawBody.email : '',
        phone: typeof rawBody.phone === 'string' ? rawBody.phone : '',
        country_code: typeof rawBody.country_code === 'string' ? rawBody.country_code : undefined,
        arrival_time: typeof rawBody.arrival_time === 'string' ? rawBody.arrival_time : undefined,
        special_requests: typeof rawBody.special_requests === 'string' ? rawBody.special_requests : undefined,
        accept_terms: rawBody.accept_terms === true,
      },
      true,
    );
    const allBadFields = [...new Set([...schemaFields, ...guestFields])];
    if (allBadFields.length > 0 || !parsed.success) {
      return sendInvalid(reply, allBadFields.length ? allBadFields : ['body']);
    }

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });

    let outcome: Awaited<ReturnType<typeof createPublicBooking>> | null;
    try {
      outcome = await withAccount(pool, accountId, async (tx) => {
        const hotel = await hotelOf(tx, parsed.data.hotel);
        if (!hotel) return null;
        return createPublicBooking(tx, {
          accountId,
          propertyId: hotel.id,
          takesBookings: takesBookings({ openedAt: hotel.onboardingCompletedAt, settings: hotel.settings }),
          idempotencyKey,
          checkIn: parsed.data.check_in,
          checkOut: parsed.data.check_out,
          adults: parsed.data.adults,
          childAges: parsed.data.child_ages,
          rooms: parsed.data.rooms,
          extras: parsed.data.extras,
          voucherCode: parsed.data.voucher_code,
          payFull: parsed.data.pay_full,
          locale: parsed.data.locale,
          displayCurrency: parsed.data.display_currency,
          fullName: parsed.data.full_name,
          email: parsed.data.email,
          phone: parsed.data.phone,
          countryCode: parsed.data.country_code,
          arrivalTime: parsed.data.arrival_time,
          specialRequests: parsed.data.special_requests,
          marketingOptIn: parsed.data.marketing_opt_in,
          whatsappOptIn: parsed.data.whatsapp_opt_in,
          expectedTotalIdr: parsed.data.expected_total_idr,
          sourceTags: parsed.data.source_tags,
          visitId: parsed.data.visit_id,
          ipAddress: clientIp,
          keys,
          linkSigningKey,
          webUrl,
          baseDomain,
          now: now(),
        });
      });
    } catch (error) {
      const code =
        (error as { code?: string; cause?: { code?: string } }).code ??
        (error as { cause?: { code?: string } }).cause?.code;
      if (code === 'RZV_ROOM_TAKEN' || code === '23505' || code === '23P01') {
        return reply.code(409).send({ code: ERROR_CODES.roomTaken });
      }
      throw error;
    }

    if (!outcome) return reply.code(404).send({ code: ERROR_CODES.notFound });

    // 3.4.12 (T-27): existing unpaid hold for same email, rooms and dates -> resend M02 outside transaction.
    if ('holdExists' in outcome) {
      const { reference, holdExpiresAt, amountDueNowIdr, guestEmail, guestName, locale } = outcome.holdExists;
      const subject =
        locale === 'id' ? `Tautan pembayaran untuk reservasi ${reference}` : `Payment link for booking ${reference}`;
      const text =
        locale === 'id'
          ? `Halo ${guestName},\n\nKamar Anda untuk reservasi ${reference} masih ditahan sampai ${holdExpiresAt.toISOString()}.\nJumlah yang perlu dibayar: ${formatRupiah(amountDueNowIdr)}.`
          : `Hi ${guestName},\n\nYour room hold for booking ${reference} is active until ${holdExpiresAt.toISOString()}.\nAmount due: ${formatRupiah(amountDueNowIdr)}.`;
      await sendStaffEmail({ pool, send }, accountId, 'M02', { to: guestEmail, subject, text }).catch((err: Error) =>
        request.log.error({ errorName: err.name }, 'M02 hold reminder email failed'),
      );
      return reply.code(409).header('cache-control', 'no-store').send({
        code: ERROR_CODES.holdExists,
        reference,
        hold_expires_at: holdExpiresAt.toISOString(),
      });
    }

    // 3.5.17: pay at hotel is confirmed at once. Email after the commit; a send failure keeps the booking.
    if (outcome.confirmed) {
      await sendConfirmedNotifications({ pool, send, sendWhatsApp, now }, accountId, outcome.confirmed, (err, msg) =>
        request.log.error({ errorName: err.name }, msg),
      ).catch((err: Error) => request.log.error({ errorName: err.name }, 'confirmation send failed'));
    }

    // 3.5.1, 3.5.2, 3.5.5 (T-37): after the hold transaction commits, ask the payment gateway for a link outside any DB transaction.
    const createdBody = outcome.body as {
      booking_token?: string;
      reference?: string;
      status?: string;
      hold_expires_at?: string | null;
      payment_url?: string | null;
    };
    if (
      outcome.status === 201 &&
      createdBody.status === 'hold' &&
      createdBody.payment_url === null &&
      createdBody.booking_token &&
      createdBody.reference
    ) {
      const [resvRow] = await withAccount(pool, accountId, (tx) =>
        tx
          .select({ id: reservations.id })
          .from(reservations)
          .where(eq(reservations.reference, createdBody.reference as string))
          .limit(1),
      );
      if (resvRow) {
        const issued = await issuePaymentLinkForBooking(
          { pool, keys, webUrl, baseDomain, paymentGateways, now },
          { accountId, reservationId: resvRow.id, bookingToken: createdBody.booking_token },
        );
        if (issued.kind === 'ok') {
          const updatedBody = { ...outcome.body, payment_url: issued.paymentUrl };
          await withAccount(pool, accountId, (tx) =>
            tx
              .update(idempotencyKeys)
              .set({ responseBody: updatedBody })
              .where(and(eq(idempotencyKeys.endpoint, 'A05'), eq(idempotencyKeys.key, idempotencyKey))),
          );
          return reply.code(201).header('cache-control', 'no-store').send(updatedBody);
        }
        if (issued.kind === 'provider_down') {
          return reply
            .code(503)
            .header('cache-control', 'no-store')
            .send({
              code: ERROR_CODES.paymentProviderDown,
              booking_token: issued.bookingToken,
              reference: issued.reference,
              hold_expires_at: issued.holdExpiresAt ? issued.holdExpiresAt.toISOString() : null,
            });
        }
      }
    }

    return reply.code(outcome.status).header('cache-control', 'no-store').send(outcome.body);
  });
}
