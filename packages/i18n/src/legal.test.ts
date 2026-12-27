import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standardText } from './legal.ts';

test('24.1.8 each standard text fills every value in both languages', () => {
  const values = {
    hotel: 'Hotel One',
    address: 'Jalan Raya 1',
    contact: 'a@b.test',
    arrival: '15:00',
    departure: '10:00',
    idDays: 30,
    months: 60,
  };
  for (const language of ['en', 'id'] as const) {
    for (const kind of ['terms', 'refund', 'privacy'] as const) {
      const text = standardText(kind, language, values);
      assert.ok(text.includes('Hotel One'), `${language} ${kind}`);
      assert.doesNotMatch(text, /\{\w+\}|[\u2013\u2014]/, `${language} ${kind}`);
    }
    assert.match(standardText('privacy', language, values), /60 .*[\s\S]*30 /);
  }
});
