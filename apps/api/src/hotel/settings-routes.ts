// Tax, rounding, guest ages, currencies, look, web address and data times of a business (7.3, 7.5):
// requests B34, B35 and B76.
import { accounts, brandLogos, exchangeRates, type Pool, type Transaction, withAccount } from '@rezervate/db';
import {
  BOOKING_PREFIX,
  CURRENCIES,
  type Currency,
  GUEST_DATA_KEEP_MONTHS,
  GUEST_FONTS,
  guestAges,
  ID_PHOTO_KEEP_DAYS,
  isCustomDomain,
  isLogoPng,
  keepTimes,
  LOGO_MAX_BYTES,
  percentValue,
  shownRate,
  wrongAges,
} from '@rezervate/domain';
import type { pointsTo } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { requireStaff } from '../staff/require-staff.ts';
import { recordChange } from './shared.ts';

/** 0 to 30 with at most 2 decimals, as text (7.3.1). */
const percent = z
  .string()
  .trim()
  .refine((value) => percentValue(value) !== null)
  .transform((value) => ((percentValue(value) as number) / 100).toFixed(2));

const changeBody = z.object({
  version: z.int().positive(),
  tax_percent: percent.optional(),
  service_charge_percent: percent.optional(),
  tax_mode: z.enum(['added', 'included']).optional(),
  tax_compounds_on_service: z.boolean().optional(),
  rounding_step_idr: z.literal([1, 100, 500, 1000, 5000, 10000]).optional(),
  rounding_mode: z.enum(['nearest', 'up', 'down', 'none']).optional(),
  free_child_max_age: z.int().min(0).max(17).optional(),
  adult_from_age: z.int().min(1).max(21).optional(),
  infant_below_age: z.int().min(0).max(5).optional(),
  currencies: z.array(z.enum(CURRENCIES)).max(7).optional(),
  // Null returns to the standard color or font (7.5.11).
  brand_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .toLowerCase()
    .nullable()
    .optional(),
  font: z.enum(GUEST_FONTS).nullable().optional(),
  /** The PNG file as base64. Null removes the logo. */
  logo: z.base64().max(2_000_000).nullable().optional(),
  reference_prefix: z.string().regex(BOOKING_PREFIX).optional(),
  /** Only the name, such as book.yourhotel.com. Null removes it. */
  custom_domain: z
    .string()
    .trim()
    .toLowerCase()
    .transform((value) => value.replace(/\.$/, '') || null)
    .nullable()
    .optional(),
  id_photo_keep_days: z.int().min(ID_PHOTO_KEEP_DAYS.least).max(ID_PHOTO_KEEP_DAYS.most).optional(),
  guest_data_keep_months: z.int().min(GUEST_DATA_KEEP_MONTHS.least).max(GUEST_DATA_KEEP_MONTHS.most).optional(),
});
const rateParams = z.object({ currency: z.enum(CURRENCIES) });
// Rupiah for 1 unit of the currency. Null returns to the daily rate (7.3.11).
const rateBody = z.object({ fixed_rate: z.number().positive().max(10_000_000).nullable() });

const answer = z.object({
  tax_percent: z.string(),
  service_charge_percent: z.string(),
  tax_mode: z.enum(['added', 'included']),
  tax_compounds_on_service: z.boolean(),
  rounding_step_idr: z.number(),
  rounding_mode: z.string(),
  free_child_max_age: z.number(),
  adult_from_age: z.number(),
  infant_below_age: z.number(),
  currencies: z.array(z.string()),
  brand_color: z.string().nullable(),
  font: z.string().nullable(),
  /** A number that changes with the logo. Null means no logo. */
  logo: z.number().nullable(),
  rates: z.array(
    z.object({
      currency: z.string(),
      /** Rupiah for 1 unit that guests see. Null hides the currency. */
      rate: z.number().nullable(),
      fetched_at: z.date().nullable(),
      fixed_rate: z.number().nullable(),
    }),
  ),
  reference_prefix: z.string(),
  custom_domain: z.string().nullable(),
  /** The address that a CNAME record of the custom address must point to. */
  domain_target: z.string(),
  id_photo_keep_days: z.number(),
  guest_data_keep_months: z.number(),
  version: z.number(),
});

type Account = typeof accounts.$inferSelect;

const listOf = (settings: Record<string, unknown>) => (settings.currencies ?? []) as Currency[];
const fixedOf = (settings: Record<string, unknown>) =>
  (settings.fixed_rates ?? {}) as Partial<Record<Currency, number>>;

function money(business: Account) {
  return {
    tax_percent: business.taxPercent,
    service_charge_percent: business.serviceChargePercent,
    tax_mode: business.taxMode,
    tax_compounds_on_service: business.taxCompoundsOnService,
    rounding_step_idr: business.roundingStepIdr,
    rounding_mode: business.roundingMode,
    ...guestAges(business.settings),
    currencies: listOf(business.settings),
    brand_color: (business.settings.brand_color as string | null | undefined) ?? null,
    font: (business.settings.font as string | null | undefined) ?? null,
    reference_prefix: business.referencePrefix,
    custom_domain: business.customDomain,
    ...keepTimes(business.settings),
  };
}

/** True for the database refusal of a web address that a different business has (7.5.5). */
const domainTaken = (error: unknown) =>
  (error as { cause?: { constraint?: string } }).cause?.constraint === 'accounts_custom_domain_key';

const logoVersion = async (tx: Transaction) =>
  (await tx.select({ updatedAt: brandLogos.updatedAt }).from(brandLogos))[0]?.updatedAt.getTime() ?? null;

async function ratesOf(tx: Transaction, business: Account, now: Date) {
  const fetched = new Map((await tx.select().from(exchangeRates)).map((row) => [row.currency, row]));
  const fixed = fixedOf(business.settings);
  return CURRENCIES.map((currency) => {
    const row = fetched.get(currency);
    const market = row && { idrPerUnit: Number(row.idrPerUnit), fetchedAt: row.fetchedAt };
    return {
      currency,
      rate: shownRate(fixed[currency], market, now),
      fetched_at: row?.fetchedAt ?? null,
      fixed_rate: fixed[currency] ?? null,
    };
  });
}

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
  baseDomain: string;
  points: typeof pointsTo;
}

export function settingsRoutes(server: FastifyInstance, { pool, hotel, now, baseDomain, points }: Deps) {
  const owner = [hotel, requireStaff(pool, 'manageStaff', now)];

  server.get('/admin/settings', { preHandler: owner }, async (request) =>
    withAccount(pool, request.accountId as number, async (tx) => {
      const [business] = (await tx.select().from(accounts)) as [Account];
      return answer.parse({
        ...money(business),
        domain_target: `${business.slug}.${baseDomain}`,
        logo: await logoVersion(tx),
        rates: await ratesOf(tx, business, now()),
        version: business.rowVersion,
      });
    }),
  );

  // A logo of 1 MB is larger as base64 than the usual limit of a request.
  const large = { preHandler: owner, bodyLimit: 2 * LOGO_MAX_BYTES };
  server.patch('/admin/settings', large, async (request, reply) => {
    const invalid = (fields: unknown[]) =>
      reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields } });
    const parsed = changeBody.safeParse(request.body);
    if (!parsed.success) return invalid([...new Set(parsed.error.issues.map((issue) => issue.path[0]))]);
    const { version, logo, ...values } = parsed.data;
    const image = logo ? Buffer.from(logo, 'base64') : null;
    if (image && image.length > LOGO_MAX_BYTES) {
      return reply.code(400).send({ code: ERROR_CODES.fileTooLarge });
    }
    // The content decides, not the name of the file. An SVG picture can hold program code.
    if (image && !isLogoPng(image)) return reply.code(400).send({ code: ERROR_CODES.fileTypeNotAllowed });

    const domain = values.custom_domain;
    if (domain) {
      if (!isCustomDomain(domain, baseDomain)) return invalid(['custom_domain']);
      const [business] = await withAccount(pool, request.accountId as number, (tx) =>
        tx.select({ slug: accounts.slug, current: accounts.customDomain }).from(accounts),
      );
      // Outside a transaction: the answer of a different server can take seconds. An address that is
      // already saved needs no new check, so the rest of the form saves when that server is away.
      if (domain !== business?.current && !(await points(domain, `${business?.slug}.${baseDomain}`))) {
        return reply.code(409).send({ code: ERROR_CODES.domainNotPointed });
      }
    }

    const saved = withAccount(pool, request.accountId as number, async (tx) => {
      const [business] = (await tx.select().from(accounts)) as [Account];
      const before = money(business);
      const after = { ...before, ...values };
      const wrong = wrongAges(after);
      if (wrong.length) return { status: 400, fields: wrong };

      // The setup step "Tax" is done when the owner saved service charge and tax 1 time (7.1.2).
      const taxSaved = values.tax_percent !== undefined && values.service_charge_percent !== undefined;
      const settings = {
        free_child_max_age: after.free_child_max_age,
        adult_from_age: after.adult_from_age,
        infant_below_age: after.infant_below_age,
        currencies: [...new Set(after.currencies)],
        brand_color: after.brand_color,
        font: after.font,
        id_photo_keep_days: after.id_photo_keep_days,
        guest_data_keep_months: after.guest_data_keep_months,
        ...(taxSaved ? { tax_saved_at: now().toISOString() } : {}),
      };
      // New values apply to new prices only (7.3.7): a booking keeps the amounts that it has.
      const done = await tx
        .update(accounts)
        .set({
          taxPercent: after.tax_percent,
          serviceChargePercent: after.service_charge_percent,
          taxMode: after.tax_mode,
          taxCompoundsOnService: after.tax_compounds_on_service,
          roundingStepIdr: after.rounding_step_idr,
          roundingMode: after.rounding_mode,
          referencePrefix: after.reference_prefix,
          customDomain: after.custom_domain,
          settings: sql`${accounts.settings} || ${JSON.stringify(settings)}::jsonb`,
          rowVersion: version + 1,
          updatedAt: now(),
        })
        .where(and(eq(accounts.id, business.id), eq(accounts.rowVersion, version)))
        .returning({ id: accounts.id });
      if (!done.length) return { status: 409 };
      if (logo === null) await tx.delete(brandLogos);
      else if (image) {
        const row = { image, updatedAt: now() };
        await tx
          .insert(brandLogos)
          .values({ accountId: business.id, ...row })
          .onConflictDoUpdate({ target: brandLogos.accountId, set: row });
      }
      const action = { action: 'settings.changed', subject: 'account', id: business.id } as const;
      // The record names a new logo, not the picture itself.
      const picture = logo === undefined ? {} : { logo: image ? 'new' : 'removed' };
      await recordChange(tx, request, action, before, { ...after, ...picture });
      return null;
    });
    const result = await saved.catch((error: unknown) => {
      if (domainTaken(error)) return { status: 409, code: ERROR_CODES.domainInUse, fields: undefined };
      throw error;
    });
    if (result?.status === 400) return invalid(result.fields ?? []);
    if (result) return reply.code(409).send({ code: 'code' in result ? result.code : ERROR_CODES.versionConflict });
    return { saved: true, version: version + 1 };
  });

  server.put('/admin/exchange-rates/:currency', { preHandler: owner }, async (request) => {
    const { currency } = rateParams.parse(request.params);
    const { fixed_rate: rate } = rateBody.parse(request.body);
    await withAccount(pool, request.accountId as number, async (tx) => {
      // 1 change at a time, so 2 rates saved together both stay.
      const [business] = (await tx.select().from(accounts).for('update')) as [Account];
      const fixed = fixedOf(business.settings);
      const before = { [currency]: fixed[currency] ?? null };
      if (rate === null) delete fixed[currency];
      else fixed[currency] = rate;
      await tx
        .update(accounts)
        .set({
          settings: sql`${accounts.settings} || ${JSON.stringify({ fixed_rates: fixed })}::jsonb`,
          updatedAt: now(),
        })
        .where(eq(accounts.id, business.id));
      const action = { action: 'rate.fixed', subject: 'account', id: business.id } as const;
      await recordChange(tx, request, action, before, { [currency]: rate });
    });
    return { saved: true };
  });
}
