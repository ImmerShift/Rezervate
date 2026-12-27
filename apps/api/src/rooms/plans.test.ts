// Rate plans, cancel rules and house rules (6.6) against a real database.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startTestServer } from '../testing.ts';

describe('rate plans and rules', () => {
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let room: number;

  before(async () => {
    app = await startTestServer();
    const [row] = await app.sql("SELECT id, property_id FROM units WHERE code = 'V'");
    room = Number(row.id);
    hotel = Number(row.property_id);
    // The test business starts with 1 rule, 1 plan and 1 version of the house rules.
    await app.sql('DELETE FROM unit_rate_plans');
  });
  after(() => app.stop());

  const rule = (values: object) =>
    app.ask('owner', 'POST', '/admin/policies', {
      property_id: hotel,
      code: 'FLEX',
      name: 'Flexible',
      preset: 'flexible',
      windows: [{ days_before: 14, refund_percent: 100 }],
      deposit_percent: 30,
      balance_due_days: 14,
      description: 'Full refund until 14 days before arrival.',
      ...values,
    });
  const step = (days_before: number, refund_percent: number) => ({ days_before, refund_percent });
  const setup = async () => {
    const list = (await app.ask('manager', 'GET', '/admin/setup')).json();
    return Object.fromEntries(list.items.map((item: { key: string; done: boolean }) => [item.key, item.done]));
  };

  it('T-140 6.6.4 to 6.6.6 saves a cancel rule and refuses steps that do not agree', async () => {
    const made = await rule({});
    assert.equal(made.statusCode, 201, made.body);
    for (const windows of [[step(7, 50), step(7, 50)], [step(14, 50), step(3, 80)], [step(366, 50)], [step(3, 101)]]) {
      const refused = await rule({ code: 'OTHER', windows });
      assert.equal(refused.statusCode, 400, refused.body);
      assert.deepEqual(refused.json().details.fields, ['windows']);
    }
    assert.equal((await rule({})).json().code, 'CODE_IN_USE');
    assert.deepEqual((await rule({ code: 'PAY', deposit_percent: 101 })).json().details.fields, ['deposit_percent']);

    const path = `/admin/policies/${made.json().id}`;
    const rises = await app.ask('owner', 'PATCH', path, { version: 1, windows: [step(14, 40), step(7, 50)] });
    assert.equal(rises.statusCode, 400);
    const saved = await app.ask('owner', 'PATCH', path, { version: 1, deposit_percent: 0 });
    assert.deepEqual(saved.json(), { version: 2 });
    const late = await app.ask('owner', 'PATCH', path, { version: 1, deposit_percent: 10 });
    assert.equal(late.json().code, 'VERSION_CONFLICT');
  });

  it('T-139 6.6.1 to 6.6.3 refuses 250 percent and saves 200 percent with a minimum of 2 nights', async () => {
    const [policy] = await app.sql("SELECT id FROM policies WHERE code = 'FLEX'");
    const plan = {
      code: 'BAR',
      name: 'Best price',
      policy_id: Number(policy.id),
      derivation_type: 'percent',
      derivation_value: 250,
      room_ids: [room],
    };
    const refused = await app.ask('owner', 'POST', '/admin/rate-plans', plan);
    assert.deepEqual(refused.json().details.fields, ['derivation_value']);
    assert.equal((await setup()).rates, false);
    const made = await app.ask('owner', 'POST', '/admin/rate-plans', {
      ...plan,
      derivation_value: 200,
      min_nights: 2,
    });
    assert.equal(made.statusCode, 201, made.body);
    for (const wrong of [
      { room_ids: [] },
      { max_nights: 1, min_nights: 2 },
      { stay_from: '2027-03-02', stay_until: '2027-03-01' },
    ]) {
      const answer = await app.ask('owner', 'POST', '/admin/rate-plans', { ...plan, code: 'X2', ...wrong });
      assert.equal(answer.statusCode, 400, JSON.stringify(wrong));
    }

    // T-149 6.6.10: a plan that is switched off no longer counts for the sale.
    const path = `/admin/rate-plans/${made.json().id}`;
    const stopped = await app.ask('owner', 'PATCH', path, { version: 1, is_active: false });
    assert.deepEqual(stopped.json(), { version: 2 });
    const list = (await app.ask('marketing', 'GET', '/admin/rate-plans')).json();
    const mine = list.items.find((item: { id: number }) => item.id === made.json().id);
    assert.deepEqual([mine.is_active, mine.min_nights, mine.room_ids], [false, 2, [room]]);
  });

  it('7.1 the rates step is done when each room on sale has a public rate plan', async () => {
    const [policy] = await app.sql("SELECT id FROM policies WHERE code = 'FLEX'");
    const rooms = await app.sql('SELECT id FROM units WHERE is_active AND bookable_online');
    const made = await app.ask('owner', 'POST', '/admin/rate-plans', {
      code: 'ALL',
      name: 'All rooms',
      policy_id: Number(policy.id),
      derivation_type: 'none',
      room_ids: rooms.map((row) => Number(row.id)),
    });
    assert.equal(made.statusCode, 201, made.body);
    const done = await setup();
    assert.deepEqual([done.rates, done.cancel_rule, done.house_rules], [true, true, true]);
  });

  it('T-141 6.6.9 a save of the house rules makes a new version and keeps the earlier one', async () => {
    const read = async () => (await app.ask('reservations', 'GET', '/admin/house-rules')).json();
    const current = await read();
    assert.equal(current.version, 1);
    const body = { property_id: hotel, version: 1, content: 'Quiet from 22:00 to 07:00.' };
    assert.deepEqual((await app.ask('manager', 'PUT', '/admin/house-rules', body)).json(), { version: 2 });
    assert.equal((await app.ask('owner', 'PUT', '/admin/house-rules', body)).json().code, 'VERSION_CONFLICT');
    assert.equal((await read()).content, body.content);
    const [first] = await app.sql('SELECT content FROM house_rules WHERE version = 1');
    assert.equal(first.content, 'Example rules');
  });

  it('26.1 24.2.4 only the owner and manager change them, and nothing of a different business', async () => {
    for (const role of ['reservations', 'accountant', 'marketing'] as const) {
      for (const [method, url] of [
        ['POST', '/admin/policies'],
        ['PATCH', '/admin/policies/1'],
        ['POST', '/admin/rate-plans'],
        ['PATCH', '/admin/rate-plans/1'],
        ['PUT', '/admin/house-rules'],
      ] as const) {
        assert.equal((await app.ask(role, method, url, {})).statusCode, 403, `${role} ${method} ${url}`);
      }
    }
    const [theirs] = await app.sql(
      'SELECT p.id, p.property_id, u.id AS room FROM policies p, units u LIMIT 1',
      [],
      app.b.accountId,
    );
    const [mine] = await app.sql("SELECT id FROM policies WHERE code = 'FLEX'");
    const plan = { code: 'NEW', name: 'New plan', derivation_type: 'none' };
    for (const body of [
      { ...plan, policy_id: Number(theirs.id), room_ids: [room] },
      { ...plan, policy_id: Number(mine.id), room_ids: [Number(theirs.room)] },
    ]) {
      assert.equal((await app.ask('owner', 'POST', '/admin/rate-plans', body)).statusCode, 404);
    }
    const other = await app.ask('owner', 'PATCH', `/admin/policies/${theirs.id}`, { version: 1, name: 'Changed' });
    assert.equal(other.statusCode, 404);
    assert.equal((await rule({ property_id: Number(theirs.property_id), code: 'NEW' })).statusCode, 404);
    const rules = { property_id: Number(theirs.property_id), version: 1, content: 'Changed rules text.' };
    assert.equal((await app.ask('owner', 'PUT', '/admin/house-rules', rules)).statusCode, 404);
  });
});
