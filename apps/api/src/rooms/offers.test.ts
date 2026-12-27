// Extras and vouchers (6.7) against a real database.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startTestServer } from '../testing.ts';

describe('extras and vouchers', () => {
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let room: number;

  before(async () => {
    app = await startTestServer();
    const [row] = await app.sql("SELECT id, property_id FROM units WHERE code = 'V'");
    room = Number(row.id);
    hotel = Number(row.property_id);
  });
  after(() => app.stop());

  const voucher = (values: object, role: 'owner' | 'marketing' = 'marketing') =>
    app.ask(role, 'POST', '/admin/vouchers', {
      property_id: hotel,
      code: 'summer10',
      discount_type: 'percent',
      discount_value: 10,
      ...values,
    });
  const listed = async (path: string) => (await app.ask('reservations', 'GET', path)).json().items;

  it('T-142 6.7.4 to 6.7.6 marketing saves 15 percent, not 85, and a used code does not change', async () => {
    const tooMuch = await voucher({ discount_value: 85 });
    assert.equal(tooMuch.statusCode, 400);
    assert.deepEqual(tooMuch.json().details.fields, ['discount_value']);
    const made = await voucher({ discount_value: 15 });
    assert.equal(made.statusCode, 201, made.body);
    const { id } = made.json();

    await app.sql('UPDATE promo_codes SET uses_count = 1 WHERE id = $1', [id]);
    for (const change of [
      { code: 'winter10' },
      { discount_value: 20 },
      { discount_type: 'fixed_idr', discount_value: 50_000 },
    ]) {
      const refused = await voucher({ id, version: 1, discount_value: 15, ...change });
      assert.equal(refused.json().code, 'VOUCHER_USED', refused.body);
    }
    // The limits of a used voucher can change.
    const limits = await voucher({ id, version: 1, discount_value: 15, max_uses: 5 });
    assert.deepEqual(limits.json(), { id, version: 2 });
    assert.equal((await voucher({ id, version: 1, discount_value: 15 })).json().code, 'VERSION_CONFLICT');
  });

  it('T-149 6.7.7 6.7.8 saves the code in capitals, refuses it 2 times and stops the voucher', async () => {
    const [saved] = (await listed('/admin/vouchers')).filter((row: { code: string }) => row.code === 'SUMMER10');
    assert.equal(saved.uses_count, 1);
    assert.equal((await voucher({ code: 'Summer10' })).json().code, 'CODE_IN_USE');
    for (const code of ['ab', 'a b c', 'x'.repeat(41)]) {
      assert.deepEqual((await voucher({ code })).json().details.fields, ['code'], code);
    }
    const stopped = await voucher({ id: saved.id, version: saved.version, discount_value: 15, is_active: false });
    assert.equal(stopped.statusCode, 200, stopped.body);
    // A later change that does not name the switch keeps the voucher stopped.
    await voucher({ id: saved.id, version: saved.version + 1, discount_value: 15, max_uses: 9 });
    const after = (await listed('/admin/vouchers')).find((row: { id: number }) => row.id === saved.id);
    assert.deepEqual([after.is_active, after.max_uses], [false, 9]);
  });

  it('6.7.2 6.7.3 refuses dates and rooms that do not agree', async () => {
    const dates = await voucher({ code: 'DATES', valid_from: '2027-02-02', valid_until: '2027-02-01' });
    assert.deepEqual(dates.json().details.fields, ['valid_until']);
    const small = await voucher({ code: 'SMALL', discount_type: 'fixed_idr', discount_value: 999 });
    assert.deepEqual(small.json().details.fields, ['discount_value']);
    assert.equal((await voucher({ code: 'NOROOM', room_ids: [999_999] })).statusCode, 404);
    const made = await voucher({ code: 'VILLA', room_ids: [room], stay_from: '2027-01-01', stay_until: '2027-01-31' });
    assert.equal(made.statusCode, 201, made.body);
  });

  it('6.7.1 saves an extra with a price per stay, night or guest', async () => {
    const extra = { property_id: hotel, name: 'Airport pickup', pricing_mode: 'per_stay', price_idr: 350_000 };
    const made = await app.ask('marketing', 'POST', '/admin/extras', extra);
    assert.equal(made.statusCode, 201, made.body);
    const { id } = made.json();
    const changed = await app.ask('owner', 'POST', '/admin/extras', { ...extra, id, version: 1, price_idr: 400_000 });
    assert.deepEqual(changed.json(), { id, version: 2 });
    const row = (await listed('/admin/extras')).find((item: { id: number }) => item.id === id);
    assert.deepEqual([row.price_idr, row.max_quantity, row.is_public, row.is_active], [400_000, 10, true, true]);
    for (const wrong of [
      { price_idr: 100_000_001 },
      { price_idr: 1.5 },
      { max_quantity: 100 },
      { pricing_mode: 'x' },
    ]) {
      const refused = await app.ask('owner', 'POST', '/admin/extras', { ...extra, ...wrong });
      assert.equal(refused.statusCode, 400, refused.body);
    }
  });

  it('26.1 the front desk reads, and it changes nothing. The accountant does not read', async () => {
    for (const role of ['reservations', 'accountant', 'housekeeping'] as const) {
      const refused = await app.ask(role, 'POST', '/admin/extras', {});
      assert.equal(refused.statusCode, 403, role);
    }
    assert.equal((await app.ask('accountant', 'GET', '/admin/vouchers')).statusCode, 403);
    assert.equal((await app.ask('accountant', 'GET', '/admin/extras')).statusCode, 403);
  });

  it('2.1 does not change the voucher of a different business', async () => {
    const [foreign] = await app.sql("SELECT id FROM promo_codes WHERE code = 'EXAMPLE'", [], app.b.accountId);
    const refused = await voucher({ id: Number(foreign.id), version: 1 }, 'owner');
    assert.equal(refused.statusCode, 404, refused.body);
  });
});
