// The booking terms, refund policy and privacy notice that an owner writes (7.5.7, 7.5.13): request B136.
import { guestTexts, type Pool, properties, type Transaction, withAccount } from '@rezervate/db';
import { canSeeHotel, TEXT_KINDS } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { desc, eq } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { currentHotel, recordChange } from './shared.ts';

const params = z.object({ kind: z.enum(TEXT_KINDS) });
const body = z.object({
  property_id: z.int().positive(),
  /** Empty returns to the standard text. */
  body: z.string().trim().max(20_000),
});

const own = z.object({ body: z.string(), version: z.number() });
const answer = z.object({
  hotel: z.object({ id: z.number(), name: z.string(), slug: z.string() }),
  texts: z.object({ terms: own, refund: own, privacy: own }),
});

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

/** The newest version of each text of a hotel. A hotel without a row has version 0 and an empty text. */
export async function latestTexts(tx: Transaction, propertyId: number) {
  // 1 row for each kind, so old versions of 20,000 characters are not read on each guest page.
  const rows = await tx
    .selectDistinctOn([guestTexts.kind])
    .from(guestTexts)
    .where(eq(guestTexts.propertyId, propertyId))
    .orderBy(guestTexts.kind, desc(guestTexts.version));
  const of = (kind: string) => {
    const row = rows.find((found) => found.kind === kind);
    return { body: row?.body ?? '', version: row?.version ?? 0 };
  };
  return { terms: of('terms'), refund: of('refund'), privacy: of('privacy') };
}

export function textRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const owner = [hotel, requireStaff(pool, 'manageStaff', now)];

  server.get('/admin/settings/guest-texts', { preHandler: owner }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      return current ? { hotel: current, texts: await latestTexts(tx, current.id) } : null;
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return answer.parse(found);
  });

  server.put('/admin/settings/guest-texts/:kind', { preHandler: owner }, async (request, reply) => {
    const { kind } = params.parse(request.params);
    const sent = body.parse(request.body);
    const version = await withAccount(pool, request.accountId as number, async (tx) => {
      // 1 save at a time, so 2 saves never get the same version number.
      const [found] = await tx.select().from(properties).where(eq(properties.id, sent.property_id)).for('update');
      if (!found || !canSeeHotel((request.staff as Staff).propertyScope, found.id)) return null;
      const before = (await latestTexts(tx, found.id))[kind];
      if (before.body === sent.body) return before.version;
      const next = before.version + 1;
      await tx.insert(guestTexts).values({
        accountId: request.accountId as number,
        propertyId: found.id,
        kind,
        version: next,
        body: sent.body,
        createdAt: now(),
      });
      const action = { action: 'text.changed', subject: 'property', id: found.id } as const;
      // The record names the versions. The table keeps the full texts.
      await recordChange(tx, request, action, { [kind]: before.version }, { [kind]: next });
      return next;
    });
    if (version === null) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return { version };
  });
}
