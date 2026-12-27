// Extras and vouchers (6.7): requests B65, B66, B68 and B69.
import { addons, type Pool, promoCodes, type Transaction, withAccount } from '@rezervate/db';
import { ERROR_CODES } from '@rezervate/shared';
import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { currentHotel, day, fieldsOf, namedHotel, recordChange } from '../hotel/shared.ts';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { hotelOfRooms } from './price-routes.ts';
import { visible } from './room-routes.ts';

const date = day.nullable();
const positive = z.int().positive();
/** A new row names its hotel. A change names its row and the version that the person read. */
const which = { property_id: positive.optional(), id: positive.optional(), version: positive.optional() };

// No defaults here: a change keeps the value of a field that it does not send. A stopped voucher stays stopped.
const extraFields = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  pricing_mode: z.enum(['per_stay', 'per_night', 'per_guest']),
  price_idr: z.int().min(0).max(100_000_000),
  max_quantity: z.int().min(1).max(99).optional(),
  is_public: z.boolean().optional(),
  is_active: z.boolean().optional(),
  translations: z
    .object({ id: z.object({ name: z.string().trim().max(120), description: z.string().trim().max(500) }).partial() })
    .partial()
    .optional(),
});
const voucherFields = z.object({
  // 6.7.7: saved in capitals, so small letters work too.
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,40}$/),
  discount_type: z.enum(['percent', 'fixed_idr']),
  discount_value: z.int(),
  min_nights: z.int().min(1).max(90).optional(),
  valid_from: date.optional(),
  valid_until: date.optional(),
  stay_from: date.optional(),
  stay_until: date.optional(),
  max_uses: z.int().min(1).max(100_000).nullable().optional(),
  room_ids: z.array(positive).max(200).optional(),
  is_active: z.boolean().optional(),
});
const extraBody = extraFields.extend(which);
const voucherBody = voucherFields.extend(which);

const hotelAnswer = z.object({ id: z.number(), name: z.string() });
const extrasAnswer = z.object({
  hotel: hotelAnswer,
  items: z.array(extraFields.required().extend({ id: z.number(), version: z.number(), name: z.string() })),
});
const vouchersAnswer = z.object({
  hotel: hotelAnswer,
  items: z.array(
    voucherFields.required().extend({ id: z.number(), version: z.number(), uses_count: z.number(), code: z.string() }),
  ),
});

type ExtraRow = typeof addons.$inferSelect;
type VoucherRow = typeof promoCodes.$inferSelect;
type Extra = Required<z.infer<typeof extraFields>>;
type Voucher = Required<z.infer<typeof voucherFields>>;

const extraValues = (row: ExtraRow): Extra => ({
  name: row.name,
  description: row.description,
  pricing_mode: row.pricingMode as Extra['pricing_mode'],
  price_idr: row.priceIdr,
  max_quantity: row.maxQuantity,
  is_public: row.isPublic,
  is_active: row.isActive,
  translations: row.translations as Extra['translations'],
});
const extraColumns = (values: Extra) => ({
  name: values.name,
  description: values.description,
  pricingMode: values.pricing_mode,
  priceIdr: values.price_idr,
  maxQuantity: values.max_quantity,
  isPublic: values.is_public,
  isActive: values.is_active,
  translations: values.translations,
});
const newExtra = { description: null, max_quantity: 10, is_public: true, is_active: true, translations: {} };

const voucherValues = (row: VoucherRow): Voucher => ({
  code: row.code,
  discount_type: row.discountType as Voucher['discount_type'],
  discount_value: row.discountValue,
  min_nights: row.minNights,
  valid_from: row.validFrom,
  valid_until: row.validUntil,
  stay_from: row.stayFrom,
  stay_until: row.stayUntil,
  max_uses: row.maxUses,
  room_ids: row.roomIds,
  is_active: row.isActive,
});
const voucherColumns = (values: Voucher) => ({
  code: values.code,
  discountType: values.discount_type,
  discountValue: values.discount_value,
  minNights: values.min_nights,
  validFrom: values.valid_from,
  validUntil: values.valid_until,
  stayFrom: values.stay_from,
  stayUntil: values.stay_until,
  maxUses: values.max_uses,
  roomIds: values.room_ids,
  isActive: values.is_active,
});
const newVoucher = {
  min_nights: 1,
  valid_from: null,
  valid_until: null,
  stay_from: null,
  stay_until: null,
  max_uses: null,
  room_ids: [] as number[],
  is_active: true,
};

/** The fields of a voucher that do not agree (6.7.3, 6.7.4). */
function voucherFaults(voucher: Voucher): string[] {
  const value = voucher.discount_value;
  const rightValue =
    voucher.discount_type === 'percent' ? value >= 1 && value <= 80 : value >= 1000 && value <= 1_000_000_000;
  return [
    !rightValue && 'discount_value',
    voucher.valid_from && voucher.valid_until && voucher.valid_until < voucher.valid_from && 'valid_until',
    voucher.stay_from && voucher.stay_until && voucher.stay_until < voucher.stay_from && 'stay_until',
  ].filter((field): field is string => Boolean(field));
}

/** A refused change. */
interface Refusal {
  status: number;
  body: { code: string; details?: { fields: string[] } };
}
const refuse = (status: number, code: string, fields?: string[]): Refusal => ({
  status,
  body: { code, ...(fields ? { details: { fields } } : {}) },
});
const notFound = () => refuse(404, ERROR_CODES.notFound);

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function offerRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const read = [hotel, requireStaff(pool, 'readVouchers', now)];
  const change = [hotel, requireStaff(pool, 'changeVouchers', now)];
  const invalid = (reply: FastifyReply, fields: string[]) =>
    reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields } });
  const send = (reply: FastifyReply, result: object, made: number) =>
    'status' in result
      ? reply.code((result as Refusal).status).send((result as Refusal).body)
      : reply.code(made).send(result);

  /** The list of the current hotel. */
  const listOf = <T>(
    request: { accountId?: number | null; staff?: Staff | null },
    find: (tx: Transaction, propertyId: number) => Promise<T>,
  ) =>
    withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      return current ? { hotel: current, found: await find(tx, current.id) } : null;
    });

  server.get('/admin/extras', { preHandler: read }, async (request, reply) => {
    const list = await listOf(request, (tx, propertyId) =>
      tx.select().from(addons).where(eq(addons.propertyId, propertyId)).orderBy(asc(addons.id)),
    );
    if (!list) return send(reply, notFound(), 200);
    return extrasAnswer.parse({
      hotel: list.hotel,
      items: list.found.map((row) => ({ ...extraValues(row), id: row.id, version: row.rowVersion })),
    });
  });

  server.post('/admin/extras', { preHandler: change }, async (request, reply) => {
    const parsed = extraBody.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { property_id: propertyId, id, version, ...values } = parsed.data;
    if (id ? !version : !propertyId) return invalid(reply, [id ? 'version' : 'property_id']);
    const accountId = request.accountId as number;
    const result = await withAccount(pool, accountId, async (tx) => {
      const staff = request.staff as Staff;
      if (!id) {
        if (!(await namedHotel(tx, staff, propertyId as number))) return notFound();
        const made = { ...newExtra, ...values } as Extra;
        const [row] = await tx
          .insert(addons)
          .values({ ...extraColumns(made), accountId, propertyId: propertyId as number })
          .returning();
        const extra = row as ExtraRow;
        await recordChange(tx, request, { action: 'extra.added', subject: 'extra', id: extra.id }, {}, made);
        return { id: extra.id, version: extra.rowVersion };
      }
      const [row] = await tx.select().from(addons).where(eq(addons.id, id)).for('no key update');
      const extra = await visible(tx, staff, row);
      if (!extra) return notFound();
      if (extra.rowVersion !== version) return refuse(409, ERROR_CODES.versionConflict);
      const before = extraValues(extra);
      const after = { ...before, ...values } as Extra;
      await tx
        .update(addons)
        .set({ ...extraColumns(after), rowVersion: extra.rowVersion + 1 })
        .where(eq(addons.id, id));
      await recordChange(tx, request, { action: 'extra.changed', subject: 'extra', id }, before, after);
      return { id, version: extra.rowVersion + 1 };
    });
    return send(reply, result, id ? 200 : 201);
  });

  server.get('/admin/vouchers', { preHandler: read }, async (request, reply) => {
    const list = await listOf(request, (tx, propertyId) =>
      tx.select().from(promoCodes).where(eq(promoCodes.propertyId, propertyId)).orderBy(asc(promoCodes.id)),
    );
    if (!list) return send(reply, notFound(), 200);
    return vouchersAnswer.parse({
      hotel: list.hotel,
      items: list.found.map((row) => ({
        ...voucherValues(row),
        id: row.id,
        version: row.rowVersion,
        uses_count: row.usesCount,
      })),
    });
  });

  server.post('/admin/vouchers', { preHandler: change }, async (request, reply) => {
    const parsed = voucherBody.safeParse(request.body);
    if (!parsed.success) return invalid(reply, fieldsOf(parsed.error));
    const { property_id: propertyId, id, version, ...values } = parsed.data;
    if (id ? !version : !propertyId) return invalid(reply, [id ? 'version' : 'property_id']);
    const accountId = request.accountId as number;
    const result = await withAccount(pool, accountId, async (tx) => {
      const staff = request.staff as Staff;
      /** Each room of the voucher is a room of the hotel. */
      const roomsFit = async (hotelId: number, rooms: number[], kept: number[] = []) =>
        !rooms.length || (await hotelOfRooms(tx, staff, rooms, kept))?.id === hotelId;
      if (!id) {
        if (!(await namedHotel(tx, staff, propertyId as number))) return notFound();
        const made = { ...newVoucher, ...values } as Voucher;
        const faults = voucherFaults(made);
        if (faults.length) return refuse(400, ERROR_CODES.validationFailed, faults);
        if (!(await roomsFit(propertyId as number, made.room_ids))) return notFound();
        const [row] = await tx
          .insert(promoCodes)
          .values({ ...voucherColumns(made), accountId, propertyId: propertyId as number })
          .returning();
        const voucher = row as VoucherRow;
        await recordChange(tx, request, { action: 'voucher.added', subject: 'voucher', id: voucher.id }, {}, made);
        return { id: voucher.id, version: voucher.rowVersion };
      }
      // The lock waits for a booking that uses the voucher at the same moment, so the use count is right.
      const [row] = await tx.select().from(promoCodes).where(eq(promoCodes.id, id)).for('no key update');
      const voucher = await visible(tx, staff, row);
      if (!voucher) return notFound();
      if (voucher.rowVersion !== version) return refuse(409, ERROR_CODES.versionConflict);
      const before = voucherValues(voucher);
      const after = { ...before, ...values } as Voucher;
      // 6.7.5
      const frozen = ['code', 'discount_type', 'discount_value'] as const;
      if (voucher.usesCount > 0 && frozen.some((field) => after[field] !== before[field])) {
        return refuse(409, ERROR_CODES.voucherUsed);
      }
      const faults = voucherFaults(after);
      if (faults.length) return refuse(400, ERROR_CODES.validationFailed, faults);
      if (values.room_ids && !(await roomsFit(voucher.propertyId, after.room_ids, before.room_ids))) return notFound();
      await tx
        .update(promoCodes)
        .set({ ...voucherColumns(after), rowVersion: voucher.rowVersion + 1 })
        .where(eq(promoCodes.id, id));
      await recordChange(tx, request, { action: 'voucher.changed', subject: 'voucher', id }, before, after);
      return { id, version: voucher.rowVersion + 1 };
    }).catch((error: unknown): Refusal => {
      if ((error as { cause?: { code?: string } }).cause?.code !== '23505') throw error;
      return refuse(409, ERROR_CODES.codeInUse, ['code']);
    });
    return send(reply, result, id ? 200 : 201);
  });
}
