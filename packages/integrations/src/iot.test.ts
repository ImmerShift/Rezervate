import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFiasRecord } from '@rezervate/domain';
import { defaultIotRegistry } from './iot.ts';

test('fias_bridge adapter builds a valid FIAS KR frame and forwards idempotency key', async () => {
  let capturedBody = '';
  let capturedKey = '';
  const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    capturedBody = String(init?.body ?? '');
    capturedKey = ((init?.headers ?? {}) as Record<string, string>)['idempotency-key'] ?? '';
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  const adapter = defaultIotRegistry(mockFetch).get('fias_bridge');
  assert.ok(adapter);
  const result = await adapter.executeCommand({
    provider: 'fias_bridge',
    externalDeviceId: '305',
    commandType: 'issue_access',
    idempotencyKey: 'key-res-42-v1',
    payload: { workstation: 'FD02', departure_yymmdd: '260815', departure_hhmm: '1030', key_count: 2 },
    credentials: { bridge_url: 'https://bridge.hotel.local/fias', bridge_token: 'secret-token' },
  });

  assert.equal(capturedKey, 'key-res-42-v1');
  assert.ok(result.fiasFrame);
  const parsed = parseFiasRecord(result.fiasFrame);
  assert.equal(parsed?.recordType, 'KR');
  assert.equal(parsed?.fields.RN, '305');
  assert.equal(parsed?.fields.KC, '2');
  assert.ok(capturedBody.includes('305'));
});

test('cloud IoT adapter rejects missing credentials and returns external ref on success', async () => {
  const mockFetch = (async () =>
    new Response(JSON.stringify({ id: 'ttlock-pin-88' }), { status: 200 })) as typeof fetch;
  const adapter = defaultIotRegistry(mockFetch).get('ttlock');
  assert.ok(adapter);

  await assert.rejects(
    adapter.executeCommand({
      provider: 'ttlock',
      externalDeviceId: 'lock-1',
      commandType: 'issue_access',
      idempotencyKey: 'k1',
      payload: {},
      credentials: {},
    }),
    /Missing api_url/,
  );

  const ok = await adapter.executeCommand({
    provider: 'ttlock',
    externalDeviceId: 'lock-1',
    commandType: 'issue_access',
    idempotencyKey: 'k1',
    payload: { valid_from: '2026-07-10T07:00:00Z' },
    credentials: { api_url: 'https://ttlock.example/cmd', api_key: 'live-key' },
  });
  assert.equal(ok.externalRef, 'ttlock-pin-88');
});
