// Rate plans, cancel rules and house rules (6.6): requests B48 to B55.
import {
  houseRules,
  lockHotel,
  type Pool,
  policies,
  ratePlans,
  type Transaction,
  unitRatePlans,
  withAccount,
} from '@rezervate/db';
import { refundStepsFault } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { currentHotel, day, fieldsOf, namedHotel, recordChange } from '../hotel/shared.ts';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { hotelOfRooms } from './price-routes.ts';
import { visible } from './room-routes.ts';

const code = (most: number) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(new RegExp(`^[A-Z0-9_-]{2,${most}}$`));
const name = z.string().trim().min(2).max(120);
const date = day.nullable();
const nights = z.int().min(1).max(90);
const step = z.object({
  days_before: z.int().min(0).max(365),
  refund_percent: z.int().min(0).max(100),
});
const version = z.int().positive();
const byId = z.object({ id: z.coerce.number().int().positive() });

const ruleFields = z.object({
  code: code(24),
  name,
  preset: z.enum(['flexible', 'moderate', 'strict', 'non_refundable', 'custom']),
  windows: z.array(step).max(20),
  refund_basis: z.enum(['percent_of_paid', 'percent_of_total']),
  deposit_percent: z.int().min(0).max(100),
  balance_due_days: z.int().min(0).max(365),
  description: z.string().trim().min(10).max(1000),
  translations: z.object({ id: z.object({ description: z.string().trim().max(1000) }).partial() }).partial(),
});
// No defaults: a change sends only the fields that the person changed.
const planFields = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,16}$/),
  name,
  policy_id: z.int().positive(),
  derivation_type: z.enum(['none', 'percent', 'fixed_idr']),
  derivation_value: z.int().min(-1_000_000_000).max(1_000_000_000),
  min_nights: nights,
  max_nights: nights.nullable(),
  advance_purchase_min_days: z.int().min(0).max(540).nullable(),
  booking_from: date,
  booking_until: date,
  stay_from: date,
  stay_until: date,
  meals_included: z.enum(['none', 'breakfast', 'half_board', 'full_board']),
  is_public: z.boolean(),
  translations: z.object({ id: z.object({ name: z.string().trim().max(120) }).partial() }).partial(),
  room_ids: z.array(z.int().positive()).min(1).max(200),
});
const newRule = ruleFields
  .partial({ refund_basis: true, translations: true })
  .extend({ property_id: z.int().positive() });
const ruleChange = ruleFields.partial().extend({ version });
const newPlan = planFields.partial().required({
  code: true,
  name: true,
  policy_id: true,
  derivation_type: true,
  room_ids: true,
});
const planChange = planFields.partial().extend({ version, is_active: z.boolean().optional() });
const rulesBody = z.object({
  property_id: z.int().positive(),
  // The version that the person read, 0 when there was none.
  version: z.int().min(0),
  content: z.string().trim().min(10).max(20_000),
  content_id: z.string().trim().max(20_000).optional(),
});

const hotelAnswer = z.object({ id: z.number(), name: z.string() });
const rulesAnswer = z.object({
  hotel: hotelAnswer,
  items: z.array(ruleFields.required().extend({ id: z.number(), version: z.number(), windows: z.array(step) })),
});
const plansAnswer = z.object({
  hotel: hotelAnswer,
  items: z.array(
    planFields.extend({
      id: z.number(),
      version: z.number(),
      is_active: z.boolean(),
      code: z.string(),
      name: z.string(),
      room_ids: z.array(z.number()),
    }),
  ),
});

type RuleRow = typeof policies.$inferSelect;
type PlanRow = typeof ratePlans.$inferSelect;

const ruleValues = (rule: RuleRow) => ({
  code: rule.code,
  name: rule.name,
  preset: rule.preset as z.infer<typeof ruleFields>['preset'],
  windows: rule.windows,
  refund_basis: rule.refundBasis as 'percent_of_paid' | 'percent_of_total',
  deposit_percent: rule.depositPercent,
  balance_due_days: rule.balanceDueDays,
  description: rule.description,
  translations: rule.translations,
});
const ruleColumns = (values: ReturnType<typeof ruleValues>) => ({
  code: values.code,
  name: values.name,
  preset: values.preset,
  windows: values.windows,
  refundBasis: values.refund_basis,
  depositPercent: values.deposit_percent,
  balanceDueDays: values.balance_due_days,
  description: values.description,
  translations: values.translations,
});
const planValues = (plan: PlanRow) => ({
  code: plan.code,
  name: plan.name,
  policy_id: plan.policyId,
  derivation_type: plan.derivationType as 'none' | 'percent' | 'fixed_idr',
  derivation_value: plan.derivationValue,
  min_nights: plan.minNights,
  max_nights: plan.maxNights,
  advance_purchase_min_days: plan.advancePurchaseMinDays,
  booking_from: plan.bookingFrom,
  booking_until: plan.bookingUntil,
  stay_from: plan.stayFrom,
  stay_until: plan.stayUntil,
  meals_included: plan.mealsIncluded as z.infer<typeof planFields>['meals_included'],
  is_public: plan.isPublic,
  translations: plan.translations,
  is_active: plan.isActive,
});
const planColumns = (values: ReturnType<typeof planValues>) => ({
  code: values.code,
  name: values.name,
  policyId: values.policy_id,
  derivationType: values.derivation_type,
  derivationValue: values.derivation_value,
  minNights: values.min_nights,
  maxNights: values.max_nights,
  advancePurchaseMinDays: values.advance_purchase_min_days,
  bookingFrom: values.booking_from,
  bookingUntil: values.booking_until,
  stayFrom: values.stay_from,
  stayUntil: values.stay_until,
  mealsIncluded: values.meals_included,
  isPublic: values.is_public,
  translations: values.translations,
  isActive: values.is_active,
});

/** The fields of a rate plan that do not agree with each other (6.6.2, 6.6.3). */
function planFaults(plan: ReturnType<typeof planValues>): string[] {
  const value = plan.derivation_value;
  const rightValue =
    plan.derivation_type === 'none'
      ? value === 0
      : plan.derivation_type === 'fixed_idr' || (value >= -90 && value <= 200);
  return [
    !rightValue && 'derivation_value',
    plan.max_nights !== null && plan.max_nights < plan.min_nights && 'max_nights',
    plan.booking_from && plan.booking_until && plan.booking_until < plan.booking_from && 'booking_until',
    plan.stay_from && plan.stay_until && plan.stay_until < plan.stay_from && 'stay_until',
  ].filter((field): field is string => Boolean(field));
}

/** A refused change. */
interface Refusal {
  status: number;
  body: { code: string; details?: { fields: string[] } };
}
const refuse = (status: number, errorCode: string, fields?: string[]): Refusal => ({
  status,
  body: { code: errorCode, ...(fields ? { details: { fields } } : {}) },
});
const notFound = () => refuse(404, ERROR_CODES.notFound);
const codeTaken = (error: unknown): Refusal => {
  if ((error as { cause?: { code?: string } }).cause?.code !== '23505') throw error;
  return refuse(409, ERROR_CODES.codeInUse, ['code']);
};
const send = (reply: FastifyReply, result: object, made = 200) =>
  'status' in result
    ? reply.code((result as Refusal).status).send((result as Refusal).body)
    : reply.code(made).send(result);

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function planRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const read = [hotel, requireStaff(pool, 'readRooms', now)];
  const change = [hotel, requireStaff(pool, 'changeRooms', now)];
  const invalid = (reply: FastifyReply, fields: string[]) =>
    reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields } });

  /** The list of the current hotel. */
  async function listOf<T>(
    request: { accountId?: number | null; staff?: Staff | null },
    find: (tx: Transaction, propertyId: number) => Promise<T>,
  ) {
    return withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      return current ? { hotel: current, found: await find(tx, current.id) } : null;
    });
  }

  server.get('/admin/policies', { preHandler: read }, async (request, reply) => {
    const list = await listOf(request, (tx, propertyId) =>
      tx.select().from(policies).where(eq(policies.propertyId, propertyId)).orderBy(asc(policies.id)),
    );
    if (!list) return send(reply, notFound());
    return rulesAnswer.parse({
      hotel: list.hotel,
      items: list.found.map((rule) => ({ ...ruleValues(rule), id: rule.id, version: rule.rowVersion })),
    });
  });

  server.post('/admin/policies', { preHandler: change }, async (request, reply) => {
    const parsed = newRule.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { property_id: propertyId, ...values } = parsed.data;
    if (refundStepsFault(values.windows)) return invalid(reply, ['windows']);
    const accountId = request.accountId as number;
    const result = await withAccount(pool, accountId, async (tx) => {
      if (!(await namedHotel(tx, request.staff as Staff, propertyId))) return notFound();
      const [made] = await tx
        .insert(policies)
        .values({
          ...ruleColumns({ refund_basis: 'percent_of_paid', translations: {}, ...values } as ReturnType<
            typeof ruleValues
          >),
          accountId,
          propertyId,
        })
        .returning();
      const rule = made as RuleRow;
      await recordChange(tx, request, { action: 'cancel_rule.added', subject: 'cancel_rule', id: rule.id }, {}, values);
      return { id: rule.id, version: rule.rowVersion };
    }).catch(codeTaken);
    return send(reply, result, 201);
  });

  server.patch('/admin/policies/:id', { preHandler: change }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const parsed = ruleChange.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { version: expected, ...values } = parsed.data;
    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      const [row] = await tx.select().from(policies).where(eq(policies.id, id)).for('no key update');
      const rule = await visible(tx, request.staff as Staff, row);
      if (!rule) return notFound();
      if (rule.rowVersion !== expected) return refuse(409, ERROR_CODES.versionConflict);
      const before = ruleValues(rule);
      const after = { ...before, ...values } as ReturnType<typeof ruleValues>;
      if (refundStepsFault(after.windows)) return refuse(400, ERROR_CODES.validationFailed, ['windows']);
      await tx
        .update(policies)
        .set({ ...ruleColumns(after), rowVersion: expected + 1, updatedAt: now() })
        .where(eq(policies.id, id));
      await recordChange(tx, request, { action: 'cancel_rule.changed', subject: 'cancel_rule', id }, before, after);
      return { version: expected + 1 };
    }).catch(codeTaken);
    return send(reply, result);
  });

  server.get('/admin/rate-plans', { preHandler: read }, async (request, reply) => {
    const list = await listOf(request, async (tx, propertyId) => ({
      plans: await tx.select().from(ratePlans).where(eq(ratePlans.propertyId, propertyId)).orderBy(asc(ratePlans.id)),
      links: await tx.select().from(unitRatePlans).where(eq(unitRatePlans.propertyId, propertyId)),
    }));
    if (!list) return send(reply, notFound());
    const { plans, links } = list.found;
    return plansAnswer.parse({
      hotel: list.hotel,
      items: plans.map((plan) => ({
        ...planValues(plan),
        id: plan.id,
        version: plan.rowVersion,
        room_ids: links.filter((link) => link.ratePlanId === plan.id).map((link) => link.unitId),
      })),
    });
  });

  /** The hotel of the rooms of a plan, when its cancel rule is in the same hotel. */
  async function hotelOfPlan(tx: Transaction, staff: Staff, roomIds: number[], policyId: number) {
    const found = await hotelOfRooms(tx, staff, roomIds);
    if (!found) return undefined;
    const [rule] = await tx
      .select({ id: policies.id })
      .from(policies)
      .where(and(eq(policies.id, policyId), eq(policies.propertyId, found.id)));
    return rule ? found : undefined;
  }

  const linkRooms = (tx: Transaction, accountId: number, propertyId: number, ratePlanId: number, ids: number[]) =>
    tx.insert(unitRatePlans).values([...new Set(ids)].map((unitId) => ({ accountId, propertyId, ratePlanId, unitId })));

  server.post('/admin/rate-plans', { preHandler: change }, async (request, reply) => {
    const parsed = newPlan.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { room_ids: roomIds, ...given } = parsed.data;
    const values = {
      derivation_value: 0,
      min_nights: 1,
      max_nights: null,
      advance_purchase_min_days: null,
      booking_from: null,
      booking_until: null,
      stay_from: null,
      stay_until: null,
      meals_included: 'none',
      is_public: true,
      translations: {},
      is_active: true,
      ...given,
    } as ReturnType<typeof planValues>;
    const faults = planFaults(values);
    if (faults.length) return invalid(reply, faults);
    const accountId = request.accountId as number;
    const result = await withAccount(pool, accountId, async (tx) => {
      const found = await hotelOfPlan(tx, request.staff as Staff, roomIds as number[], values.policy_id);
      if (!found) return notFound();
      const [made] = await tx
        .insert(ratePlans)
        .values({ ...planColumns(values), accountId, propertyId: found.id })
        .returning();
      const plan = made as PlanRow;
      await linkRooms(tx, accountId, found.id, plan.id, roomIds as number[]);
      const what = { action: 'rate_plan.added', subject: 'rate_plan', id: plan.id } as const;
      await recordChange(tx, request, what, {}, { ...values, room_ids: roomIds });
      return { id: plan.id, version: plan.rowVersion };
    }).catch(codeTaken);
    return send(reply, result, 201);
  });

  server.patch('/admin/rate-plans/:id', { preHandler: change }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const parsed = planChange.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { version: expected, room_ids: roomIds, ...values } = parsed.data;
    const accountId = request.accountId as number;
    const result = await withAccount(pool, accountId, async (tx) => {
      const staff = request.staff as Staff;
      const [row] = await tx.select().from(ratePlans).where(eq(ratePlans.id, id)).for('no key update');
      const plan = await visible(tx, staff, row);
      if (!plan) return notFound();
      if (plan.rowVersion !== expected) return refuse(409, ERROR_CODES.versionConflict);
      const linked = (await tx.select().from(unitRatePlans).where(eq(unitRatePlans.ratePlanId, id))).map(
        (link) => link.unitId,
      );
      const before = planValues(plan);
      const after = { ...before, ...values } as ReturnType<typeof planValues>;
      const faults = planFaults(after);
      if (faults.length) return refuse(400, ERROR_CODES.validationFailed, faults);
      const [rule] = await tx
        .select({ id: policies.id })
        .from(policies)
        .where(and(eq(policies.id, after.policy_id), eq(policies.propertyId, plan.propertyId)));
      if (!rule) return notFound();
      if (roomIds) {
        if ((await hotelOfRooms(tx, staff, roomIds, linked))?.id !== plan.propertyId) return notFound();
        await tx.delete(unitRatePlans).where(eq(unitRatePlans.ratePlanId, id));
        await linkRooms(tx, accountId, plan.propertyId, id, roomIds);
      }
      await tx
        .update(ratePlans)
        .set({ ...planColumns(after), rowVersion: expected + 1, updatedAt: now() })
        .where(eq(ratePlans.id, id));
      await recordChange(
        tx,
        request,
        { action: 'rate_plan.changed', subject: 'rate_plan', id },
        { ...before, room_ids: linked.sort() },
        { ...after, room_ids: (roomIds ?? linked).sort() },
      );
      return { version: expected + 1 };
    }).catch(codeTaken);
    return send(reply, result);
  });

  const latestRules = async (tx: Transaction, propertyId: number) =>
    (
      await tx
        .select()
        .from(houseRules)
        .where(eq(houseRules.propertyId, propertyId))
        .orderBy(desc(houseRules.version))
        .limit(1)
    )[0];

  server.get('/admin/house-rules', { preHandler: read }, async (request, reply) => {
    const list = await listOf(request, latestRules);
    if (!list) return send(reply, notFound());
    return {
      hotel: { id: list.hotel.id, name: list.hotel.name },
      version: list.found?.version ?? 0,
      content: list.found?.content ?? '',
      content_id: list.found?.contentId ?? '',
    };
  });

  server.put('/admin/house-rules', { preHandler: change }, async (request, reply) => {
    const parsed = rulesBody.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { property_id: propertyId, version: expected, content, content_id: contentId } = parsed.data;
    const accountId = request.accountId as number;
    const result = await withAccount(pool, accountId, async (tx) => {
      if (!(await namedHotel(tx, request.staff as Staff, propertyId))) return notFound();
      // 1 save at a time, so 2 people cannot both make the next version.
      await lockHotel(tx, propertyId);
      const latest = await latestRules(tx, propertyId);
      if ((latest?.version ?? 0) !== expected) return refuse(409, ERROR_CODES.versionConflict);
      // 6.6.9: a new row, so an earlier check-in keeps the text that it accepted.
      await tx
        .insert(houseRules)
        .values({ accountId, propertyId, version: expected + 1, content, contentId: contentId || null });
      await recordChange(
        tx,
        request,
        { action: 'house_rules.changed', subject: 'house_rules', id: propertyId },
        { version: expected },
        { version: expected + 1 },
      );
      return { version: expected + 1 };
    });
    return send(reply, result);
  });
}
