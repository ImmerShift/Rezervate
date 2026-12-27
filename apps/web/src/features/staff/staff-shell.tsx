'use client';

// The frame of each signed in page. It asks the server who is signed in on each page change.
import type { Role } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Failed, Loading, StaffFrame } from '@rezervate/ui';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { call } from './api.ts';
import { hrefFor, mayOpen, pageAt } from './menu-pages.ts';

interface Me {
  user: { name: string; role: Role; locale: string };
  hotels: { id: number; name: string }[];
  active_hotel_id: number | null;
  open_alerts: number;
}

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext) as Me;

export function StaffShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const answer = await call('/admin/me');
    if (answer.status === 200) setMe(answer.body as unknown as Me);
    else if (answer.status === 401) {
      // No data of the account stays on the screen (26.4.6). Sign in opens the same page again (26.4.5).
      setMe(null);
      router.replace(`/admin/sign-in?next=${encodeURIComponent(path)}`);
    } else setFailed(true);
  }, [path, router]);

  useEffect(() => {
    load();
    const back = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [load]);

  const language = toLanguage(me?.user.locale);
  const words = messages(language);
  if (!me) {
    return (
      <main className="mx-auto max-w-md p-4">
        {failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />}
      </main>
    );
  }

  const { role, name } = me.user;
  const hotel = me.hotels.find(({ id }) => id === me.active_hotel_id);
  const current = pageAt(path.split('/')[2] ?? '');

  async function signOut() {
    await call('/admin/auth/logout', {});
    // A full load removes each value that this page holds in memory.
    window.location.assign('/admin/sign-in');
  }

  return (
    <MeContext value={me}>
      <div lang={language}>
        <StaffFrame
          words={{
            ...words.frame,
            openAlerts: (count) => fill(words.frame.openAlerts, { count }),
            groups: words.menuGroups,
            items: words.menuItems,
          }}
          current={current ?? 'alerts'}
          hotelName={hotel?.name ?? words.appName}
          userLine={`${name}, ${words.roles[role]}`}
          logoSrc="/brand/rezervate-horizontal.svg"
          alertCount={me.open_alerts}
          hrefFor={hrefFor}
          linkAs={Link}
          show={(key) => mayOpen(role, key)}
          onSignOut={signOut}
        >
          {children}
        </StaffFrame>
      </div>
    </MeContext>
  );
}
