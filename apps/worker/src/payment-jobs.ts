// Timed payment maintenance jobs (3.5.18, 3.5.19, 3.5.21, 3.5.22, 4.3.5 to 4.3.9, T-46, T-48, T-77):
// 1) Release expired unpaid holds every 60 seconds (frees nights, returns voucher use, closes open payment links).
// 2) Send M02 payment reminder once when an unpaid hold is older than 3 minutes.
// 3) Reconcile expired pending payment links with the gateway at +5m, +30m and +6h after link expiry.
// 4) Send M15 balance reminders hourly at 09:00 hotel time: 3 days before due date and on due date.
// 5) Create overdue balance staff alerts daily at 10:00 hotel time on the day after due date (never auto-cancels).
import {
  createOverdueBalanceAlertsInTx,
  incrementPaymentStatusChecksInTx,
  type Keys,
  listActiveAccountIds,
  listActiveStaffEmailsInTx,
  listDueBalanceRemindersInTx,
  listDuePaymentRemindersInTx,
  listPaymentsDueForStatusCheckInTx,
  logEmailMessageInTx,
  markBalanceReminderSentInTx,
  markPaymentReminderSentInTx,
  openValue,
  type Pool,
  releaseExpiredHoldsInTx,
  settleGatewayPaymentInTx,
  updateMessageLogStatusInTx,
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

function buildBookingLink(
  webUrl: string,
  baseDomain: string,
  account: { slug: string; customDomain: string | null },
  token: string | null,
): string {
  const base = new URL('/', webUrl);
  base.hostname = account.customDomain ?? `${account.slug}.${baseDomain}`;
  return token ? `${base.origin}/booking/result?token=${encodeURIComponent(token)}` : `${base.origin}/booking/result`;
}

async function sendLoggedEmail(
  pool: Pool,
  send: SendEmail,
  accountId: number,
  templateKey: string,
  email: { to: string; subject: string; text: string },
  meta?: { reservationId?: number | null; sendKey?: string },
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
      reservationId: meta?.reservationId ?? null,
      recipient: email.to,
      templateKey,
      status: failure ? 'failed' : 'sent',
      ...(meta?.sendKey ? { sendKey: meta.sendKey } : {}),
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
      await sendLoggedEmail(
        pool,
        send,
        accountId,
        'M02',
        { to: item.guestEmail, subject, text },
        { reservationId: item.reservationId },
      );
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
  web = { webUrl: 'http://localhost:3000', baseDomain: 'localhost' },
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
              text: `Hi ${outcome.guestName},\n\nYour booking ${outcome.reference} is confirmed (Receipt ${outcome.receiptNumber ?? '-'}).`,
            });
          }
          const staffEmails = await withAccount(pool, accountId, (tx) =>
            listActiveStaffEmailsInTx(tx, ['owner', 'manager', 'reservations']),
          );
          for (const to of staffEmails) {
            await sendLoggedEmail(pool, send, accountId, 'M17', {
              to,
              subject: `New booking ${outcome.reference}`,
              text: `${outcome.guestName} booked ${outcome.reference}. Paid: ${formatIdr(outcome.paidAmountIdr)} (Receipt ${outcome.receiptNumber ?? '-'}).`,
            });
          }
        } else if (outcome.kind === 'payment_recorded' && outcome.guestEmail) {
          let token: string | null = null;
          if (outcome.bookingTokenEnc) {
            try {
              token = openValue(encKeys, outcome.bookingTokenEnc, {
                table: 'reservations',
                column: 'stay_portal_token_enc',
                accountId,
                rowId: outcome.reservationId,
              });
            } catch {
              token = null;
            }
          }
          const link = outcome.accountSlug
            ? buildBookingLink(
                web.webUrl,
                web.baseDomain,
                { slug: outcome.accountSlug, customDomain: outcome.customDomain ?? null },
                token,
              )
            : '';
          const isId = outcome.guestLocale.startsWith('id');
          const mail = {
            to: outcome.guestEmail,
            subject: isId
              ? `Pembayaran diterima untuk reservasi ${outcome.reference}`
              : `Payment received for booking ${outcome.reference}`,
            text: isId
              ? `Halo ${outcome.guestName},\n\nKami menerima pembayaran ${formatIdr(outcome.paidAmountIdr)} untuk reservasi ${outcome.reference}.\nNomor kwitansi: ${outcome.receiptNumber ?? '-'}\nSisa tagihan: ${formatIdr(outcome.balanceIdr)}.${link ? `\n${link}` : ''}`
              : `Hi ${outcome.guestName},\n\nWe received ${formatIdr(outcome.paidAmountIdr)} for booking ${outcome.reference}.\nReceipt number: ${outcome.receiptNumber ?? '-'}\nBalance remaining: ${formatIdr(outcome.balanceIdr)}.${link ? `\n${link}` : ''}`,
          };
          if (outcome.queuedMessageId) {
            let failure: Error | undefined;
            try {
              await send(mail);
            } catch (err) {
              failure = err as Error;
            }
            await withAccount(pool, accountId, (tx) =>
              updateMessageLogStatusInTx(
                tx,
                outcome.queuedMessageId as number,
                failure ? 'failed' : 'sent',
                failure?.name,
              ),
            );
          } else {
            await sendLoggedEmail(pool, send, accountId, 'M03', mail, { reservationId: outcome.reservationId });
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

/**
 * Job 4 (hourly): sends M15 at 09:00 hotel time 3 days before due date and on the due date (4.3.5 to 4.3.7, T-77).
 * Paid parts and cancelled bookings never receive a reminder.
 */
export async function sendBalanceRemindersJob(
  pool: Pool,
  encKeys: Keys,
  send: SendEmail,
  now = new Date(),
  web = { webUrl: 'http://localhost:3000', baseDomain: 'localhost' },
): Promise<{ sent: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let sent = 0;

  for (const accountId of accountIds) {
    const due = await withAccount(pool, accountId, (tx) => listDueBalanceRemindersInTx(tx, accountId, encKeys, now));

    for (const item of due) {
      const link = buildBookingLink(
        web.webUrl,
        web.baseDomain,
        { slug: item.accountSlug, customDomain: item.customDomain },
        item.bookingToken,
      );
      const isId = item.guestLocale.startsWith('id');
      const subject = isId
        ? `Pengingat pelunasan untuk reservasi ${item.reference}`
        : `Balance payment reminder for booking ${item.reference}`;
      const text = isId
        ? `Halo ${item.guestName},\n\nSisa pembayaran sebesar ${formatIdr(item.amountIdr)} untuk reservasi ${item.reference} jatuh tempo pada ${item.dueDate}.\nBayar lewat halaman reservasi Anda:\n${link}`
        : `Hi ${item.guestName},\n\nYour balance payment of ${formatIdr(item.amountIdr)} for booking ${item.reference} is due on ${item.dueDate}.\nPay on your booking page:\n${link}`;

      await sendLoggedEmail(
        pool,
        send,
        accountId,
        'M15',
        { to: item.guestEmail, subject, text },
        { reservationId: item.reservationId, sendKey: `M15:${item.scheduleId}:${item.milestone}` },
      );
      await withAccount(pool, accountId, (tx) => markBalanceReminderSentInTx(tx, item.scheduleId, item.milestone, now));
      sent += 1;
    }
  }
  return { sent };
}

/**
 * Job 5 (hourly / daily at 10:00 hotel time): creates 1 staff alert per overdue open part on the day after due date (4.3.8, 4.3.9, T-77).
 * Never cancels a booking.
 */
export async function alertOverdueBalancesJob(pool: Pool, now = new Date()): Promise<{ alerted: number }> {
  const accountIds = await listActiveAccountIds(pool);
  let alerted = 0;
  for (const accountId of accountIds) {
    const res = await withAccount(pool, accountId, (tx) => createOverdueBalanceAlertsInTx(tx, accountId, now));
    alerted += res.alerted;
  }
  return { alerted };
}
