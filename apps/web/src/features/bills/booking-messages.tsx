'use client';

// Messages of one booking: history, state badges, bounced-email warning + update, and Send again (23.2.5, 23.2.6, 23.2.8, 23.9.2).
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Empty, Note, StatusLabel, TextField } from '@rezervate/ui';
import { useCallback, useEffect, useState } from 'react';
import { useMe } from '../staff/staff-shell.tsx';

interface BookingMessageLog {
  id: number;
  template_key: string;
  channel: string;
  recipient: string;
  status: 'queued' | 'held' | 'sent' | 'delivered' | 'read' | 'failed';
  attempts: number;
  error_message: string | null;
  fallback_note: string | null;
  created_at: string;
}

interface BookingMessagesPayload {
  guest: {
    email: string | null;
    email_bounced: boolean;
    email_bounce_reason: string | null;
  };
  messages: BookingMessageLog[];
  can_resend: boolean;
}

export function BookingMessagesCard({ bookingId }: { bookingId: number }) {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const t = words.messagesPage;

  const [data, setData] = useState<BookingMessagesPayload | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<number | null>(null);
  const [savingEmail, setSavingEmail] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/bookings/${bookingId}/messages`, { cache: 'no-store' });
    if (!res.ok) return;
    const payload = (await res.json()) as BookingMessagesPayload;
    setData(payload);
    setNewEmail(payload.guest.email ?? '');
  }, [bookingId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onResend(logId: number) {
    if (resendingId !== null) return;
    setResendingId(logId);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}/messages/${logId}/again`, { method: 'POST' });
      if (res.ok) {
        setNotice(t.resentOk);
        await load();
      }
    } finally {
      setResendingId(null);
    }
  }

  async function onUpdateEmail() {
    if (savingEmail || !newEmail.trim()) return;
    setSavingEmail(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}/guest-email`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: newEmail.trim() }),
      });
      if (res.ok) {
        setNotice(t.emailUpdated);
        await load();
      }
    } finally {
      setSavingEmail(false);
    }
  }

  if (!data) return null;

  const statusTone = (status: BookingMessageLog['status']) => {
    if (status === 'sent' || status === 'delivered' || status === 'read') return 'good' as const;
    if (status === 'queued' || status === 'held') return 'waiting' as const;
    return 'bad' as const;
  };

  return (
    <Card title={t.bookingTitle}>
      <div className="flex flex-col gap-3">
        {data.guest.email_bounced && (
          <div className="flex flex-col gap-3 rounded-md border border-error bg-error-soft/30 p-3">
            <p className="text-body font-semibold text-error">
              {fill(t.bouncedNotice, { reason: data.guest.email_bounce_reason ?? 'refused' })}
            </p>
            {data.can_resend && (
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-56 flex-1">
                  <TextField
                    label={t.updateEmailLabel}
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                </div>
                <Button kind="main" busy={savingEmail} onClick={() => void onUpdateEmail()}>
                  {t.updateEmailButton}
                </Button>
              </div>
            )}
          </div>
        )}

        {notice && <Note>{notice}</Note>}

        {data.messages.length === 0 ? (
          <Empty message={t.bookingEmpty} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-small">
              <thead>
                <tr className="border-b border-outline text-muted">
                  <th className="py-2 pr-3 font-semibold">{t.code}</th>
                  <th className="py-2 pr-3 font-semibold">{t.way}</th>
                  <th className="py-2 pr-3 font-semibold">{t.state}</th>
                  <th className="py-2 pr-3 font-semibold">{words.bills.columns.date}</th>
                  <th className="py-2 font-semibold">{words.bills.columns.actions}</th>
                </tr>
              </thead>
              <tbody>
                {data.messages.map((item) => (
                  <tr key={item.id} className="border-b border-outline/60">
                    <td className="py-2 pr-3 font-bold text-ink">{item.template_key}</td>
                    <td className="py-2 pr-3 text-ink">
                      {item.channel} ({item.recipient})
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-col gap-1">
                        <StatusLabel tone={statusTone(item.status)}>{t.statuses[item.status]}</StatusLabel>
                        {item.error_message && <span className="text-error">{item.error_message}</span>}
                        {item.fallback_note && <span className="text-muted">{item.fallback_note}</span>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 text-muted">
                      {item.created_at.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-2">
                      {data.can_resend && (
                        <Button kind="second" busy={resendingId === item.id} onClick={() => void onResend(item.id)}>
                          {t.sendAgain}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
