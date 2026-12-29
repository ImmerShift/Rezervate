// Hotel IoT smart-room hub routes: provider setup, room device registry, command outbox, and sensor/FIAS webhook.
import {
  createLinkSecret,
  enqueueIotCommandInTx,
  findIotIntegrationByWebhookToken,
  ingestIotSensorEventInTx,
  iotCommands,
  iotIntegrations,
  iotUnitDevices,
  type Keys,
  openValue,
  type Pool,
  reservations,
  sealValue,
  units,
  withAccount,
} from '@rezervate/db';
import {
  IOT_COMMAND_TYPES,
  IOT_DEVICE_KINDS,
  IOT_PROVIDERS,
  IOT_SENSOR_EVENTS,
  type IotProvider,
  maskSecretHint,
} from '@rezervate/domain';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { dispatchDepartmentIssueNotification } from './issue-routes.ts';
import { currentHotel, fieldsOf, isDuplicate, recordChange, sendInvalid } from './shared.ts';

const providerParams = z.object({ provider: z.enum(IOT_PROVIDERS) });
const upsertIntegrationBody = z.object({
  credentials: z.record(z.string().min(1).max(40), z.string().min(1).max(500)),
  settings: z.record(z.string().max(60), z.unknown()).default({}),
  is_active: z.boolean().default(true),
});

const createDeviceBody = z.object({
  unit_id: z.number().int().positive(),
  integration_id: z.number().int().positive(),
  device_kind: z.enum(IOT_DEVICE_KINDS),
  external_device_id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(2).max(120),
  offline_fallback_pin: z
    .string()
    .trim()
    .regex(/^[0-9]{4,12}$/)
    .optional(),
});

const enqueueCommandBody = z.object({
  device_id: z.number().int().positive(),
  reservation_id: z.number().int().positive().optional(),
  command_type: z.enum(IOT_COMMAND_TYPES),
  idempotency_key: z.string().trim().min(4).max(120),
  payload: z.record(z.string().max(40), z.unknown()).default({}),
});

const webhookParams = z.object({
  provider: z.enum(IOT_PROVIDERS),
  business_token: z.string().min(10).max(200),
});

const sensorWebhookBody = z.object({
  external_device_id: z.string().trim().min(1).max(120),
  event_type: z.enum(IOT_SENSOR_EVENTS),
  event_ref: z.string().trim().min(1).max(120),
  decibels: z.number().min(0).max(200).optional(),
  battery_pct: z.number().min(0).max(100).optional(),
  detail: z.string().trim().max(500).optional(),
});

const SENSITIVE_PAYLOAD_KEYS = new Set(['pin', 'passcode', 'secret', 'token', 'password', 'key']);

function redactPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (SENSITIVE_PAYLOAD_KEYS.has(k.toLowerCase())) continue;
    clean[k] = v;
  }
  return clean;
}

function iotWebhookUrl(webUrl: string, provider: string, token: string): string {
  const base = webUrl.replace(/\/+$/, '');
  return `${base}/api/public/iot/webhooks/${provider}/${token}`;
}

interface StaffIotDeps {
  pool: Pool;
  keys: Keys;
  webUrl: string;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function iotRoutes(server: FastifyInstance, { pool, keys, webUrl, hotel, now }: StaffIotDeps) {
  const setup = [hotel, requireStaff(pool, 'seeSetup', now)];
  const desk = [hotel, requireStaff(pool, 'operateIot', now)];

  server.get('/admin/iot/integrations', { preHandler: setup }, async (request, reply) => {
    const accountId = request.accountId as number;
    const found = await withAccount(pool, accountId, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      const rows = await tx
        .select()
        .from(iotIntegrations)
        .where(eq(iotIntegrations.propertyId, current.id))
        .orderBy(asc(iotIntegrations.provider));
      return { hotel: { id: current.id, name: current.name }, rows };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return {
      hotel: found.hotel,
      items: found.rows.map((row) => {
        const plainToken = openValue(keys, row.webhookSecretEnc, {
          table: 'iot_integrations',
          column: 'webhook_secret_enc',
          accountId,
          rowId: row.id,
        });
        return {
          id: row.id,
          provider: row.provider,
          key_hints: row.keyHints,
          webhook_url: iotWebhookUrl(webUrl, row.provider, plainToken),
          settings: row.settings,
          last_heartbeat_at: row.lastHeartbeatAt ? row.lastHeartbeatAt.toISOString() : null,
          is_active: row.isActive,
        };
      }),
    };
  });

  server.put('/admin/iot/integrations/:provider', { preHandler: setup }, async (request, reply) => {
    const params = providerParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = upsertIntegrationBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = request.accountId as number;
    const time = now();
    const hints: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed.data.credentials)) {
      hints[k] = maskSecretHint(v);
    }

    const saved = await withAccount(pool, accountId, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;

      const [existing] = await tx
        .select()
        .from(iotIntegrations)
        .where(and(eq(iotIntegrations.propertyId, current.id), eq(iotIntegrations.provider, params.data.provider)))
        .limit(1);

      if (existing) {
        const credEnc = sealValue(keys, JSON.stringify(parsed.data.credentials), {
          table: 'iot_integrations',
          column: 'credentials_enc',
          accountId,
          rowId: existing.id,
        });
        const [updated] = await tx
          .update(iotIntegrations)
          .set({
            credentialsEnc: credEnc,
            keyHints: hints,
            settings: parsed.data.settings,
            isActive: parsed.data.is_active,
            updatedAt: time,
          })
          .where(eq(iotIntegrations.id, existing.id))
          .returning();
        if (!updated) return null;
        const plainToken = openValue(keys, updated.webhookSecretEnc, {
          table: 'iot_integrations',
          column: 'webhook_secret_enc',
          accountId,
          rowId: updated.id,
        });
        await recordChange(
          tx,
          request,
          { action: 'iot_integration.updated', subject: 'iot_integration', id: updated.id },
          { provider: existing.provider, is_active: existing.isActive },
          { provider: updated.provider, is_active: updated.isActive },
        );
        return { row: updated, plainToken };
      }

      const { secret: plainToken, hash: tokenHash } = createLinkSecret();
      const [inserted] = await tx
        .insert(iotIntegrations)
        .values({
          accountId,
          propertyId: current.id,
          provider: params.data.provider,
          credentialsEnc: 'pending',
          keyHints: hints,
          webhookSecretEnc: 'pending',
          webhookTokenHash: tokenHash,
          settings: parsed.data.settings,
          isActive: parsed.data.is_active,
          createdAt: time,
          updatedAt: time,
        })
        .returning();
      if (!inserted) return null;

      const credEnc = sealValue(keys, JSON.stringify(parsed.data.credentials), {
        table: 'iot_integrations',
        column: 'credentials_enc',
        accountId,
        rowId: inserted.id,
      });
      const secretEnc = sealValue(keys, plainToken, {
        table: 'iot_integrations',
        column: 'webhook_secret_enc',
        accountId,
        rowId: inserted.id,
      });
      const [sealed] = await tx
        .update(iotIntegrations)
        .set({ credentialsEnc: credEnc, webhookSecretEnc: secretEnc })
        .where(eq(iotIntegrations.id, inserted.id))
        .returning();

      await recordChange(
        tx,
        request,
        { action: 'iot_integration.created', subject: 'iot_integration', id: inserted.id },
        {},
        { provider: params.data.provider, is_active: parsed.data.is_active },
      );
      return { row: sealed ?? inserted, plainToken };
    });

    if (!saved) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return {
      integration: {
        id: saved.row.id,
        provider: saved.row.provider as IotProvider,
        key_hints: saved.row.keyHints,
        webhook_url: iotWebhookUrl(webUrl, saved.row.provider, saved.plainToken),
        is_active: saved.row.isActive,
      },
    };
  });

  server.get('/admin/iot/devices', { preHandler: setup }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      const items = await tx
        .select({
          id: iotUnitDevices.id,
          unitId: iotUnitDevices.unitId,
          integrationId: iotUnitDevices.integrationId,
          deviceKind: iotUnitDevices.deviceKind,
          externalDeviceId: iotUnitDevices.externalDeviceId,
          label: iotUnitDevices.label,
          hasFallbackPin: iotUnitDevices.offlineFallbackPinEnc,
          isActive: iotUnitDevices.isActive,
        })
        .from(iotUnitDevices)
        .where(eq(iotUnitDevices.propertyId, current.id))
        .orderBy(asc(iotUnitDevices.unitId), asc(iotUnitDevices.id));
      return { hotel: { id: current.id, name: current.name }, items };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return {
      hotel: found.hotel,
      items: found.items.map((item) => ({
        id: item.id,
        unit_id: item.unitId,
        integration_id: item.integrationId,
        device_kind: item.deviceKind,
        external_device_id: item.externalDeviceId,
        label: item.label,
        has_offline_fallback_pin: Boolean(item.hasFallbackPin),
        is_active: item.isActive,
      })),
    };
  });

  server.post('/admin/iot/devices', { preHandler: setup }, async (request, reply) => {
    const parsed = createDeviceBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = request.accountId as number;
    const time = now();
    try {
      const outcome = await withAccount(pool, accountId, async (tx) => {
        const current = await currentHotel(tx, request.staff as Staff);
        if (!current) return { kind: 'no_hotel' as const };

        const [unit] = await tx
          .select({ id: units.id })
          .from(units)
          .where(and(eq(units.id, parsed.data.unit_id), eq(units.propertyId, current.id)))
          .limit(1);
        if (!unit) return { kind: 'bad_field' as const, field: 'unit_id' };

        const [integration] = await tx
          .select({ id: iotIntegrations.id })
          .from(iotIntegrations)
          .where(and(eq(iotIntegrations.id, parsed.data.integration_id), eq(iotIntegrations.propertyId, current.id)))
          .limit(1);
        if (!integration) return { kind: 'bad_field' as const, field: 'integration_id' };

        const [created] = await tx
          .insert(iotUnitDevices)
          .values({
            accountId,
            propertyId: current.id,
            unitId: unit.id,
            integrationId: integration.id,
            deviceKind: parsed.data.device_kind,
            externalDeviceId: parsed.data.external_device_id,
            label: parsed.data.label,
            createdAt: time,
            updatedAt: time,
          })
          .returning();
        if (!created) return { kind: 'no_hotel' as const };

        if (parsed.data.offline_fallback_pin) {
          const pinEnc = sealValue(keys, parsed.data.offline_fallback_pin, {
            table: 'iot_unit_devices',
            column: 'offline_fallback_pin_enc',
            accountId,
            rowId: created.id,
          });
          await tx
            .update(iotUnitDevices)
            .set({ offlineFallbackPinEnc: pinEnc })
            .where(eq(iotUnitDevices.id, created.id));
        }

        return { kind: 'ok' as const, device: created };
      });

      if (outcome.kind === 'no_hotel') return reply.code(404).send({ code: ERROR_CODES.notFound });
      if (outcome.kind === 'bad_field') return sendInvalid(reply, [outcome.field]);
      return reply.code(201).send({
        device: {
          id: outcome.device.id,
          unit_id: outcome.device.unitId,
          integration_id: outcome.device.integrationId,
          device_kind: outcome.device.deviceKind,
          external_device_id: outcome.device.externalDeviceId,
          label: outcome.device.label,
          has_offline_fallback_pin: Boolean(parsed.data.offline_fallback_pin),
        },
      });
    } catch (error) {
      if (isDuplicate(error)) return reply.code(409).send({ code: ERROR_CODES.stateNotAllowed });
      throw error;
    }
  });

  server.get('/admin/iot/commands', { preHandler: desk }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      const items = await tx
        .select()
        .from(iotCommands)
        .where(eq(iotCommands.propertyId, current.id))
        .orderBy(desc(iotCommands.createdAt), desc(iotCommands.id))
        .limit(100);
      return { hotel: { id: current.id, name: current.name }, items };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return {
      hotel: found.hotel,
      items: found.items.map((cmd) => ({
        id: cmd.id,
        unit_id: cmd.unitId,
        device_id: cmd.deviceId,
        reservation_id: cmd.reservationId,
        command_type: cmd.commandType,
        status: cmd.status,
        attempts: cmd.attempts,
        external_ref: cmd.externalRef,
        last_error: cmd.lastError,
        created_at: cmd.createdAt.toISOString(),
        completed_at: cmd.completedAt ? cmd.completedAt.toISOString() : null,
      })),
    };
  });

  server.post('/admin/iot/commands', { preHandler: desk }, async (request, reply) => {
    const parsed = enqueueCommandBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const time = now();
    const outcome = await withAccount(pool, accountId, async (tx) => {
      const current = await currentHotel(tx, staff);
      if (!current) return { kind: 'no_hotel' as const };
      const [device] = await tx
        .select()
        .from(iotUnitDevices)
        .where(and(eq(iotUnitDevices.id, parsed.data.device_id), eq(iotUnitDevices.propertyId, current.id)))
        .limit(1);
      if (!device) return { kind: 'bad_field' as const, field: 'device_id' };

      if (parsed.data.reservation_id !== undefined) {
        const [resv] = await tx
          .select({ id: reservations.id })
          .from(reservations)
          .where(and(eq(reservations.id, parsed.data.reservation_id), eq(reservations.propertyId, current.id)))
          .limit(1);
        if (!resv) return { kind: 'bad_field' as const, field: 'reservation_id' };
      }

      const enqueued = await enqueueIotCommandInTx(tx, {
        accountId,
        propertyId: current.id,
        reservationId: parsed.data.reservation_id ?? null,
        unitId: device.unitId,
        deviceId: device.id,
        integrationId: device.integrationId,
        commandType: parsed.data.command_type,
        idempotencyKey: parsed.data.idempotency_key,
        payloadRedacted: redactPayload(parsed.data.payload),
        createdBy: staff.userId,
        now: time,
      });
      return { kind: 'ok' as const, ...enqueued };
    });

    if (outcome.kind === 'no_hotel') return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (outcome.kind === 'bad_field') return sendInvalid(reply, [outcome.field]);
    return reply.code(outcome.created ? 201 : 200).send({
      command_id: outcome.command.id,
      status: outcome.command.status,
    });
  });
}

interface PublicIotWebhookDeps {
  pool: Pool;
  send: SendEmail;
  now: () => Date;
}

/** Inbound IoT sensor and FIAS Edge Bridge webhook authenticated via unique hashed business token. */
export function publicIotWebhookRoutes(server: FastifyInstance, { pool, send, now }: PublicIotWebhookDeps) {
  server.post('/public/iot/webhooks/:provider/:business_token', async (request, reply) => {
    const params = webhookParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = sensorWebhookBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const integration = await findIotIntegrationByWebhookToken(pool, params.data.provider, params.data.business_token);
    if (!integration) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const time = now();
    const outcome = await withAccount(pool, integration.accountId, (tx) =>
      ingestIotSensorEventInTx(tx, {
        accountId: integration.accountId,
        integrationId: integration.id,
        externalDeviceId: parsed.data.external_device_id,
        eventType: parsed.data.event_type,
        eventRef: parsed.data.event_ref,
        decibels: parsed.data.decibels,
        batteryPct: parsed.data.battery_pct,
        detail: parsed.data.detail,
        now: time,
      }),
    );

    if (outcome.issueId && outcome.shouldNotifyNow) {
      await dispatchDepartmentIssueNotification(
        { pool, send },
        integration.accountId,
        outcome.issueId,
        time,
        (err, m) => request.log.error({ errorName: err.name }, m),
      );
    }

    return reply.code(200).send({
      matched: outcome.matched,
      issue_id: outcome.issueId,
    });
  });
}
