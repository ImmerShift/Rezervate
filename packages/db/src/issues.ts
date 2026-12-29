// Atomic DB operations for department-routed issues, recipient lookup and SLA escalation.
// External email/WhatsApp sends always happen strictly outside these transactions.
import {
  computeIssueSchedule,
  type Department,
  type IssueCategory,
  type IssueSeverity,
  type IssueSource,
  type IssueStatus,
  type ResolvedRecipient,
  type Role,
  resolveIssueRecipients,
  routeReportedIssue,
  scrubCardNumbers,
  toAlertSeverity,
} from '@rezervate/domain';
import { and, asc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import {
  accounts,
  activityLogs,
  departmentIssues,
  departmentNotificationRules,
  guests,
  properties,
  reservations,
  staffAlerts,
  units,
  users,
} from './schema.ts';
import type { Transaction } from './tenant.ts';

export interface ReportDepartmentIssueInput {
  accountId: number;
  propertyId: number;
  reservationId?: number | null;
  unitId?: number | null;
  source: IssueSource;
  sourceRef?: string | null;
  category?: IssueCategory;
  department?: Department;
  severity?: IssueSeverity;
  emergency?: boolean;
  title: string;
  summary?: string;
  createdBy?: number | null;
  now: Date;
}

export type DepartmentIssueRow = typeof departmentIssues.$inferSelect;

export interface ReportDepartmentIssueResult {
  created: boolean;
  issue: DepartmentIssueRow;
  heldForQuietHours: boolean;
  shouldNotifyNow: boolean;
}

export interface IssueDispatchBundle {
  issue: DepartmentIssueRow;
  hotelName: string;
  unitLabel: string | null;
  bookingReference: string | null;
  guestName: string | null;
  recipients: ResolvedRecipient[];
  whatsappTargets: string[];
}

/**
 * Records a reported issue idempotently, computes its department, quiet-hours release time and SLA deadline,
 * and opens a linked staff_alerts row for the hotel screen.
 */
export async function reportDepartmentIssueInTx(
  tx: Transaction,
  input: ReportDepartmentIssueInput,
): Promise<ReportDepartmentIssueResult> {
  const sourceRef = input.sourceRef?.trim() || null;
  if (sourceRef) {
    const [existing] = await tx
      .select()
      .from(departmentIssues)
      .where(and(eq(departmentIssues.source, input.source), eq(departmentIssues.sourceRef, sourceRef)))
      .limit(1);
    if (existing) {
      return {
        created: false,
        issue: existing,
        heldForQuietHours: existing.notifyAfterAt.getTime() > input.now.getTime(),
        shouldNotifyNow: false,
      };
    }
  }

  const cleanTitle = scrubCardNumbers(input.title.trim()).slice(0, 160);
  const cleanSummary = scrubCardNumbers((input.summary ?? '').trim());
  const decision = routeReportedIssue({
    category: input.category,
    department: input.department,
    severity: input.severity,
    emergency: input.emergency,
    text: `${cleanTitle} ${cleanSummary}`,
  });

  const [account] = await tx.select({ timezone: accounts.timezone }).from(accounts).limit(1);
  const timeZone = account?.timezone ?? 'Asia/Makassar';

  const [rule] = await tx
    .select()
    .from(departmentNotificationRules)
    .where(
      and(
        eq(departmentNotificationRules.propertyId, input.propertyId),
        eq(departmentNotificationRules.department, decision.department),
      ),
    )
    .limit(1);

  const slaMinutes = rule?.isActive && rule.slaMinutesOverride ? rule.slaMinutesOverride : decision.slaMinutes;
  const schedule = computeIssueSchedule({
    now: input.now,
    timeZone,
    severity: decision.severity,
    slaMinutes,
    quietHoursStart: rule?.isActive ? rule.quietHoursStart : undefined,
    quietHoursEnd: rule?.isActive ? rule.quietHoursEnd : undefined,
  });

  const [issue] = await tx
    .insert(departmentIssues)
    .values({
      accountId: input.accountId,
      propertyId: input.propertyId,
      reservationId: input.reservationId ?? null,
      unitId: input.unitId ?? null,
      source: input.source,
      sourceRef,
      category: decision.category,
      department: decision.department,
      notifyDepartments: [...decision.notifyDepartments],
      severity: decision.severity,
      title: cleanTitle,
      summary: cleanSummary,
      status: 'open',
      slaDueAt: schedule.slaDueAt,
      notifyAfterAt: schedule.notifyAfterAt,
      createdBy: input.createdBy ?? null,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning();
  if (!issue) throw new Error('Failed to create department issue.');

  await tx.insert(staffAlerts).values({
    accountId: input.accountId,
    propertyId: input.propertyId,
    reservationId: input.reservationId ?? null,
    alertType: 'department_issue',
    department: decision.department,
    severity: toAlertSeverity(decision.severity),
    title: cleanTitle,
    details: {
      issue_id: issue.id,
      department: decision.department,
      notify_departments: decision.notifyDepartments,
      category: decision.category,
      source: input.source,
      unit_id: input.unitId ?? null,
      sla_due_at: schedule.slaDueAt.toISOString(),
      held_for_quiet_hours: schedule.heldForQuietHours,
    },
    createdAt: input.now,
  });

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.createdBy ?? null,
    actorType: input.createdBy ? 'staff' : input.source === 'guest_guide' ? 'guest' : 'system',
    action: 'issue.reported',
    subjectType: 'department_issue',
    subjectId: issue.id,
    metadata: {
      source: input.source,
      category: decision.category,
      department: decision.department,
      notify_departments: decision.notifyDepartments,
      severity: decision.severity,
      held_for_quiet_hours: schedule.heldForQuietHours,
    },
  });

  return {
    created: true,
    issue,
    heldForQuietHours: schedule.heldForQuietHours,
    shouldNotifyNow: schedule.notifyAfterAt.getTime() <= input.now.getTime(),
  };
}

/** Loads context and resolved department recipients for sending notifications outside the transaction. */
export async function loadIssueDispatchBundleInTx(
  tx: Transaction,
  issueId: number,
): Promise<IssueDispatchBundle | null> {
  const [issue] = await tx.select().from(departmentIssues).where(eq(departmentIssues.id, issueId)).limit(1);
  if (!issue) return null;

  const [hotel] = await tx
    .select({ name: properties.name })
    .from(properties)
    .where(eq(properties.id, issue.propertyId))
    .limit(1);

  let unitLabel: string | null = null;
  if (issue.unitId !== null) {
    const [unit] = await tx
      .select({ code: units.code, name: units.name })
      .from(units)
      .where(eq(units.id, issue.unitId))
      .limit(1);
    if (unit) unitLabel = unit.code === unit.name ? unit.name : `${unit.code} - ${unit.name}`;
  }

  let bookingReference: string | null = null;
  let guestName: string | null = null;
  if (issue.reservationId !== null) {
    const [booking] = await tx
      .select({ reference: reservations.reference, guestName: guests.fullName })
      .from(reservations)
      .innerJoin(guests, eq(guests.id, reservations.guestId))
      .where(eq(reservations.id, issue.reservationId))
      .limit(1);
    if (booking) {
      bookingReference = booking.reference;
      guestName = booking.guestName;
    }
  }

  const targetDepartments = (
    issue.notifyDepartments.length ? issue.notifyDepartments : [issue.department]
  ) as Department[];

  const ruleRows = await tx
    .select()
    .from(departmentNotificationRules)
    .where(
      and(
        eq(departmentNotificationRules.propertyId, issue.propertyId),
        inArray(departmentNotificationRules.department, targetDepartments),
      ),
    );

  const staffRows = await tx
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      department: users.department,
      propertyScope: users.propertyScope,
      unitScope: users.unitScope,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.isActive, true));

  const recipients = resolveIssueRecipients({
    department: issue.department as Department,
    notifyDepartments: targetDepartments,
    severity: issue.severity as IssueSeverity,
    propertyId: issue.propertyId,
    unitId: issue.unitId,
    staff: staffRows.map((row) => ({
      ...row,
      role: row.role as Role,
      department: (row.department as Department | null) ?? null,
    })),
    rules: ruleRows.map((rule) => ({
      department: rule.department as Department,
      notifyRoles: rule.notifyRoles as Role[],
      extraEmails: rule.extraEmails,
      isActive: rule.isActive,
    })),
  });

  const whatsappTargets = [
    ...new Set(
      ruleRows.filter((rule) => rule.isActive && rule.whatsappE164).map((rule) => rule.whatsappE164 as string),
    ),
  ];

  return {
    issue,
    hotelName: hotel?.name ?? 'Hotel',
    unitLabel,
    bookingReference,
    guestName,
    recipients,
    whatsappTargets,
  };
}

/** Lists issues whose quiet-hours hold has ended (or failed immediate dispatch) and still need notification. */
export async function listDueIssueNotificationsInTx(tx: Transaction, now: Date): Promise<number[]> {
  const rows = await tx
    .select({ id: departmentIssues.id })
    .from(departmentIssues)
    .where(
      and(
        isNull(departmentIssues.notifiedAt),
        lte(departmentIssues.notifyAfterAt, now),
        inArray(departmentIssues.status, ['open', 'acknowledged', 'in_progress']),
      ),
    )
    .orderBy(asc(departmentIssues.notifyAfterAt), asc(departmentIssues.id));
  return rows.map((row) => row.id);
}

export async function markIssueNotifiedInTx(tx: Transaction, issueId: number, now: Date): Promise<void> {
  await tx
    .update(departmentIssues)
    .set({ notifiedAt: now, updatedAt: now })
    .where(and(eq(departmentIssues.id, issueId), isNull(departmentIssues.notifiedAt)));
}

/** Lists open issues past their SLA deadline that have not yet escalated. */
export async function listOverdueIssuesForEscalationInTx(tx: Transaction, now: Date): Promise<number[]> {
  const rows = await tx
    .select({ id: departmentIssues.id })
    .from(departmentIssues)
    .where(
      and(
        eq(departmentIssues.status, 'open'),
        isNull(departmentIssues.escalatedAt),
        lte(departmentIssues.notifyAfterAt, now),
        lte(departmentIssues.slaDueAt, now),
      ),
    )
    .orderBy(asc(departmentIssues.slaDueAt), asc(departmentIssues.id));
  return rows.map((row) => row.id);
}

/**
 * Claims an overdue issue for SLA escalation atomically, opens a critical management alert,
 * and returns the owner/manager escalation bundle so emails send outside the transaction.
 */
export async function claimIssueEscalationInTx(
  tx: Transaction,
  accountId: number,
  issueId: number,
  now: Date,
): Promise<IssueDispatchBundle | null> {
  const [claimed] = await tx
    .update(departmentIssues)
    .set({ escalatedAt: now, updatedAt: now })
    .where(
      and(
        eq(departmentIssues.id, issueId),
        eq(departmentIssues.status, 'open'),
        isNull(departmentIssues.escalatedAt),
        lte(departmentIssues.slaDueAt, now),
      ),
    )
    .returning();
  if (!claimed) return null;

  await tx.insert(staffAlerts).values({
    accountId,
    propertyId: claimed.propertyId,
    reservationId: claimed.reservationId,
    alertType: 'issue_sla_breach',
    department: claimed.department,
    severity: 'critical',
    title: `SLA overdue (${claimed.department}): ${claimed.title}`.slice(0, 160),
    details: {
      issue_id: claimed.id,
      department: claimed.department,
      sla_due_at: claimed.slaDueAt.toISOString(),
    },
    createdAt: now,
  });

  await tx.insert(activityLogs).values({
    accountId,
    actorType: 'system',
    action: 'issue.escalated',
    subjectType: 'department_issue',
    subjectId: claimed.id,
    metadata: { department: claimed.department, sla_due_at: claimed.slaDueAt.toISOString() },
  });

  const bundle = await loadIssueDispatchBundleInTx(tx, claimed.id);
  if (!bundle) return null;

  const staffRows = await tx
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      department: users.department,
      propertyScope: users.propertyScope,
      unitScope: users.unitScope,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.isActive, true));

  const managers = resolveIssueRecipients({
    department: 'management',
    severity: 'high',
    propertyId: claimed.propertyId,
    unitId: null,
    staff: staffRows.map((row) => ({
      ...row,
      role: row.role as Role,
      department: null,
    })),
    rule: { notifyRoles: ['owner', 'manager'], isActive: true },
  });

  return { ...bundle, recipients: managers };
}

/** Updates issue status (acknowledge, start, resolve, cancel) and resolves linked screen alerts when closed. */
export async function updateIssueStatusInTx(
  tx: Transaction,
  input: { accountId: number; issueId: number; status: IssueStatus; actorUserId: number; now: Date },
): Promise<DepartmentIssueRow | null> {
  const [existing] = await tx.select().from(departmentIssues).where(eq(departmentIssues.id, input.issueId)).limit(1);
  if (!existing) return null;

  const isClosing = input.status === 'resolved' || input.status === 'cancelled';
  const [updated] = await tx
    .update(departmentIssues)
    .set({
      status: input.status,
      acknowledgedBy: existing.acknowledgedBy ?? input.actorUserId,
      acknowledgedAt: existing.acknowledgedAt ?? input.now,
      ...(isClosing ? { resolvedBy: input.actorUserId, resolvedAt: input.now } : {}),
      updatedAt: input.now,
    })
    .where(eq(departmentIssues.id, input.issueId))
    .returning();
  if (!updated) return null;

  if (isClosing) {
    await tx
      .update(staffAlerts)
      .set({ status: 'resolved', resolvedAt: input.now, resolvedBy: input.actorUserId })
      .where(and(eq(staffAlerts.status, 'open'), sql`${staffAlerts.details}->>'issue_id' = ${String(input.issueId)}`));
  }

  await tx.insert(activityLogs).values({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: `issue.${input.status}`,
    subjectType: 'department_issue',
    subjectId: updated.id,
    metadata: { from: existing.status, to: input.status, department: updated.department },
  });

  return updated;
}
