'use client';

// Public no-sign-in marketing opt-out page (23.5.9, 23.5.10, F09, T-412).
import { fill, type Language, messages } from '@rezervate/i18n';
import { Card, Loading, Note } from '@rezervate/ui';
import { useEffect, useState } from 'react';

export function StopMarketingPage({ token, language }: { token: string; language: Language }) {
  const words = messages(language);
  const t = words.messagesPage;
  const [phase, setPhase] = useState<'loading' | 'stopped' | 'invalid'>('loading');
  const [hotelName, setHotelName] = useState('the hotel');

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const infoRes = await fetch(`/api/messages/stop/${encodeURIComponent(token)}`, { cache: 'no-store' });
        if (!infoRes.ok) {
          if (active) setPhase('invalid');
          return;
        }
        const info = (await infoRes.json()) as { hotel_name?: string };
        if (active && info.hotel_name) setHotelName(info.hotel_name);

        const stopRes = await fetch(`/api/messages/stop/${encodeURIComponent(token)}`, {
          method: 'POST',
          cache: 'no-store',
        });
        if (active) setPhase(stopRes.ok ? 'stopped' : 'invalid');
      } catch {
        if (active) setPhase('invalid');
      }
    }
    void run();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-4 py-8">
      <div className="w-full">
        {phase === 'loading' && <Loading words={words.states} onRetry={() => window.location.reload()} />}
        {phase === 'invalid' && (
          <Card title={t.stopTitle}>
            <p className="text-body text-ink">{t.stopInvalid}</p>
          </Card>
        )}
        {phase === 'stopped' && (
          <Card title={t.stopTitle}>
            <div className="flex flex-col gap-3">
              <p className="text-body text-ink">{fill(t.stopConfirmText, { hotel: hotelName })}</p>
              <Note>{t.stopBookingNote}</Note>
            </div>
          </Card>
        )}
      </div>
    </main>
  );
}
