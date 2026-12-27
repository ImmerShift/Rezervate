// Photos of a room type or a room (6.3): requests B44 to B47.
import { type Pool, type Transaction, unitPhotos, units, unitTypes, withAccount } from '@rezervate/db';
import type { FileStore } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { fieldsOf, recordChange } from '../hotel/shared.ts';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { PHOTO_MAX_BYTES, photoCopies } from './photo-image.ts';
import { visible } from './room-routes.ts';

const MOST_PHOTOS = 30;
const number = z.coerce.number().int().positive();
// The database refuses a zero character, so the check does too.
const altText = z
  .string()
  .trim()
  .min(3)
  .max(160)
  .refine((text) => !text.includes('\u0000'));

const owner = z
  .object({ room_type_id: number.optional(), room_id: number.optional() })
  .refine((of) => (of.room_type_id === undefined) !== (of.room_id === undefined), { path: ['room_id'] });
const upload = z.object({ alt_text: altText });
const change = z.object({
  alt_text: altText.optional(),
  is_cover: z.literal(true).optional(),
  sort_order: z.int().min(0).max(999).optional(),
});
const byId = z.object({ id: number });
const bySize = byId.extend({ size: z.enum(['400', '800', '1600']) });
const listAnswer = z.object({
  items: z.array(
    z.object({
      id: z.number(),
      url_400: z.string(),
      alt_text: z.string(),
      is_cover: z.boolean(),
      sort_order: z.number(),
    }),
  ),
});

type Owner = z.infer<typeof owner>;
type Photo = typeof unitPhotos.$inferSelect;

/**
 * The room type or room of the photos, when the person can see its hotel. The lock puts 2 uploads in a row,
 * so the limit of 30 holds.
 */
async function ownerOf(tx: Transaction, staff: Staff, of: Owner, lock = false) {
  const table = of.room_id === undefined ? unitTypes : units;
  const query = tx
    .select({ propertyId: table.propertyId })
    .from(table)
    .where(eq(table.id, (of.room_id ?? of.room_type_id) as number));
  const [row] = await (lock ? query.for('no key update') : query);
  return visible(tx, staff, row);
}

/** The photos in their order. The first is the cover (6.3.5). */
const photosOf = (tx: Transaction, of: Owner) =>
  tx
    .select()
    .from(unitPhotos)
    .where(
      of.room_id === undefined
        ? eq(unitPhotos.unitTypeId, of.room_type_id as number)
        : eq(unitPhotos.unitId, of.room_id),
    )
    .orderBy(asc(unitPhotos.position), asc(unitPhotos.id));

const ownerColumns = (photo: Photo): Owner =>
  photo.unitId === null ? { room_type_id: photo.unitTypeId as number } : { room_id: photo.unitId };

const keysOf = (photo: Photo) => [photo.originalKey, photo.key1600, photo.key800, photo.key400];

interface Deps {
  pool: Pool;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
  files: FileStore;
}

export function unitPhotoRoutes(server: FastifyInstance, { pool, hotel, now, files }: Deps) {
  const read = [hotel, requireStaff(pool, 'readRooms', now)];
  const write = [hotel, requireStaff(pool, 'changeRooms', now)];

  // The form is read whole, so its limit is just above the limit of 1 photo.
  // Its own scope, so no other request accepts a form. The hooks run before the body is read, so a person
  // who is not signed in cannot make the server hold 10 MB.
  server.register(async (forms) => {
    forms.addContentTypeParser(
      'multipart/form-data',
      { parseAs: 'buffer', bodyLimit: PHOTO_MAX_BYTES + 64 * 1024 },
      (_request, body, done) => done(null, body),
    );
    forms.post('/admin/photos', { onRequest: write }, receivePhoto);
  });

  async function receivePhoto(request: FastifyRequest, reply: FastifyReply) {
    const invalid = (fields: string[]) =>
      reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields } });
    const form = await new Response(request.body as Buffer<ArrayBuffer>, {
      headers: { 'content-type': request.headers['content-type'] ?? '' },
    })
      .formData()
      .catch(() => null);
    if (!form) return invalid(['file']);
    const fields = Object.fromEntries([...form].filter(([, value]) => typeof value === 'string'));
    const of = owner.safeParse(fields);
    if (!of.success) return invalid(fieldsOf(of.error));
    const text = upload.safeParse(fields);
    if (!text.success) return invalid(fieldsOf(text.error));
    const file = form.get('file');
    if (!(file instanceof Blob)) return invalid(['file']);

    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const notFound = () => reply.code(404).send({ code: ERROR_CODES.notFound });
    const tooMany = () => reply.code(409).send({ code: ERROR_CODES.tooManyPhotos });
    // Checked before the work on the picture, and again when the row is written.
    const first = await withAccount(pool, accountId, async (tx) =>
      (await ownerOf(tx, staff, of.data)) ? (await photosOf(tx, of.data)).length : null,
    );
    if (first === null) return notFound();
    if (first >= MOST_PHOTOS) return tooMany();

    const original = Buffer.from(await file.arrayBuffer());
    const made = await photoCopies(original);
    if ('code' in made) return reply.code(400).send({ code: made.code });
    // Files are written outside the transaction (25.1.3).
    const keys: string[] = [];
    const removeFiles = async () => {
      for (const key of keys) await files.remove(accountId, key);
    };
    const written = async () => {
      for (const content of [original, ...made.copies]) keys.push(await files.put(accountId, content));
      const [originalKey, key1600, key800, key400] = keys as [string, string, string, string];
      return withAccount(pool, accountId, async (tx) => {
        const found = await ownerOf(tx, staff, of.data, true);
        if (!found) return 'gone' as const;
        const photos = await photosOf(tx, of.data);
        if (photos.length >= MOST_PHOTOS) return 'full' as const;
        const [row] = await tx
          .insert(unitPhotos)
          .values({
            accountId,
            propertyId: found.propertyId,
            unitTypeId: of.data.room_type_id,
            unitId: of.data.room_id,
            position: (photos.at(-1)?.position ?? -1) + 1,
            altText: text.data.alt_text,
            originalKey,
            key1600,
            key800,
            key400,
          })
          .returning({ id: unitPhotos.id });
        const id = (row as { id: number }).id;
        await recordChange(tx, request, { action: 'photo.added', subject: 'photo', id }, {}, of.data);
        return { id, url_400: `/admin/photos/${id}/400` };
      });
    };
    // A failed write leaves no file behind.
    const result = await written().catch(async (error: unknown) => {
      await removeFiles();
      throw error;
    });
    if (typeof result === 'string') {
      await removeFiles();
      return result === 'full' ? tooMany() : notFound();
    }
    return reply.code(201).send(result);
  }

  server.get('/admin/photos', { preHandler: read }, async (request, reply) => {
    const of = owner.safeParse(request.query);
    if (!of.success) {
      return reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields: fieldsOf(of.error) } });
    }
    const photos = await withAccount(pool, request.accountId as number, async (tx) =>
      (await ownerOf(tx, request.staff as Staff, of.data)) ? photosOf(tx, of.data) : null,
    );
    if (!photos) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return listAnswer.parse({
      items: photos.map((photo, index) => ({
        id: photo.id,
        url_400: `/admin/photos/${photo.id}/400`,
        alt_text: photo.altText,
        is_cover: index === 0,
        sort_order: index,
      })),
    });
  });

  /** The photo with this number, when the person can see its hotel. */
  const photoOf = async (tx: Transaction, staff: Staff, id: number) => {
    const [row] = await tx.select().from(unitPhotos).where(eq(unitPhotos.id, id));
    return visible(tx, staff, row);
  };

  server.get('/admin/photos/:id/:size', { preHandler: read }, async (request, reply) => {
    const parsed = bySize.safeParse(request.params);
    if (!parsed.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const accountId = request.accountId as number;
    const photo = await withAccount(pool, accountId, (tx) => photoOf(tx, request.staff as Staff, parsed.data.id));
    const key = photo && { '400': photo.key400, '800': photo.key800, '1600': photo.key1600 }[parsed.data.size];
    const content = key ? await files.get(accountId, key) : null;
    if (!content) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return (
      reply
        .header('content-type', 'image/webp')
        .header('x-content-type-options', 'nosniff')
        // No copy stays in the browser: the next person on a shared computer must sign in.
        .header('cache-control', 'no-store')
        .send(content)
    );
  });

  server.patch('/admin/photos/:id', { preHandler: write }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const parsed = change.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields: fieldsOf(parsed.error) } });
    }
    const { alt_text: alt, is_cover: cover, sort_order: order } = parsed.data;
    const saved = await withAccount(pool, request.accountId as number, async (tx) => {
      const staff = request.staff as Staff;
      const photo = await photoOf(tx, staff, id);
      if (!photo) return false;
      const of = ownerColumns(photo);
      await ownerOf(tx, staff, of, true);
      const what = { action: 'photo.changed', subject: 'photo', id } as const;
      await recordChange(
        tx,
        request,
        what,
        { alt_text: photo.altText, sort_order: photo.position },
        { alt_text: alt ?? photo.altText, sort_order: cover ? 0 : (order ?? photo.position) },
      );
      if (alt) await tx.update(unitPhotos).set({ altText: alt }).where(eq(unitPhotos.id, id));
      const place = cover ? 0 : order;
      if (place !== undefined) {
        const others = (await photosOf(tx, of)).filter((other) => other.id !== id);
        others.splice(place, 0, photo);
        for (const [position, other] of others.entries()) {
          await tx.update(unitPhotos).set({ position }).where(eq(unitPhotos.id, other.id));
        }
      }
      return true;
    });
    if (!saved) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return { saved: true };
  });

  server.delete('/admin/photos/:id', { preHandler: write }, async (request, reply) => {
    const { id } = byId.parse(request.params);
    const accountId = request.accountId as number;
    const removed = await withAccount(pool, accountId, async (tx) => {
      const photo = await photoOf(tx, request.staff as Staff, id);
      if (!photo) return null;
      await tx.delete(unitPhotos).where(and(eq(unitPhotos.id, id), eq(unitPhotos.accountId, accountId)));
      await recordChange(tx, request, { action: 'photo.removed', subject: 'photo', id }, ownerColumns(photo), {
        room_id: null,
        room_type_id: null,
      });
      return photo;
    });
    if (!removed) return reply.code(404).send({ code: ERROR_CODES.notFound });
    for (const key of keysOf(removed)) await files.remove(accountId, key);
    return { deleted: true };
  });
}
