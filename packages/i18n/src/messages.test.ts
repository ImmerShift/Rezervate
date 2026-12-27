import assert from 'node:assert/strict';
import { test } from 'node:test';
import { en } from './en.ts';
import { id } from './id.ts';
import { fill, messages, toLanguage, withFallback } from './messages.ts';

/** Every word as "path = text". */
function flat(words: object, path = ''): Map<string, string> {
  const found = new Map<string, string>();
  for (const [key, value] of Object.entries(words)) {
    if (typeof value === 'string') found.set(`${path}${key}`, value);
    else for (const [inner, text] of flat(value as object, `${path}${key}.`)) found.set(inner, text);
  }
  return found;
}

const places = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

test('Indonesian has every English word and the same places to fill (34.4.14)', () => {
  const english = flat(en);
  const indonesian = flat(id);
  assert.deepEqual([...indonesian.keys()].sort(), [...english.keys()].sort());
  for (const [key, text] of english) {
    assert.notEqual(indonesian.get(key)?.trim(), '', key);
    assert.deepEqual(places(indonesian.get(key) ?? ''), places(text), key);
  }
});

test('a word with no translation shows in English (34.4.17)', () => {
  const merged = withFallback({ a: 'One', b: { c: 'Two', d: 'Three' } }, { b: { c: 'Dua', d: ' ' } });
  assert.deepEqual(merged, { a: 'One', b: { c: 'Dua', d: 'Three' } });
});

test('an unknown language gives English (34.4.18)', () => {
  assert.equal(toLanguage(undefined), 'en');
  assert.equal(toLanguage('fr'), 'en');
  assert.equal(toLanguage('id'), 'id');
  assert.equal(messages(toLanguage('xx')).menuItems.bookings, 'Bookings');
  assert.equal(messages('id').menuItems.bookings, 'Reservasi');
});

test('fills the places of a text', () => {
  assert.equal(fill('open alerts: {count}', { count: 3 }), 'open alerts: 3');
  assert.equal(fill('{missing}', {}), '{missing}');
});
