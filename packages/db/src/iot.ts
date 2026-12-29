// Atomic DB operations for IoT command outbox, retry/dead-letter escalation, and inbound sensor routing.
// All external lock/GRMS/bridge HTTP calls happen strictly outside these transactions.
import {
  classifySensorEvent,
  type IotCommandType,
  type IotProvider,
  type IotSensorEventType,
  nextIotRetryAt,
} from '@rezervate/domain';
import { and, asc, eq, inArray, lte } from 'drizzle-orm';
import { type Keys, openValue } from './encryption.ts';
import { reportDepartmentIssueInTx } from './issues.ts';
import {
  activityLogs,
  iotCommands,
  iotIntegrations,
  iotUnitDevices,
  reservationItems,
  reservations,
  units,
} from './schema.ts';
import type { Transaction } from './tenant.ts';

export interface EnqueueIotCommandInput {
  accountId: number;
  propertyId: number;
  reservationId?: number | null;
  unitId: number;
  deviceId: number;
  integrationId: number;
  commandType: IotCommandType;
  idempotencyKey: string;
  payloadRedacted: Record<string, unknown>;
  createdBy?: number | null;
  now: Date;
}

export type IotCommandRow = typeof iotCommands.$inferSelect;

/** Enqueues an IoT hardware command idempotently for async worker execution outside DB transactions. */
export async function enqueueIotCommandInTx(
  tx: Transaction,
  input: EnqueueIotCommandInput,
): Promise<{ created: boolean; command: IotCommandRow }> {
  const [existing] = await tx
    .select()
    .from(iotCommands)
    .where(eq(iotCommands.idempotencyKey, input.idempotencyKey))
    .limit(1);
  if (existing) return { created: false, command: existing };

  const [created] = await tx
    .insert(iotCommands)
    .values({
      accountId: input.accountId,
      propertyId: input.propertyId,
      reservationId: input.reservationId ?? null,
      unitId: input.unitId,
      deviceId: input.deviceId,
      integrationId: input.integrationId,
      commandType: input.commandType,
      idempotencyKey: input.idempotencyKey,
      payloadRedacted: input.payloadRedacted,
      status: 'pending',
      attempts: 0,
      nextAttemptAt: input.now,
      createdBy: input.createdBy ?? null,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning();
  if (!created) throw new Error('Failed to enqueue IoT command.');

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.createdBy ?? null,
    actorType: input.createdBy ? 'staff' : 'system',
    action: 'iot.command_enqueued',
    subjectType: 'iot_command',
    subjectId: created.id,
    metadata: { command_type: input.commandType, unit_id: input.unitId, device_id: input.deviceId },
  });

  return { created: true, command: created };
}

export interface DueIotCommandBundle {
  commandId: number;
  propertyId: number;
  unitId: number;
  reservationId: number | null;
  provider: IotProvider;
  externalDeviceId: string;
  commandType: IotCommandType;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  attempts: number;
  credentials: Record<string, string>;
}

/** Loads pending or retrying IoT commands whose next_attempt_at is due, opening encrypted credentials in memory. */
export async function listDueIotCommandsInTx(
  tx: Transaction,
  accountId: number,
  encKeys: Keys,
  now: Date,
): Promise<DueIotCommandBundle[]> {
  const rows = await tx
    .select({
      command: iotCommands,
      device: iotUnitDevices,
      integration: iotIntegrations,
    })
    .from(iotCommands)
    .innerJoin(iotUnitDevices, eq(iotUnitDevices.id, iotCommands.deviceId))
    .innerJoin(iotIntegrations, eq(iotIntegrations.id, iotCommands.integrationId))
    .where(
      and(
        inArray(iotCommands.status, ['pending', 'failed']),
        lte(iotCommands.nextAttemptAt, now),
        eq(iotUnitDevices.isActive, true),
        eq(iotIntegrations.isActive, true),
      ),
    )
    .orderBy(asc(iotCommands.nextAttemptAt), asc(iotCommands.id))
    .limit(50);

  return rows.map(({ command, device, integration }) => {
    const credentials = JSON.parse(
      openValue(encKeys, integration.credentialsEnc, {
        table: 'iot_integrations',
        column: 'credentials_enc',
        accountId,
        rowId: integration.id,
      }),
    ) as Record<string, string>;

    return {
      commandId: command.id,
      propertyId: command.propertyId,
      unitId: command.unitId,
      reservationId: command.reservationId,
      provider: integration.provider as IotProvider,
      externalDeviceId: device.externalDeviceId,
      commandType: command.commandType as IotCommandType,
      idempotencyKey: command.idempotencyKey,
      payload: command.payloadRedacted,
      attempts: command.attempts,
      credentials,
    };
  });
}

/**
 * Records command execution outcome. When retries are exhausted (dead_letter), automatically creates a high-priority
 * 0021 department issue so Front Desk and Maintenance intervene immediately (guests are never locked out silently).
 */
export async function recordIotCommandOutcomeInTx(
  tx: Transaction,
  input: {
    accountId: number;
    commandId: number;
    ok: boolean;
    externalRef?: string;
    errorMessage?: string;
    now: Date;
  },
): Promise<{ deadLetterIssueId: number | null; shouldNotifyNow: boolean }> {
  const [command] = await tx.select().from(iotCommands).where(eq(iotCommands.id, input.commandId)).limit(1);
  if (!command) return { deadLetterIssueId: null, shouldNotifyNow: false };

  const nextAttempts = command.attempts + 1;
  if (input.ok) {
    await tx
      .update(iotCommands)
      .set({
        status: 'succeeded',
        attempts: nextAttempts,
        externalRef: input.externalRef ?? command.externalRef,
        lastError: null,
        completedAt: input.now,
        updatedAt: input.now,
      })
      .where(eq(iotCommands.id, command.id));
    return { deadLetterIssueId: null, shouldNotifyNow: false };
  }

  const retryAt = nextIotRetryAt(nextAttempts, input.now);
  const nextStatus = retryAt ? 'failed' : 'dead_letter';
  const cleanError = (input.errorMessage ?? 'IoT command failed').slice(0, 240);

  await tx
    .update(iotCommands)
    .set({
      status: nextStatus,
      attempts: nextAttempts,
      nextAttemptAt: retryAt ?? input.now,
      lastError: cleanError,
      updatedAt: input.now,
    })
    .where(eq(iotCommands.id, command.id));

  if (nextStatus !== 'dead_letter') {
    return { deadLetterIssueId: null, shouldNotifyNow: false };
  }

  const [unit] = await tx
    .select({ code: units.code, name: units.name })
    .from(units)
    .where(eq(units.id, command.unitId))
    .limit(1);
  const roomLabel = unit ? `${unit.code} - ${unit.name}` : `Room #${command.unitId}`;

  const isAccessCommand =
    command.commandType === 'issue_access' ||
    command.commandType === 'extend_access' ||
    command.commandType === 'revoke_access';

  const issue = await reportDepartmentIssueInTx(tx, {
    accountId: input.accountId,
    propertyId: command.propertyId,
    reservationId: command.reservationId,
    unitId: command.unitId,
    source: 'system',
    sourceRef: `iot-dead-letter:${command.id}`,
    category: isAccessCommand ? 'broken_thing' : 'ac_plumbing_electrical',
    department: isAccessCommand ? 'front_desk' : 'maintenance',
    severity: 'high',
    title: `IoT ${command.commandType} failed for ${roomLabel}`,
    summary: `Hardware command failed after ${nextAttempts} attempts (${cleanError}). Use fallback access or inspect room hardware.`,
    now: input.now,
  });

  return { deadLetterIssueId: issue.issue.id, shouldNotifyNow: issue.shouldNotifyNow };
}

/**
 * Ingests an inbound room sensor or FIAS event and routes actionable alerts into 0021 Department Issue Triggers.
 */
export async function ingestIotSensorEventInTx(
  tx: Transaction,
  input: {
    accountId: number;
    integrationId: number;
    externalDeviceId: string;
    eventType: IotSensorEventType;
    eventRef: string;
    decibels?: number;
    batteryPct?: number;
    detail?: string;
    now: Date;
  },
): Promise<{ matched: boolean; issueId: number | null; shouldNotifyNow: boolean }> {
  await tx
    .update(iotIntegrations)
    .set({ lastHeartbeatAt: input.now, updatedAt: input.now })
    .where(eq(iotIntegrations.id, input.integrationId));

  const [device] = await tx
    .select({
      id: iotUnitDevices.id,
      propertyId: iotUnitDevices.propertyId,
      unitId: iotUnitDevices.unitId,
      unitCode: units.code,
      unitName: units.name,
    })
    .from(iotUnitDevices)
    .innerJoin(units, eq(units.id, iotUnitDevices.unitId))
    .where(
      and(
        eq(iotUnitDevices.integrationId, input.integrationId),
        eq(iotUnitDevices.externalDeviceId, input.externalDeviceId),
        eq(iotUnitDevices.isActive, true),
      ),
    )
    .limit(1);

  if (!device) return { matched: false, issueId: null, shouldNotifyNow: false };

  const [checkedIn] = await tx
    .select({ id: reservations.id })
    .from(reservations)
    .innerJoin(reservationItems, eq(reservationItems.reservationId, reservations.id))
    .where(
      and(
        eq(reservationItems.unitId, device.unitId),
        eq(reservationItems.status, 'active'),
        eq(reservations.status, 'checked_in'),
      ),
    )
    .limit(1);

  const roomLabel = device.unitCode === device.unitName ? device.unitName : `${device.unitCode} - ${device.unitName}`;
  const decision = classifySensorEvent({
    eventType: input.eventType,
    roomLabel,
    roomIsOccupiedInPms: Boolean(checkedIn),
    decibels: input.decibels,
    batteryPct: input.batteryPct,
    detail: input.detail,
  });

  if (!decision.shouldCreateIssue || !decision.title) {
    return { matched: true, issueId: null, shouldNotifyNow: false };
  }

  const reported = await reportDepartmentIssueInTx(tx, {
    accountId: input.accountId,
    propertyId: device.propertyId,
    reservationId: checkedIn?.id ?? null,
    unitId: device.unitId,
    source: 'system',
    sourceRef: `iot-sensor:${input.integrationId}:${input.eventRef}`,
    category: decision.category,
    department: decision.department,
    severity: decision.severity,
    emergency: decision.emergency,
    title: decision.title,
    summary: decision.summary ?? '',
    now: input.now,
  });

  return { matched: true, issueId: reported.issue.id, shouldNotifyNow: reported.shouldNotifyNow };
}
