// Tax, rounding, guest ages and currencies of a business (7.3): requests B34, B35, B75 and B76.
import { accounts, exchangeRates, type Pool, type Transaction, withAccount } from '@rezervate/db';
import { CURRENCIES, type Currency, guestAges, percentValue, shownRate, wrongAges } from '@rezervate/domain';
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
  rates: z.array(
    z.object({
      currency: z.string(),
      /** Rupiah for 1 unit that guests see. Null hides the currency. */
      rate: z.number().nullable(),
      fetched_at: z.date().nullable(),
      fixed_rate: z.number().nullable(),
    }),
  ),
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
  };
}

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
}

export function moneyRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const owner = [hotel, requireStaff(pool, 'manageStaff', now)];

  server.get('/admin/settings', { preHandler: owner }, async (request) =>
    withAccount(pool, request.accountId as number, async (tx) => {
      const [business] = (await tx.select().from(accounts)) as [Account];
      return answer.parse({
        ...money(business),
        rates: await ratesOf(tx, business, now()),
        version: business.rowVersion,
      });
    }),
  );

  server.patch('/admin/settings', { preHandler: owner }, async (request, reply) => {
    const invalid = (fields: unknown[]) =>
      reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields } });
    const parsed = changeBody.safeParse(request.body);
    if (!parsed.success) return invalid([...new Set(parsed.error.issues.map((issue) => issue.path[0]))]);
    const { version, ...values } = parsed.data;

    const result = await withAccount(pool, request.accountId as number, async (tx) => {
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
          settings: sql`${accounts.settings} || ${JSON.stringify(settings)}::jsonb`,
          rowVersion: version + 1,
          updatedAt: now(),
        })
        .where(and(eq(accounts.id, business.id), eq(accounts.rowVersion, version)))
        .returning({ id: accounts.id });
      if (!done.length) return { status: 409 };
      const action = { action: 'settings.changed', subject: 'account', id: business.id } as const;
      await recordChange(tx, request, action, before, after);
      return null;
    });
    if (result?.status === 400) return invalid(result.fields ?? []);
    if (result) return reply.code(409).send({ code: ERROR_CODES.versionConflict });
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
