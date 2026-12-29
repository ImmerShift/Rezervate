// Department-routed issue reporting, notification triggers and per-department routing rules (14.8, 20.5, 23.5).
import {
  departmentIssues,
  departmentNotificationRules,
  findAccountByHost,
  hashLinkSecret,
  loadIssueDispatchBundleInTx,
  markIssueNotifiedInTx,
  type Pool,
  reportDepartmentIssueInTx,
  reservationItems,
  reservations,
  units,
  updateIssueStatusInTx,
  withAccount,
} from '@rezervate/db';
import {
  canSeeHotel,
  DEFAULT_DEPARTMENT_ROLES,
  DEFAULT_QUIET_HOURS_END,
  DEFAULT_QUIET_HOURS_START,
  DEPARTMENTS,
  type Department,
  formatIssueEmail,
  ISSUE_CATEGORIES,
  ISSUE_SEVERITIES,
  ISSUE_SOURCES,
  ISSUE_STATUSES,
  type IssueCategory,
  type IssueSeverity,
  type IssueSource,
  normalizePhone,
  ROLES,
} from '@rezervate/domain';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq, or, sql } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { sendStaffEmail } from '../staff/staff-email.ts';
import { currentHotel, fieldsOf, recordChange, sendInvalid } from './shared.ts';

const OPERATIONAL_ROLES = ROLES.filter((role) => role !== 'it_support') as [
  Exclude<(typeof ROLES)[number], 'it_support'>,
  ...Exclude<(typeof ROLES)[number], 'it_support'>[],
];

const clockText = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const createIssueBody = z.object({
  source: z.enum(ISSUE_SOURCES).default('staff'),
  source_ref: z.string().trim().min(1).max(120).optional(),
  category: z.enum(ISSUE_CATEGORIES).optional(),
  department: z.enum(DEPARTMENTS).optional(),
  severity: z.enum(ISSUE_SEVERITIES).optional(),
  emergency: z.boolean().default(false),
  reservation_id: z.number().int().positive().optional(),
  unit_id: z.number().int().positive().optional(),
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().max(2000).default(''),
});

const publicIssueBody = z.object({
  source: z.enum(['ai_concierge', 'guest_guide']).default('guest_guide'),
  source_ref: z.string().trim().min(1).max(120).optional(),
  category: z.enum(ISSUE_CATEGORIES).optional(),
  department: z.enum(DEPARTMENTS).optional(),
  severity: z.enum(ISSUE_SEVERITIES).optional(),
  emergency: z.boolean().default(false),
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().max(2000).default(''),
});

const listIssuesQuery = z.object({
  department: z.enum(DEPARTMENTS).optional(),
  status: z.enum(ISSUE_STATUSES).optional(),
  severity: z.enum(ISSUE_SEVERITIES).optional(),
});

const issueIdParams = z.object({ id: z.coerce.number().int().positive() });
const updateIssueBody = z.object({ status: z.enum(['acknowledged', 'in_progress', 'resolved', 'cancelled']) });
const tokenParams = z.object({ token: z.string().min(10).max(200) });
const departmentParams = z.object({ department: z.enum(DEPARTMENTS) });

const routingRuleBody = z.object({
  notify_roles: z.array(z.enum(OPERATIONAL_ROLES)).max(6).default([]),
  extra_emails: z.array(z.string().trim().toLowerCase().max(190).pipe(z.email())).max(10).default([]),
  whatsapp_e164: z.string().trim().max(30).nullable().optional(),
  quiet_hours_start: clockText.default(DEFAULT_QUIET_HOURS_START),
  quiet_hours_end: clockText.default(DEFAULT_QUIET_HOURS_END),
  sla_minutes_override: z.number().int().min(1).max(1440).nullable().optional(),
  is_active: z.boolean().default(true),
});

/**
 * Dispatches department notifications for an issue strictly outside any DB transaction.
 * Leaves notified_at null if every email send fails so the 60s background worker retries it.
 */
export async function dispatchDepartmentIssueNotification(
  { pool, send }: { pool: Pool; send: SendEmail },
  accountId: number,
  issueId: number,
  now: Date,
  logError: (err: Error, msg: string) => void = () => {},
): Promise<{ sent: number; failed: number }> {
  const bundle = await withAccount(pool, accountId, (tx) => loadIssueDispatchBundleInTx(tx, issueId));
  if (!bundle || bundle.issue.notifiedAt !== null) return { sent: 0, failed: 0 };

  const template = bundle.issue.severity === 'emergency' ? 'M52' : 'M51';
  let sent = 0;
  let failed = 0;

  for (const recipient of bundle.recipients) {
    const email = formatIssueEmail({
      hotelName: bundle.hotelName,
      category: bundle.issue.category as IssueCategory,
      department: bundle.issue.department as Department,
      notifyDepartments: bundle.issue.notifyDepartments as Department[],
      severity: bundle.issue.severity as IssueSeverity,
      source: bundle.issue.source as IssueSource,
      title: bundle.issue.title,
      summary: bundle.issue.summary,
      unitLabel: bundle.unitLabel,
      bookingReference: bundle.bookingReference,
      guestName: bundle.guestName,
      slaDueAt: bundle.issue.slaDueAt,
      hideGuestPii: recipient.hideGuestPii,
    });
    try {
      await sendStaffEmail({ pool, send }, accountId, template, { to: recipient.email, ...email });
      sent += 1;
    } catch (error) {
      failed += 1;
      logError(error as Error, `${template} issue notification failed`);
    }
  }

  // Mark notified when at least 1 recipient received it or no email recipients exist (screen alert is already active).
  if (bundle.recipients.length === 0 || sent > 0) {
    await withAccount(pool, accountId, (tx) => markIssueNotifiedInTx(tx, issueId, now));
  }
  return { sent, failed };
}

function serializeIssue(issue: typeof departmentIssues.$inferSelect, hideGuestPii: boolean) {
  return {
    id: issue.id,
    property_id: issue.propertyId,
    reservation_id: hideGuestPii ? null : issue.reservationId,
    unit_id: issue.unitId,
    source: issue.source,
    category: issue.category,
    department: issue.department,
    notify_departments: issue.notifyDepartments.length ? issue.notifyDepartments : [issue.department],
    severity: issue.severity,
    title: issue.title,
    summary: issue.summary,
    status: issue.status,
    sla_due_at: issue.slaDueAt.toISOString(),
    notify_after_at: issue.notifyAfterAt.toISOString(),
    notified_at: issue.notifiedAt ? issue.notifiedAt.toISOString() : null,
    escalated_at: issue.escalatedAt ? issue.escalatedAt.toISOString() : null,
    acknowledged_at: issue.acknowledgedAt ? issue.acknowledgedAt.toISOString() : null,
    resolved_at: issue.resolvedAt ? issue.resolvedAt.toISOString() : null,
    created_at: issue.createdAt.toISOString(),
  };
}

interface StaffIssueDeps {
  pool: Pool;
  send: SendEmail;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function issueRoutes(server: FastifyInstance, { pool, send, hotel, now }: StaffIssueDeps) {
  const work = [hotel, requireStaff(pool, 'workIssues', now)];
  const setup = [hotel, requireStaff(pool, 'seeSetup', now)];

  // Lists reported issues for the active hotel. Housekeeping only sees housekeeping or emergency issues without guest PII (12.3.2).
  server.get('/admin/issues', { preHandler: work }, async (request, reply) => {
    const parsed = listIssuesQuery.safeParse(request.query);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));
    const staff = request.staff as Staff;
    const isHousekeeping = staff.role === 'housekeeping';

    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, staff);
      if (!current) return null;

      const conditions = [eq(departmentIssues.propertyId, current.id)];
      if (parsed.data.department) conditions.push(eq(departmentIssues.department, parsed.data.department));
      if (parsed.data.status) conditions.push(eq(departmentIssues.status, parsed.data.status));
      if (parsed.data.severity) conditions.push(eq(departmentIssues.severity, parsed.data.severity));
      if (isHousekeeping) {
        const scoped = or(
          eq(departmentIssues.department, 'housekeeping'),
          sql`'housekeeping' = ANY(${departmentIssues.notifyDepartments})`,
          eq(departmentIssues.severity, 'emergency'),
        );
        if (scoped) conditions.push(scoped);
      }

      const items = await tx
        .select()
        .from(departmentIssues)
        .where(and(...conditions))
        .orderBy(desc(departmentIssues.createdAt), desc(departmentIssues.id))
        .limit(100);

      return { hotel: { id: current.id, name: current.name }, items };
    });

    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return {
      hotel: found.hotel,
      items: found.items.map((item) => serializeIssue(item, isHousekeeping)),
    };
  });

  // Reports an issue (from staff or internal AI Concierge workflow) and triggers immediate department notification when outside quiet hours.
  server.post('/admin/issues', { preHandler: work }, async (request, reply) => {
    const parsed = createIssueBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const time = now();
    const headerKey =
      typeof request.headers['idempotency-key'] === 'string' ? request.headers['idempotency-key'].trim() : '';
    const sourceRef = parsed.data.source_ref ?? (headerKey || undefined);

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const current = await currentHotel(tx, staff);
      if (!current) return { kind: 'no_hotel' as const };

      if (parsed.data.unit_id !== undefined) {
        const [unit] = await tx
          .select({ id: units.id })
          .from(units)
          .where(and(eq(units.id, parsed.data.unit_id), eq(units.propertyId, current.id)))
          .limit(1);
        if (!unit) return { kind: 'bad_field' as const, field: 'unit_id' };
      }

      if (parsed.data.reservation_id !== undefined) {
        const [booking] = await tx
          .select({ id: reservations.id })
          .from(reservations)
          .where(and(eq(reservations.id, parsed.data.reservation_id), eq(reservations.propertyId, current.id)))
          .limit(1);
        if (!booking) return { kind: 'bad_field' as const, field: 'reservation_id' };
      }

      const created = await reportDepartmentIssueInTx(tx, {
        accountId,
        propertyId: current.id,
        reservationId: parsed.data.reservation_id ?? null,
        unitId: parsed.data.unit_id ?? null,
        source: parsed.data.source,
        sourceRef,
        category: parsed.data.category,
        department: parsed.data.department,
        severity: parsed.data.severity,
        emergency: parsed.data.emergency,
        title: parsed.data.title,
        summary: parsed.data.summary,
        createdBy: staff.userId,
        now: time,
      });
      return { kind: 'ok' as const, ...created };
    });

    if (outcome.kind === 'no_hotel') return reply.code(404).send({ code: ERROR_CODES.notFound });
    if (outcome.kind === 'bad_field') return sendInvalid(reply, [outcome.field]);

    if (outcome.shouldNotifyNow) {
      await dispatchDepartmentIssueNotification({ pool, send }, accountId, outcome.issue.id, time, (err, msg) =>
        request.log.error({ errorName: err.name }, msg),
      );
    }

    return reply.code(outcome.created ? 201 : 200).send({
      issue: serializeIssue(outcome.issue, staff.role === 'housekeeping'),
      held_for_quiet_hours: outcome.heldForQuietHours,
    });
  });

  // Acknowledges, starts, resolves or cancels a department issue.
  server.patch('/admin/issues/:id', { preHandler: work }, async (request, reply) => {
    const params = issueIdParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = updateIssueBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const time = now();

    const updated = await withAccount(pool, accountId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(departmentIssues)
        .where(eq(departmentIssues.id, params.data.id))
        .limit(1);
      if (!existing || !canSeeHotel(staff.propertyScope, existing.propertyId)) return null;
      if (
        staff.role === 'housekeeping' &&
        existing.department !== 'housekeeping' &&
        !existing.notifyDepartments.includes('housekeeping') &&
        existing.severity !== 'emergency'
      ) {
        return 'forbidden' as const;
      }
      return updateIssueStatusInTx(tx, {
        accountId,
        issueId: existing.id,
        status: parsed.data.status,
        actorUserId: staff.userId,
        now: time,
      });
    });

    if (updated === 'forbidden') return reply.code(403).send({ code: ERROR_CODES.forbidden });
    if (!updated) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return { issue: serializeIssue(updated, staff.role === 'housekeeping') };
  });

  // Lists per-department notification routing rules for the current hotel (owner and manager).
  server.get('/admin/department-routing', { preHandler: setup }, async (request, reply) => {
    const found = await withAccount(pool, request.accountId as number, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;
      const rows = await tx
        .select()
        .from(departmentNotificationRules)
        .where(eq(departmentNotificationRules.propertyId, current.id))
        .orderBy(asc(departmentNotificationRules.department));
      return { hotel: { id: current.id, name: current.name }, rows };
    });
    if (!found) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const byDept = new Map(found.rows.map((row) => [row.department, row]));
    return {
      hotel: found.hotel,
      rules: DEPARTMENTS.map((department) => {
        const custom = byDept.get(department);
        return {
          department,
          notify_roles: custom?.notifyRoles.length ? custom.notifyRoles : [...DEFAULT_DEPARTMENT_ROLES[department]],
          extra_emails: custom?.extraEmails ?? [],
          whatsapp_e164: custom?.whatsappE164 ?? null,
          quiet_hours_start: custom ? custom.quietHoursStart.slice(0, 5) : DEFAULT_QUIET_HOURS_START,
          quiet_hours_end: custom ? custom.quietHoursEnd.slice(0, 5) : DEFAULT_QUIET_HOURS_END,
          sla_minutes_override: custom?.slaMinutesOverride ?? null,
          is_active: custom?.isActive ?? true,
        };
      }),
    };
  });

  // Saves a hotel's notification routing rule for 1 department (owner and manager).
  server.put('/admin/department-routing/:department', { preHandler: setup }, async (request, reply) => {
    const params = departmentParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.notFound });
    const parsed = routingRuleBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    let normalizedWhatsapp: string | null = null;
    if (parsed.data.whatsapp_e164) {
      normalizedWhatsapp = normalizePhone(parsed.data.whatsapp_e164);
      if (!normalizedWhatsapp) return sendInvalid(reply, ['whatsapp_e164']);
    }

    const accountId = request.accountId as number;
    const time = now();
    const saved = await withAccount(pool, accountId, async (tx) => {
      const current = await currentHotel(tx, request.staff as Staff);
      if (!current) return null;

      const [before] = await tx
        .select()
        .from(departmentNotificationRules)
        .where(
          and(
            eq(departmentNotificationRules.propertyId, current.id),
            eq(departmentNotificationRules.department, params.data.department),
          ),
        )
        .limit(1);

      const nextValues = {
        notifyRoles: [...new Set(parsed.data.notify_roles)],
        extraEmails: [...new Set(parsed.data.extra_emails)],
        whatsappE164: normalizedWhatsapp,
        quietHoursStart: parsed.data.quiet_hours_start,
        quietHoursEnd: parsed.data.quiet_hours_end,
        slaMinutesOverride: parsed.data.sla_minutes_override ?? null,
        isActive: parsed.data.is_active,
        updatedAt: time,
      };

      const [row] = before
        ? await tx
            .update(departmentNotificationRules)
            .set(nextValues)
            .where(eq(departmentNotificationRules.id, before.id))
            .returning()
        : await tx
            .insert(departmentNotificationRules)
            .values({
              accountId,
              propertyId: current.id,
              department: params.data.department,
              ...nextValues,
              createdAt: time,
            })
            .returning();

      if (row) {
        await recordChange(
          tx,
          request,
          { action: 'department_routing.updated', subject: 'department_routing', id: row.id },
          before
            ? {
                department: before.department,
                notify_roles: before.notifyRoles,
                extra_emails: before.extraEmails,
                quiet_hours_start: before.quietHoursStart.slice(0, 5),
                quiet_hours_end: before.quietHoursEnd.slice(0, 5),
                sla_minutes_override: before.slaMinutesOverride,
                is_active: before.isActive,
              }
            : {},
          {
            department: row.department,
            notify_roles: row.notifyRoles,
            extra_emails: row.extraEmails,
            quiet_hours_start: row.quietHoursStart.slice(0, 5),
            quiet_hours_end: row.quietHoursEnd.slice(0, 5),
            sla_minutes_override: row.slaMinutesOverride,
            is_active: row.isActive,
          },
        );
      }

      return row;
    });

    if (!saved) return reply.code(404).send({ code: ERROR_CODES.notFound });
    return {
      rule: {
        department: saved.department,
        notify_roles: saved.notifyRoles,
        extra_emails: saved.extraEmails,
        whatsapp_e164: saved.whatsappE164,
        quiet_hours_start: saved.quietHoursStart.slice(0, 5),
        quiet_hours_end: saved.quietHoursEnd.slice(0, 5),
        sla_minutes_override: saved.slaMinutesOverride,
        is_active: saved.isActive,
      },
    };
  });
}

interface PublicIssueDeps {
  pool: Pool;
  send: SendEmail;
  baseDomain: string;
  now: () => Date;
}

/**
 * Guest Stay Portal / AI Concierge issue reporting endpoint scoped to a verified booking token (20.5.6, 14.8).
 */
export function publicIssueRoutes(server: FastifyInstance, { pool, send, baseDomain, now }: PublicIssueDeps) {
  server.post('/public/bookings/:token/issues', async (request, reply) => {
    const params = tokenParams.safeParse(request.params);
    if (!params.success) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const parsed = publicIssueBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    const tokenHash = hashLinkSecret(params.data.token);
    const time = now();
    const headerKey =
      typeof request.headers['idempotency-key'] === 'string' ? request.headers['idempotency-key'].trim() : '';
    const sourceRef = parsed.data.source_ref ?? (headerKey || undefined);

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const [resv] = await tx
        .select({ id: reservations.id, propertyId: reservations.propertyId, status: reservations.status })
        .from(reservations)
        .where(eq(reservations.stayPortalTokenHash, tokenHash))
        .limit(1);
      if (!resv) return null;

      const [firstItem] = await tx
        .select({ unitId: reservationItems.unitId })
        .from(reservationItems)
        .where(and(eq(reservationItems.reservationId, resv.id), eq(reservationItems.status, 'active')))
        .orderBy(asc(reservationItems.id))
        .limit(1);

      return reportDepartmentIssueInTx(tx, {
        accountId,
        propertyId: resv.propertyId,
        reservationId: resv.id,
        unitId: firstItem?.unitId ?? null,
        source: parsed.data.source,
        sourceRef,
        category: parsed.data.category,
        department: parsed.data.department,
        severity: parsed.data.severity,
        emergency: parsed.data.emergency,
        title: parsed.data.title,
        summary: parsed.data.summary,
        now: time,
      });
    });

    if (!outcome) return reply.code(404).send({ code: ERROR_CODES.linkInvalid });

    if (outcome.shouldNotifyNow) {
      await dispatchDepartmentIssueNotification({ pool, send }, accountId, outcome.issue.id, time, (err, msg) =>
        request.log.error({ errorName: err.name }, msg),
      );
    }

    return reply
      .code(outcome.created ? 201 : 200)
      .header('cache-control', 'no-store')
      .send({
        issue_id: outcome.issue.id,
        category: outcome.issue.category,
        department: outcome.issue.department,
        notified_departments: outcome.issue.notifyDepartments.length
          ? outcome.issue.notifyDepartments
          : [outcome.issue.department],
        severity: outcome.issue.severity,
        is_emergency: outcome.issue.severity === 'emergency',
        status: outcome.issue.status,
        held_for_quiet_hours: outcome.heldForQuietHours,
        sla_due_at: outcome.issue.slaDueAt.toISOString(),
      });
  });
}
