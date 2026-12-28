// Photos of a room type or a room (6.3) against a real database and real picture files.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import sharp from 'sharp';
import { startTestServer } from '../testing.ts';

/** A plain JPEG. `orientation` 6 means that the camera was turned. It also holds a text in its file data. */
const jpeg = (width: number, height: number, orientation = 1) =>
  sharp({ create: { width, height, channels: 3, background: '#336644' } })
    .withExif({ IFD0: { Copyright: 'invented place data' } })
    .withMetadata({ orientation })
    .jpeg()
    .toBuffer();

describe('photos', () => {
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let room: number;
  let type: number;
  let good: Buffer;

  before(async () => {
    app = await startTestServer();
    const [row] = await app.sql("SELECT id, unit_type_id FROM units WHERE code = 'V'");
    room = Number(row.id);
    type = Number(row.unit_type_id);
    // The seeded photo row has no file.
    await app.sql('DELETE FROM unit_photos');
    good = await jpeg(2000, 1200);
  });
  after(() => app.stop());

  const upload = (file: Buffer, values: Record<string, string> = {}, role: 'owner' | 'manager' = 'owner') => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ room_type_id: String(type), alt_text: 'Pool view', ...values })) {
      if (value) form.set(key, value);
    }
    form.set('file', new Blob([new Uint8Array(file)]), 'photo.jpg');
    return app.ask(role, 'POST', '/admin/photos', form);
  };
  const list = async () => (await app.ask('accountant', 'GET', `/admin/photos?room_type_id=${type}`)).json().items;
  const setupDone = async () =>
    (await app.ask('owner', 'GET', '/admin/setup')).json().items.find((step: { key: string }) => step.key === 'rooms')
      .done;

  it('T-133 6.3.1 to 6.3.3 refuses a small photo and a missing description, and keeps no file data', async () => {
    assert.equal(await setupDone(), false);
    assert.equal((await upload(await jpeg(900, 700))).json().code, 'IMAGE_TOO_SMALL');
    // Turned upright, this one is 1200 wide.
    assert.equal((await upload(await jpeg(2000, 1200, 6))).json().code, 'IMAGE_TOO_SMALL');
    assert.deepEqual((await upload(good, { alt_text: 'ab' })).json().details.fields, ['alt_text']);
    assert.deepEqual((await upload(good, { alt_text: '' })).json().details.fields, ['alt_text']);
    const made = await upload(await jpeg(1200, 2000, 6));
    assert.equal(made.statusCode, 201, made.body);
    assert.equal(made.json().url_400, `/api/admin/photos/${made.json().id}/400`);
    assert.equal(await setupDone(), true);

    for (const width of [400, 800, 1600]) {
      const copy = await app.ask('owner', 'GET', `/admin/photos/${made.json().id}/${width}`);
      assert.equal(copy.headers['content-type'], 'image/webp');
      const info = await sharp(copy.rawPayload).metadata();
      assert.equal(info.width, width);
      assert.equal(info.height, Math.round((width * 1200) / 2000));
      assert.equal(info.exif, undefined);
      assert.ok(!copy.rawPayload.includes('invented place data'));
    }
  });

  it('T-144 6.3.7 6.3.8 reads the content to find the type, also of a file with a .jpg name', async () => {
    const pdf = await upload(Buffer.from('%PDF-1.7 not a picture'));
    assert.equal(pdf.json().code, 'FILE_TYPE_NOT_ALLOWED');
    const svg = await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="10"/>'));
    assert.equal(svg.json().code, 'FILE_TYPE_NOT_ALLOWED');
    assert.equal((await upload(good.subarray(0, 100))).json().code, 'FILE_TYPE_NOT_ALLOWED');
    const large = await upload(Buffer.concat([good, Buffer.alloc(10 * 1024 * 1024)]));
    assert.ok(large.statusCode === 400 || large.statusCode === 413, large.body);
    const png = await sharp(good).png().toBuffer();
    assert.equal((await upload(png)).statusCode, 201);
    assert.equal((await upload(good, {}, 'manager')).statusCode, 201);
    assert.equal((await list()).length, 3);
  });

  it('T-144 6.3.5 6.3.6 changes the cover and the order, and the next photo takes the cover', async () => {
    const [first, second, third] = await list();
    assert.deepEqual([first.is_cover, second.is_cover], [true, false]);
    await app.ask('owner', 'PATCH', `/admin/photos/${third.id}`, { is_cover: true, alt_text: 'Bedroom' });
    let now = await list();
    assert.deepEqual(
      now.map((photo: { id: number }) => photo.id),
      [third.id, first.id, second.id],
    );
    assert.equal(now[0].alt_text, 'Bedroom');
    await app.ask('owner', 'PATCH', `/admin/photos/${third.id}`, { sort_order: 1 });
    assert.equal((await list())[0].id, first.id);
    assert.equal((await app.ask('owner', 'DELETE', `/admin/photos/${first.id}`)).statusCode, 200);
    now = await list();
    assert.deepEqual([now[0].id, now[0].is_cover, now.length], [third.id, true, 2]);
    assert.equal((await app.ask('owner', 'GET', `/admin/photos/${first.id}/400`)).statusCode, 404);
  });

  it('T-133 6.3.4 refuses a 31st photo', async () => {
    await app.sql(
      `INSERT INTO unit_photos (account_id, property_id, unit_id, position, alt_text, original_key, key_1600,
         key_800, key_400)
       SELECT account_id, property_id, id, n, 'Example', 'x', 'x', 'x', 'x'
       FROM units, generate_series(1, 30) n WHERE id = $1`,
      [room],
    );
    const more = await upload(good, { room_type_id: '', room_id: String(room) });
    assert.equal(more.statusCode, 409);
    assert.equal(more.json().code, 'TOO_MANY_PHOTOS');
    // A request names 1 room type or 1 room.
    assert.equal((await upload(good, { room_id: String(room) })).statusCode, 400);
  });

  it('26.1 24.2.4 lets only the owner and manager change photos, and no other business see them', async () => {
    const [mine] = await list();
    for (const role of ['reservations', 'accountant', 'marketing', 'housekeeping'] as const) {
      assert.equal((await app.ask(role, 'DELETE', `/admin/photos/${mine.id}`)).statusCode, 403, role);
      assert.equal((await app.ask(role, 'POST', '/admin/photos', new FormData())).statusCode, 403, role);
    }
    const [their] = await app.sql('SELECT id FROM unit_photos', [], app.b.accountId);
    const [theirRoom] = await app.sql("SELECT id FROM units WHERE code = 'V'", [], app.b.accountId);
    for (const [method, url] of [
      ['GET', `/admin/photos/${their.id}/400`],
      ['DELETE', `/admin/photos/${their.id}`],
      ['GET', `/admin/photos?room_id=${theirRoom.id}`],
    ] as const) {
      assert.equal((await app.ask('owner', method, url)).statusCode, 404, url);
    }
    assert.equal((await upload(good, { room_type_id: '', room_id: String(theirRoom.id) })).statusCode, 404);
  });

  it('only the photo upload reads a form', async () => {
    const form = new FormData();
    form.set('file', new Blob([new Uint8Array(100)]), 'x.jpg');
    assert.equal((await app.ask(null, 'POST', '/admin/auth/password-reset/request', form)).statusCode, 415);
    assert.equal((await app.ask(null, 'POST', '/admin/photos', form)).statusCode, 401);
  });
});
