// The data processing terms between a hotel and Rezervate (24.1): requests V01 and V02.
import { type Pool, type Transaction, termsAcceptances, users, withAccount } from '@rezervate/db';
import { DATA_TERMS_VERSION, dataTerms, dataTermsText, LANGUAGES } from '@rezervate/i18n';
import { desc, eq } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { record } from '../staff/finish-sign-in.ts';
import { requireStaff, type Staff } from '../staff/require-staff.ts';

const query = z.object({ locale: z.enum(LANGUAGES).default('en') });
const acceptBody = z.object({
  // Only the version that the owner read. A newer one must show first.
  version: z.literal(DATA_TERMS_VERSION),
  locale: z.enum(LANGUAGES),
});

const answer = z.object({
  version: z.string(),
  text: z.string(),
  companies: z.array(z.object({ name: z.string(), data: z.string(), reason: z.string() })),
  accepted_now: z.boolean(),
  accepted: z.array(z.object({ version: z.string(), person: z.string(), at: z.date(), text: z.string() })),
});

/** True when an owner accepted the version that applies now. */
export async function termsAccepted(tx: Transaction) {
  const [row] = await tx
    .select({ id: termsAcceptances.id })
    .from(termsAcceptances)
    .where(eq(termsAcceptances.version, DATA_TERMS_VERSION));
  return Boolean(row);
}

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function termsRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const owner = [hotel, requireStaff(pool, 'manageStaff', now)];

  server.get('/admin/data-terms', { preHandler: owner }, async (request) => {
    const { locale } = query.parse(request.query);
    const accepted = await withAccount(pool, request.accountId as number, (tx) =>
      tx
        .select({
          version: termsAcceptances.version,
          person: users.name,
          at: termsAcceptances.acceptedAt,
          text: termsAcceptances.body,
        })
        .from(termsAcceptances)
        .innerJoin(users, eq(users.id, termsAcceptances.acceptedBy))
        .orderBy(desc(termsAcceptances.id)),
    );
    const { terms, companies } = dataTerms(locale);
    return answer.parse({
      version: DATA_TERMS_VERSION,
      text: terms,
      companies,
      accepted_now: accepted.some((row) => row.version === DATA_TERMS_VERSION),
      accepted,
    });
  });

  server.post('/admin/data-terms/accept', { preHandler: owner }, async (request) => {
    const { locale } = acceptBody.parse(request.body);
    const { userId } = request.staff as Staff;
    await withAccount(pool, request.accountId as number, async (tx) => {
      const made = await tx
        .insert(termsAcceptances)
        .values({
          accountId: request.accountId as number,
          version: DATA_TERMS_VERSION,
          acceptedBy: userId,
          acceptedAt: now(),
          body: dataTermsText(locale),
        })
        // The first acceptance stays. A second press changes nothing.
        .onConflictDoNothing()
        .returning({ id: termsAcceptances.id });
      if (made[0]) await record(tx, request, userId, 'terms.accepted', made[0].id, 'terms');
    });
    return { status: 'accepted' };
  });
}
