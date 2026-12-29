// Provider-agnostic IoT adapter registry (TTLock, Igloohome, Tuya, Salto KS, Minut and FIAS Edge Bridge).
// All provider calls must execute strictly outside PostgreSQL transactions.
import {
  buildFiasGuestIn,
  buildFiasGuestOut,
  buildFiasKeyRequest,
  type IotCommandType,
  type IotProvider,
} from '@rezervate/domain';

export interface IotExecuteInput {
  provider: IotProvider;
  externalDeviceId: string;
  commandType: IotCommandType;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  credentials: Record<string, string>;
}

export interface IotExecuteResult {
  externalRef: string;
  fiasFrame?: string;
}

export interface IotProviderAdapter {
  readonly provider: IotProvider;
  executeCommand(input: IotExecuteInput): Promise<IotExecuteResult>;
}

export type IotAdapterRegistry = ReadonlyMap<IotProvider, IotProviderAdapter>;

function requireCredential(credentials: Record<string, string>, key: string, provider: string): string {
  const value = credentials[key]?.trim();
  if (!value) throw new Error(`Missing ${key} credential for ${provider}.`);
  return value;
}

/**
 * Formats a FIAS protocol frame for the hotel's local Rezervate Edge Bridge (VingCard, Onity, TESA, GRMS, IPTV, PABX).
 * shortcut: dispatches frame to configured bridge_webhook_url when present; swap to persistent WSS push when Edge Bridge daemon ships.
 */
export function createFiasBridgeAdapter(fetchImpl: typeof fetch = fetch): IotProviderAdapter {
  return {
    provider: 'fias_bridge',
    async executeCommand(input) {
      const bridgeUrl = requireCredential(input.credentials, 'bridge_url', 'fias_bridge');
      const bridgeToken = requireCredential(input.credentials, 'bridge_token', 'fias_bridge');

      let fiasFrame: string;
      if (input.commandType === 'issue_access' || input.commandType === 'extend_access') {
        fiasFrame = buildFiasKeyRequest({
          roomNumber: input.externalDeviceId,
          encoderWorkstation: String(input.payload.workstation ?? 'FD01'),
          keyType: input.commandType === 'issue_access' ? 'N' : 'D',
          departureDateYymmdd: String(input.payload.departure_yymmdd ?? '260101'),
          departureTimeHhmm: String(input.payload.departure_hhmm ?? '1030'),
          keyCount: Number(input.payload.key_count ?? 1),
        });
      } else if (input.commandType === 'revoke_access' || input.commandType === 'iptv_wipe') {
        fiasFrame = buildFiasGuestOut({
          roomNumber: input.externalDeviceId,
          reservationId: Number(input.payload.reservation_id ?? 0),
        });
      } else {
        fiasFrame = buildFiasGuestIn({
          roomNumber: input.externalDeviceId,
          reservationId: Number(input.payload.reservation_id ?? 0),
          languageCode: typeof input.payload.locale === 'string' ? input.payload.locale : undefined,
        });
      }

      const response = await fetchImpl(bridgeUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${bridgeToken}`,
          'idempotency-key': input.idempotencyKey,
        },
        body: JSON.stringify({ frame: fiasFrame, device_id: input.externalDeviceId, command_type: input.commandType }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`FIAS bridge returned HTTP ${response.status}.`);
      return { externalRef: `fias:${input.idempotencyKey}`, fiasFrame };
    },
  };
}

/**
 * Generic cloud REST adapter for TTLock, Igloohome, Tuya, Salto KS and Minut via configured provider endpoint.
 * shortcut: uses uniform JSON endpoint contract per provider; replace with vendor-specific OAuth/signing in IoT Phase 1 vendor certification.
 */
export function createCloudIotAdapter(
  provider: Exclude<IotProvider, 'fias_bridge'>,
  fetchImpl: typeof fetch = fetch,
): IotProviderAdapter {
  return {
    provider,
    async executeCommand(input) {
      const apiUrl = requireCredential(input.credentials, 'api_url', provider);
      const apiKey = requireCredential(input.credentials, 'api_key', provider);

      const response = await fetchImpl(apiUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
          'idempotency-key': input.idempotencyKey,
        },
        body: JSON.stringify({
          provider,
          device_id: input.externalDeviceId,
          command_type: input.commandType,
          payload: input.payload,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`${provider} returned HTTP ${response.status}.`);
      const body = (await response.json().catch(() => ({}))) as { id?: string; ref?: string };
      return { externalRef: body.id ?? body.ref ?? `${provider}:${input.idempotencyKey}` };
    },
  };
}

export function defaultIotRegistry(fetchImpl: typeof fetch = fetch): IotAdapterRegistry {
  return new Map<IotProvider, IotProviderAdapter>([
    ['ttlock', createCloudIotAdapter('ttlock', fetchImpl)],
    ['igloohome', createCloudIotAdapter('igloohome', fetchImpl)],
    ['tuya', createCloudIotAdapter('tuya', fetchImpl)],
    ['salto_ks', createCloudIotAdapter('salto_ks', fetchImpl)],
    ['minut', createCloudIotAdapter('minut', fetchImpl)],
    ['fias_bridge', createFiasBridgeAdapter(fetchImpl)],
  ]);
}
