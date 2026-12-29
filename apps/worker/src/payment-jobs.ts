// Timed payment maintenance jobs (3.5.18, 3.5.19, 3.5.21, 3.5.22, T-46, T-48):
// 1) Release expired unpaid holds every 60 seconds (frees nights, returns voucher use, closes open payment links).
// 2) Send M02 payment reminder once when an unpaid hold is older than 3 minutes.
// 3) Reconcile expired pending payment links with the gateway at +5m, +30m and +6h after link expiry.
import {
  incrementPaymentStatusChecksInTx,
  type Keys,
  listActiveAccountIds,
  listActiveStaffEmailsInTx,
  listDuePaymentRemindersInTx,
  listPaymentsDueForStatusCheckInTx,
  logEmailMessageInTx,
  markPaymentReminderSentInTx,
  type Pool,
  releaseExpiredHoldsInTx,
  settleGatewayPaymentInTx,
  withAccount,
} from '@rezervate/db';
import {
  defaultPaymentGateways,
  type PaymentEnvironment,
  type PaymentGatewayRegistry,
  type SendEmail,
} from '@rezervate/integrations';

function formatIdr(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('en-US')}`;
}

async function sendLoggedEmail(
  pool: Pool,
  send: SendEmail,
  accountId: number,
  templateKey: string,
  email: { to: string; subject: string; text: string },
) {
  let failure: Error | undefined;
  try {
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
}

/** Job 1 (every 60s): releases expired unpaid holds across all active businesses (3.5.18, 3.5.19, T-46). */
export async function releaseExpiredHoldsJob(pool: Pool, now = new Date()): Promise<{ released: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let released = 0;
  for (const accountId of accountIds) {
    const { releasedIds } = await withAccount(pool, accountId, (tx) => releaseExpiredHoldsInTx(tx, null, now));
    released += releasedIds.length;
  }
  return { released };
}

/** Job 2 (every 60s): sends M02 one time for each unpaid hold older than 3 minutes (3.5.21, T-48). */
export async function sendPaymentRemindersJob(
  pool: Pool,
  send: SendEmail,
  now = new Date(),
): Promise<{ sent: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let sent = 0;

  for (const accountId of accountIds) {
    const due = await withAccount(pool, accountId, (tx) => listDuePaymentRemindersInTx(tx, now));

    // Send emails strictly outside DB transactions, then mark paymentReminderSentAt so M02 goes out once.
    for (const item of due) {
      const isId = item.guestLocale.startsWith('id');
      const subject = isId
        ? `Tautan pembayaran untuk reservasi ${item.reference}`
        : `Payment link for booking ${item.reference}`;
      const linkLine = item.checkoutUrl ? `\n${item.checkoutUrl}` : '';
      const text = isId
        ? `Halo ${item.guestName},\n\nKamar Anda untuk reservasi ${item.reference} ditahan sampai ${item.holdExpiresAt.toISOString()}.\nJumlah yang perlu dibayar: ${formatIdr(item.amountDueNowIdr)}.${linkLine}`
        : `Hi ${item.guestName},\n\nYour room hold for booking ${item.reference} ends at ${item.holdExpiresAt.toISOString()}.\nAmount due: ${formatIdr(item.amountDueNowIdr)}.${linkLine}`;
      await sendLoggedEmail(pool, send, accountId, 'M02', { to: item.guestEmail, subject, text });
      await withAccount(pool, accountId, (tx) => markPaymentReminderSentInTx(tx, item.reservationId, now));
      sent += 1;
    }
  }
  return { sent };
}

/**
 * Job 3 (every 60s): asks the payment gateway for status of expired links with no webhook at +5m, +30m and +6h (3.5.22, T-48).
 * Calls the gateway outside DB transactions; if paid, runs the same atomic settlement logic as H01.
 */
export async function reconcilePendingPaymentsJob(
  pool: Pool,
  encKeys: Keys,
  send: SendEmail,
  paymentGateways: PaymentGatewayRegistry = defaultPaymentGateways(),
  now = new Date(),
): Promise<{ checked: number; settled: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let checked = 0;
  let settled = 0;

  for (const accountId of accountIds) {
    const candidates = await withAccount(pool, accountId, (tx) =>
      listPaymentsDueForStatusCheckInTx(tx, accountId, encKeys, now),
    );

    for (const item of candidates) {
      const adapter = paymentGateways.get(item.provider);
      if (!adapter) continue;

      let statusResult: Awaited<ReturnType<typeof adapter.getPaymentStatus>>;
      try {
        statusResult = await adapter.getPaymentStatus(
          item.environment as PaymentEnvironment,
          item.plainKeys,
          item.invoiceNumber,
        );
      } catch {
        continue;
      }

      checked += 1;
      await withAccount(pool, accountId, (tx) =>
        incrementPaymentStatusChecksInTx(tx, item.paymentId, item.statusChecksDone + 1),
      );

      if (statusResult.status === 'paid') {
        const outcome = await withAccount(pool, accountId, (tx) =>
          settleGatewayPaymentInTx(tx, {
            accountId,
            provider: item.provider,
            invoiceNumber: item.invoiceNumber,
            status: 'paid',
            paidAmountIdr: statusResult.paidAmountIdr ?? item.amountIdr,
            providerTxnId: statusResult.providerTxnId ?? item.invoiceNumber,
            sanitizedPayload: statusResult.sanitizedPayload ?? {},
            now,
          }),
        );
        if (
          outcome.kind === 'confirmed' ||
          outcome.kind === 'paid_needs_rebooking' ||
          outcome.kind === 'payment_recorded'
        ) {
          settled += 1;
        }
        if (outcome.kind === 'confirmed') {
          if (outcome.guestEmail) {
            await sendLoggedEmail(pool, send, accountId, 'M01', {
              to: outcome.guestEmail,
              subject: `Booking confirmed: ${outcome.reference}`,
              text: `Hi ${outcome.guestName},\n\nYour booking ${outcome.reference} is confirmed (Receipt ${outcome.receiptNumber}).`,
            });
          }
          const staffEmails = await withAccount(pool, accountId, (tx) =>
            listActiveStaffEmailsInTx(tx, ['owner', 'manager', 'reservations']),
          );
          for (const to of staffEmails) {
            await sendLoggedEmail(pool, send, accountId, 'M17', {
              to,
              subject: `New booking ${outcome.reference}`,
              text: `${outcome.guestName} booked ${outcome.reference}. Paid: ${formatIdr(outcome.paidAmountIdr)} (Receipt ${outcome.receiptNumber}).`,
            });
          }
        } else if (outcome.kind === 'paid_needs_rebooking') {
          const staffEmails = await withAccount(pool, accountId, (tx) =>
            listActiveStaffEmailsInTx(tx, ['owner', 'manager']),
          );
          for (const to of staffEmails) {
            await sendLoggedEmail(pool, send, accountId, 'M08', {
              to,
              subject: `Room needed for paid booking ${outcome.reference}`,
              text: `${outcome.guestName} paid ${formatIdr(outcome.paidAmountIdr)} after the hold expired and no room is free.`,
            });
          }
        }
      }
    }
  }

  return { checked, settled };
}
