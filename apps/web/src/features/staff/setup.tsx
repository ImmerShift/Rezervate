'use client';

// The setup list, with the button that opens online booking (7.1).
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, StatusLabel } from '@rezervate/ui';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useLoad } from './use-load.ts';
import { useSend } from './use-send.ts';

interface SetupList {
  items: { key: string; done: boolean }[];
  ready: boolean;
  live: boolean;
  terms_accepted: boolean;
  booking_url: string;
  hotel: { id: number; name: string };
}

/** The screen of each step. A step with no screen yet has no link. */
const SCREENS: Record<string, string> = {
  details: '/admin/settings',
  tax: '/admin/settings?tab=money',
  rooms: '/admin/rooms',
  rates: '/admin/rate-plans',
  cancel_rule: '/admin/rate-plans?tab=rules',
  house_rules: '/admin/rate-plans?tab=house',
  payment_keys: '/admin/settings?tab=payment',
  second_factor: '/admin/account',
};

export function Setup() {
  const { user, active_hotel_id } = useMe();
  const words = messages(toLanguage(user.locale));
  const text = words.setup;
  const { data, failed, load } = useLoad<SetupList>('/admin/setup', active_hotel_id);
  const open = useSend();
  const [confirmed, setConfirmed] = useState(false);

  async function goLive(event: FormEvent) {
    event.preventDefault();
    const body = { property_id: data?.hotel.id, bookings_elsewhere_done: confirmed };
    if (await open.send('/admin/setup/go-live', body)) await load();
  }

  const title = <h1 className="text-title font-bold">{words.menuItems.setup}</h1>;
  if (!data) {
    return (
      <div className="flex flex-col gap-4">
        {title}
        {failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />}
      </div>
    );
  }
  const done = data.items.filter((item) => item.done).length;
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      {title}
      <p className="font-semibold">{fill(text.count, { done, total: data.items.length })}</p>
      <Card>
        <ol className="flex flex-col divide-y divide-outline">
          {data.items.map((item) => {
            const key = item.key as keyof typeof text.steps;
            const screen = SCREENS[key];
            return (
              <li key={key} className="flex flex-wrap items-center gap-2 py-3 first:pt-0 last:pb-0">
                <div className="min-w-40 flex-1">
                  <h2 className="font-bold">{text.steps[key]}</h2>
                  <p className="text-small text-muted">{text.hints[key]}</p>
                  {!item.done && !screen && <p className="text-small text-muted">{text.notReady}</p>}
                </div>
                <StatusLabel tone={item.done ? 'good' : 'waiting'}>{item.done ? text.done : text.open}</StatusLabel>
                {screen && (
                  <Link href={screen} className="flex min-h-11 items-center rounded-md px-3 font-semibold text-link">
                    {text.goTo}
                    <span className="sr-only"> {text.steps[key]}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </Card>

      <Card title={words.terms.title}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusLabel tone={data.terms_accepted ? 'good' : 'waiting'}>
            {data.terms_accepted ? text.done : text.open}
          </StatusLabel>
          {user.role === 'owner' && (
            <Link href="/admin/data-terms" className="flex min-h-11 items-center px-3 font-semibold text-link">
              {words.terms.read}
            </Link>
          )}
        </div>
      </Card>

      <Card>
        {data.live ? (
          <>
            <p className="font-semibold">{text.live}</p>
            <p>
              {text.address}:{' '}
              <a href={data.booking_url} className="break-all font-semibold text-link underline">
                {data.booking_url}
              </a>
            </p>
          </>
        ) : (
          <form onSubmit={goLive} className="flex flex-col gap-3">
            <p className="font-semibold">{text.closed}</p>
            {user.role === 'owner' ? (
              <>
                <label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    required
                    className="size-5"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                  {text.confirm}
                </label>
                {!data.ready && (
                  <p id="open-reason" className="text-muted">
                    {text.openSteps}
                  </p>
                )}
                {open.problem && (
                  <Problem
                    answer={open.problem}
                    language={toLanguage(user.locale)}
                    also={{
                      SETUP_INCOMPLETE: text.faultIncomplete,
                      SUPPORT_CONTACT_MISSING: text.faultContact,
                      TERMS_NOT_ACCEPTED: words.terms.faultNotAccepted,
                    }}
                  />
                )}
                <div>
                  <Button
                    type="submit"
                    kind="main"
                    busy={open.busy}
                    busyText={text.opening}
                    disabled={!data.ready}
                    aria-describedby={data.ready ? undefined : 'open-reason'}
                  >
                    {text.openButton}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-muted">{text.ownerOnly}</p>
            )}
          </form>
        )}
      </Card>
    </div>
  );
}
