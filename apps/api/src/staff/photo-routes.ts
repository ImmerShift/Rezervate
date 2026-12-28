// The profile picture of a staff member. Each person sets their own.
import { type Pool, type Transaction, userPhotos, users, withAccount } from '@rezervate/db';
import { canHelp, type Role } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import sharp from 'sharp';
import * as z from 'zod';
import { record } from './finish-sign-in.ts';
import { requireStaff, type Staff } from './require-staff.ts';

const MAX_BYTES = 100_000;
const MAX_SIDE = 512;
const putBody = z.object({ image: z.base64().min(4).max(140_000) });
const userId = z.object({ id: z.coerce.number().int().positive() });

/** Checks a small JPEG and re-encodes it without camera metadata such as GPS location. */
async function cleanStaffJpeg(bytes: Buffer): Promise<Buffer | null> {
  if (bytes.length < 4 || bytes.length > MAX_BYTES) return null;
  if (!bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return null;
  try {
    const picture = sharp(bytes, { limitInputPixels: MAX_SIDE * MAX_SIDE });
    const { format, width = 0, height = 0 } = await picture.metadata();
    if (format !== 'jpeg' || width <= 0 || width > MAX_SIDE || height <= 0 || height > MAX_SIDE) return null;
    const cleaned = await picture.rotate().jpeg({ quality: 85 }).toBuffer();
    return cleaned.length <= MAX_BYTES ? cleaned : null;
  } catch {
    return null;
  }
}

/** For each person with a picture: a number that changes with the picture, so a screen loads the new one. */
export async function photoVersions(tx: Transaction) {
  const rows = await tx.select({ userId: userPhotos.userId, updatedAt: userPhotos.updatedAt }).from(userPhotos);
  return new Map(rows.map((row) => [row.userId, row.updatedAt.getTime()]));
}

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function photoRoutes(server: FastifyInstance, { pool, hotel, now }: Deps) {
  const signedIn = [hotel, requireStaff(pool, 'changeOwnAccount', now)];

  /** The person whose picture a request names: the signed in person, or a person that this one may help. */
  async function target(tx: Transaction, staff: Staff, id: number) {
    if (id === staff.userId) return true;
    const [user] = await tx.select().from(users).where(eq(users.id, id));
    return Boolean(
      user &&
        canHelp(
          { role: staff.role, hotels: staff.propertyScope },
          { role: user.role as Role, hotels: user.propertyScope },
        ),
    );
  }

  const paths = ['/admin/me/photo', '/admin/users/:id/photo'];
  const person = (params: unknown, staff: Staff) => userId.partial().parse(params).id ?? staff.userId;

  for (const path of paths) {
    server.put(path, { preHandler: signedIn }, async (request, reply) => {
      const accountId = request.accountId as number;
      const staff = request.staff as Staff;
      const id = person(request.params, staff);
      const raw = Buffer.from(putBody.parse(request.body).image, 'base64');
      const image = await cleanStaffJpeg(raw);
      if (!image) return reply.code(400).send({ code: ERROR_CODES.validationFailed });
      const saved = await withAccount(pool, accountId, async (tx) => {
        if (!(await target(tx, staff, id))) return false;
        const row = { image, updatedAt: now() };
        await tx
          .insert(userPhotos)
          .values({ userId: id, accountId, ...row })
          .onConflictDoUpdate({ target: userPhotos.userId, set: row });
        await record(tx, request, staff.userId, 'staff.photo_changed', id);
        return true;
      });
      if (!saved) return reply.code(403).send({ code: ERROR_CODES.forbidden });
      return reply.send({ saved: true });
    });

    server.delete(path, { preHandler: signedIn }, async (request, reply) => {
      const staff = request.staff as Staff;
      const id = person(request.params, staff);
      const allowed = await withAccount(pool, request.accountId as number, async (tx) => {
        if (!(await target(tx, staff, id))) return false;
        const removed = await tx.delete(userPhotos).where(eq(userPhotos.userId, id)).returning();
        if (removed.length) await record(tx, request, staff.userId, 'staff.photo_removed', id);
        return true;
      });
      if (!allowed) return reply.code(403).send({ code: ERROR_CODES.forbidden });
      return reply.send({ saved: true });
    });
  }

  // A person sees their own picture. The owner and the managers see the pictures of the people they help.
  server.get('/admin/users/:id/photo', { preHandler: signedIn }, async (request, reply) => {
    const staff = request.staff as Staff;
    const { id } = userId.parse(request.params);
    const photo = await withAccount(pool, request.accountId as number, async (tx) => {
      if (!(await target(tx, staff, id))) return 'refused';
      const [row] = await tx.select({ image: userPhotos.image }).from(userPhotos).where(eq(userPhotos.userId, id));
      return row;
    });
    if (photo === 'refused') return reply.code(403).send({ code: ERROR_CODES.forbidden });
    if (!photo) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return reply
      .header('content-type', 'image/jpeg')
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'private, max-age=3600')
      .send(photo.image);
  });
}
