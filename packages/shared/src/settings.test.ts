import assert from 'node:assert/strict';
import { test } from 'node:test';
import { databaseUrl, readSettings, redisUrl, SettingsError } from './settings.ts';

const shape = { DATABASE_URL: databaseUrl, REDIS_URL: redisUrl };

test('returns the values when all settings are present', () => {
  const env = { DATABASE_URL: 'postgres://u:p@127.0.0.1:5432/d', REDIS_URL: 'redis://127.0.0.1:6379' };
  assert.deepEqual(readSettings(shape, env), env);
});

test('names each missing setting, also when the value is empty', () => {
  assert.throws(
    () => readSettings(shape, { DATABASE_URL: '' }),
    (error) => {
      assert.ok(error instanceof SettingsError);
      assert.deepEqual(error.names, ['DATABASE_URL', 'REDIS_URL']);
      assert.match(error.message, /DATABASE_URL is missing/);
      return true;
    },
  );
});

test('does not show a wrong value in the message', () => {
  const env = { DATABASE_URL: 'mysql://root:secret-word@host/d', REDIS_URL: 'redis://127.0.0.1:6379' };
  assert.throws(
    () => readSettings(shape, env),
    (error) => {
      assert.ok(error instanceof SettingsError);
      assert.match(error.message, /DATABASE_URL is wrong/);
      assert.doesNotMatch(error.message, /secret-word/);
      return true;
    },
  );
});
