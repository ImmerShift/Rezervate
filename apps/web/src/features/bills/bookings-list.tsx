'use client';

// Staff bookings list linking to each booking's bill screen (11.1).
import { formatRupiah, messages, toLanguage } from '@rezervate/i18n';
import { buttonClass, Card, Empty, Failed, Loading, StatusLabel } from '@rezervate/ui';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useMe } from '../staff/staff-shell.tsx';

interface BookingSummaryRow {
  id: number;
  property_id: number;
  reference: string;
  status: string;
  payment_status: string;
  total_idr: number;
  guest_name: string;
  check_in: string | null;
  check_out: string | null;
}

export function BookingsList() {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const t = words.bills;
  const [items, setItems] = useState<BookingSummaryRow[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    setPhase('loading');
    try {
      const res = await fetch('/api/admin/bookings', { cache: 'no-store' });
      if (!res.ok) {
        setPhase('error');
        return;
      }
      const data = (await res.json()) as { items: BookingSummaryRow[] };
      setItems(data.items);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (phase === 'loading') return <Loading words={words.states} onRetry={() => void load()} />;
  if (phase === 'error') return <Failed words={words.states} onRetry={() => void load()} />;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-title font-bold">{t.bookingsTitle}</h1>
      {items.length === 0 ? (
        <Empty message={t.bookingsEmpty} />
      ) : (
        <Card title={t.bookingsTitle}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-body">
              <thead>
                <tr className="border-b border-outline text-small text-muted">
                  <th className="py-2 pr-3 font-semibold">{words.review.code}</th>
                  <th className="py-2 pr-3 font-semibold">{words.review.guest}</th>
                  <th className="py-2 pr-3 font-semibold">{words.review.dates}</th>
                  <th className="py-2 pr-3 font-semibold">{words.review.status}</th>
                  <th className="py-2 pr-3 font-semibold">{words.guest.lineTotal}</th>
                  <th className="py-2 font-semibold">{t.columns.actions}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-outline/60">
                    <td className="py-3 pr-3 font-semibold text-ink">{item.reference}</td>
                    <td className="py-3 pr-3 text-ink">{item.guest_name}</td>
                    <td className="py-3 pr-3 text-small text-muted">
                      {item.check_in && item.check_out ? `${item.check_in} to ${item.check_out}` : '-'}
                    </td>
                    <td className="py-3 pr-3">
                      <StatusLabel
                        tone={
                          item.status === 'confirmed' || item.status === 'checked_in'
                            ? 'good'
                            : item.status === 'hold'
                              ? 'waiting'
                              : 'bad'
                        }
                      >
                        {item.status}
                      </StatusLabel>
                    </td>
                    <td className="py-3 pr-3 font-semibold text-ink">{formatRupiah(item.total_idr)}</td>
                    <td className="py-3">
                      <Link href={`/admin/bookings/${item.id}/bill`} className={buttonClass('second')}>
                        {t.openBill}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
