'use client';

// The frame of each signed in page. It asks the server who is signed in on each page change.
import type { Role } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Avatar, Failed, Loading, SelectField, StaffFrame } from '@rezervate/ui';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { call } from './api.ts';
import { ChoosePassword } from './choose-password.tsx';
import { hrefFor, mayOpen, pageAt } from './menu-pages.ts';
import { photoSrc } from './photo.tsx';

interface Me {
  user: {
    id: number;
    name: string;
    email: string | null;
    phone: string | null;
    must_change_password: boolean;
    title: string | null;
    role: Role;
    locale: string;
    second_factor: string[];
    photo: number | null;
  };
  hotels: { id: number; name: string }[];
  active_hotel_id: number | null;
  open_alerts: number;
  /** An owner who did not accept the data terms that apply now. */
  terms_due: boolean;
  /** True while the payment gateway uses test/sandbox keys (7.4.5). */
  payment_test_mode?: boolean;
}

/** `reload` asks the server again, after a change or when a request says that the session ended. */
type Signed = Me & { reload: () => Promise<void> };

const MeContext = createContext<Signed | null>(null);
export const useMe = () => useContext(MeContext) as Signed;

export function StaffShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [hotelFailed, setHotelFailed] = useState(false);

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

  const { id, role, name, photo } = me.user;
  const hotel = me.hotels.find(({ id }) => id === me.active_hotel_id);
  const current = pageAt(path.split('/')[2] ?? '');

  /** 7.2.6 */
  async function chooseHotel(hotelId: number) {
    const answer = await call('/admin/me', { active_hotel_id: hotelId }, 'PATCH');
    if (answer.status === 200 || answer.status === 401) await load();
    else setHotelFailed(true);
  }

  async function signOut() {
    setSignOutFailed(false);
    const answer = await call('/admin/auth/logout', {});
    // The next person at this computer must not be inside, so a failure stays on the screen.
    if (answer.status !== 200) return setSignOutFailed(true);
    // A full load removes each value that this page holds in memory.
    window.location.assign('/admin/sign-in');
  }

  if (me.user.must_change_password) {
    return (
      <div lang={language}>
        <ChoosePassword language={language} onDone={load} onSignOut={signOut} />
      </div>
    );
  }

  return (
    <MeContext value={{ ...me, reload: load }}>
      <div lang={language}>
        <StaffFrame
          words={{
            ...words.frame,
            openAlerts: (count) => fill(words.frame.openAlerts, { count }),
            groups: words.menuGroups,
            items: words.menuItems,
          }}
          current={current}
          account={{ href: '/admin/account', label: words.accounts.myAccount, on: path === '/admin/account' }}
          hotelName={hotel?.name ?? words.appName}
          userLine={`${name}, ${words.roles[role]}`}
          avatar={<Avatar name={name} src={photoSrc(id, photo)} size="small" />}
          logoSrc="/brand/rezervate-horizontal.svg"
          alertCount={me.open_alerts}
          hrefFor={hrefFor}
          linkAs={Link}
          show={(key) => mayOpen(role, key)}
          onSignOut={signOut}
        >
          {signOutFailed && (
            <p role="alert" className="mb-4 rounded-md bg-error-soft p-3 font-semibold text-error">
              {words.staff.signOutFailed}
            </p>
          )}
          {me.payment_test_mode && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-outline bg-waiting-soft px-4 py-2 font-semibold text-ink"
            >
              {words.settings.paymentTestBanner}
            </div>
          )}
          {/* The setup page has a card for the terms, so it needs no second notice. */}
          {me.terms_due && path !== '/admin/data-terms' && path !== '/admin/setup' && (
            <div className="mb-4 flex flex-wrap items-center gap-x-3 rounded-lg border border-outline bg-info-soft px-4 py-2">
              <p className="min-w-0 flex-1 font-semibold">{words.terms.due}</p>
              <Link href="/admin/data-terms" className="flex min-h-11 items-center font-semibold text-link underline">
                {words.terms.read}
              </Link>
            </div>
          )}
          {me.hotels.length > 1 && (
            <div className="mb-4 max-w-xs">
              <SelectField
                label={words.settings.chooseHotel}
                value={me.active_hotel_id ?? ''}
                error={hotelFailed ? words.staff.fault : undefined}
                onChange={(event) => {
                  setHotelFailed(false);
                  chooseHotel(Number(event.target.value));
                }}
              >
                {me.hotels.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.name}
                  </option>
                ))}
              </SelectField>
            </div>
          )}
          {children}
        </StaffFrame>
      </div>
    </MeContext>
  );
}
