// Timed department issue notification jobs (every 60s):
// 1) Release quiet-hours held issues at 07:05 hotel time and retry any failed immediate sends (M51/M52).
// 2) Escalate unacknowledged issues past their SLA deadline to owner and manager (M53).
import {
  claimIssueEscalationInTx,
  listActiveAccountIds,
  listDueIssueNotificationsInTx,
  listOverdueIssuesForEscalationInTx,
  loadIssueDispatchBundleInTx,
  logEmailMessageInTx,
  markIssueNotifiedInTx,
  type Pool,
  withAccount,
} from '@rezervate/db';
import {
  type Department,
  formatIssueEmail,
  type IssueCategory,
  type IssueSeverity,
  type IssueSource,
} from '@rezervate/domain';
import type { SendEmail } from '@rezervate/integrations';

async function sendLoggedEmail(
  pool: Pool,
  send: SendEmail,
  accountId: number,
  templateKey: string,
  email: { to: string; subject: string; text: string },
): Promise<boolean> {
  let failure: Error | undefined;
  try {
    // Strictly outside DB transactions (project rule 4).
    await send(email);
  } catch (err) {
    failure = err as Error;
  }
  await withAccount(pool, accountId, (tx) =>
    logEmailMessageInTx(tx, {
      accountId,
      recipient: email.to,
      templateKey,
      status: failure ? 'failed' : 'sent',
      ...(failure ? { errorMessage: failure.name } : {}),
    }),
  );
  return !failure;
}

/** Dispatches due department issue alerts (including 07:05 quiet-hours releases and retries). */
export async function dispatchDueIssueNotificationsJob(
  pool: Pool,
  send: SendEmail,
  now = new Date(),
): Promise<{ notifiedIssues: number; sentEmails: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let notifiedIssues = 0;
  let sentEmails = 0;

  for (const accountId of accountIds) {
    const dueIds = await withAccount(pool, accountId, (tx) => listDueIssueNotificationsInTx(tx, now));

    for (const issueId of dueIds) {
      const bundle = await withAccount(pool, accountId, (tx) => loadIssueDispatchBundleInTx(tx, issueId));
      if (!bundle || bundle.issue.notifiedAt !== null) continue;

      const template = bundle.issue.severity === 'emergency' ? 'M52' : 'M51';
      let delivered = 0;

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
        if (await sendLoggedEmail(pool, send, accountId, template, { to: recipient.email, ...email })) {
          delivered += 1;
          sentEmails += 1;
        }
      }

      if (bundle.recipients.length === 0 || delivered > 0) {
        await withAccount(pool, accountId, (tx) => markIssueNotifiedInTx(tx, issueId, now));
        notifiedIssues += 1;
      }
    }
  }

  return { notifiedIssues, sentEmails };
}

/** Escalates unacknowledged open issues past their SLA deadline to owner and manager (M53). */
export async function escalateOverdueIssuesJob(
  pool: Pool,
  send: SendEmail,
  now = new Date(),
): Promise<{ escalatedIssues: number; sentEmails: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let escalatedIssues = 0;
  let sentEmails = 0;

  for (const accountId of accountIds) {
    const overdueIds = await withAccount(pool, accountId, (tx) => listOverdueIssuesForEscalationInTx(tx, now));

    for (const issueId of overdueIds) {
      const bundle = await withAccount(pool, accountId, (tx) => claimIssueEscalationInTx(tx, accountId, issueId, now));
      if (!bundle) continue;
      escalatedIssues += 1;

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
          hideGuestPii: false,
          escalation: true,
        });
        if (await sendLoggedEmail(pool, send, accountId, 'M53', { to: recipient.email, ...email })) {
          sentEmails += 1;
        }
      }
    }
  }

  return { escalatedIssues, sentEmails };
}
