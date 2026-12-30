'use client';

// Staff booking requests, cancellation and link-rotation card on /admin/bookings/[id]/bill (4.1.5, 4.5.12, 4.5.15, 4.6.2, 4.6.3).
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Dialog, Empty, Note, StatusLabel, TextAreaField } from '@rezervate/ui';
import { useCallback, useEffect, useState } from 'react';
import { useMe } from '../staff/staff-shell.tsx';

interface StaffBookingRequest {
  id: number;
  requested_date: string;
  type: 'cancel' | 'change';
  message: string;
  status: 'open' | 'done' | 'declined';
  reply: string | null;
  created_at: string;
}

export function BookingRequestsCard({
  bookingId,
  bookingStatus,
  onBookingChanged,
}: {
  bookingId: number;
  bookingStatus: string;
  onBookingChanged: () => void;
}) {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const t = words.bills;
  const g = words.guest;

  const [items, setItems] = useState<StaffBookingRequest[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState<{ req: StaffBookingRequest; status: 'done' | 'declined' } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);

  const canAct = user.role === 'owner' || user.role === 'manager' || user.role === 'reservations';

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/bookings/${bookingId}/requests`, { cache: 'no-store' });
    if (!res.ok) return;
    const body = (await res.json()) as { items: StaffBookingRequest[] };
    setItems(body.items);
  }, [bookingId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSubmitClose() {
    if (!closing || busy || replyText.trim().length < 3) {
      setError(t.faultReason);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}/requests/${closing.req.id}/close`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: closing.status, reply: replyText.trim() }),
      });
      if (res.ok) {
        setClosing(null);
        setReplyText('');
        await load();
        onBookingChanged();
        return;
      }
      setError(t.errorSave);
    } finally {
      setBusy(false);
    }
  }

  async function onSubmitCancel() {
    if (busy || cancelReason.trim().length < 3) {
      setError(t.faultReason);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      if (res.ok) {
        setCancelOpen(false);
        setCancelReason('');
        await load();
        onBookingChanged();
        return;
      }
      setError(t.errorSave);
    } finally {
      setBusy(false);
    }
  }

  async function onRotateLink() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}/rotate-link`, { method: 'POST' });
      if (res.ok) {
        const body = (await res.json()) as { link_version: number };
        setNotice(fill(t.linkRotatedNotice, { version: String(body.link_version) }));
      } else {
        setError(t.errorSave);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t.requestsTitle}>
      <div className="flex flex-col gap-3">
        {canAct && (
          <div className="flex flex-wrap gap-2">
            {bookingStatus !== 'cancelled' && bookingStatus !== 'checked_out' && bookingStatus !== 'expired' && (
              <Button kind="danger" onClick={() => setCancelOpen(true)}>
                {t.cancelBookingButton}
              </Button>
            )}
            <Button kind="second" busy={busy} onClick={() => void onRotateLink()}>
              {t.rotateLinkButton}
            </Button>
          </div>
        )}

        {notice && <Note>{notice}</Note>}
        {error && <Note>{error}</Note>}

        {items.length === 0 ? (
          <Empty message={t.requestsEmpty} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-small">
              <thead>
                <tr className="border-b border-outline text-muted">
                  {/* 4.5.12 (T-100): Request date in hotel time shown FIRST. */}
                  <th className="py-2 pr-3 font-semibold">{t.requestDateCol}</th>
                  <th className="py-2 pr-3 font-semibold">{t.requestTypeCol}</th>
                  <th className="py-2 pr-3 font-semibold">{t.requestMessageCol}</th>
                  <th className="py-2 pr-3 font-semibold">{t.requestStatusCol}</th>
                  <th className="py-2 font-semibold">{t.columns.actions}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((req) => (
                  <tr key={req.id} className="border-b border-outline/60">
                    <td className="whitespace-nowrap py-2 pr-3 font-bold text-ink">{req.requested_date}</td>
                    <td className="py-2 pr-3 text-ink">
                      {req.type === 'cancel' ? g.requestTypeCancel : g.requestTypeChange}
                    </td>
                    <td className="py-2 pr-3 text-ink">
                      <p>{req.message}</p>
                      {req.reply && <p className="text-muted">{req.reply}</p>}
                    </td>
                    <td className="py-2 pr-3">
                      <StatusLabel tone={req.status === 'done' ? 'good' : req.status === 'open' ? 'waiting' : 'bad'}>
                        {g.requestStatusLabels[req.status]}
                      </StatusLabel>
                    </td>
                    <td className="py-2">
                      {canAct && req.status === 'open' && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            kind="second"
                            onClick={() => {
                              setClosing({ req, status: 'done' });
                              setReplyText('');
                            }}
                          >
                            {t.closeDoneButton}
                          </Button>
                          <Button
                            kind="second"
                            onClick={() => {
                              setClosing({ req, status: 'declined' });
                              setReplyText('');
                            }}
                          >
                            {t.closeDeclinedButton}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog
        open={closing !== null}
        onClose={() => setClosing(null)}
        closeText={words.frame.close}
        title={closing?.status === 'done' ? t.closeDoneButton : t.closeDeclinedButton}
      >
        <div className="flex flex-col gap-3">
          <TextAreaField
            label={t.replyLabel}
            hint={t.replyHint}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button kind="second" onClick={() => setClosing(null)}>
              {words.review.secondButton}
            </Button>
            <Button kind="main" busy={busy} onClick={() => void onSubmitClose()}>
              {closing?.status === 'done' ? t.closeDoneButton : t.closeDeclinedButton}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        closeText={words.frame.close}
        title={t.cancelBookingTitle}
      >
        <div className="flex flex-col gap-3">
          <p className="text-small text-muted">{t.cancelBookingHint}</p>
          <TextAreaField
            label={t.reason}
            hint={t.reasonHint}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button kind="second" onClick={() => setCancelOpen(false)}>
              {words.review.secondButton}
            </Button>
            <Button kind="danger" busy={busy} onClick={() => void onSubmitCancel()}>
              {t.cancelBookingButton}
            </Button>
          </div>
        </div>
      </Dialog>
    </Card>
  );
}
