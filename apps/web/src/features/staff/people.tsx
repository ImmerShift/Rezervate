'use client';

// The staff list of the owner (26.1.1, 26.2.8).
import { can, helpsStaff, type Role } from '@rezervate/domain';
import { messages, toLanguage } from '@rezervate/i18n';
import { Avatar, Button, Empty, Failed, Loading, SidePanel, StatusLabel, Table } from '@rezervate/ui';
import { useCallback, useEffect, useState } from 'react';
import { call } from './api.ts';
import { OwnerHelp } from './owner-help.tsx';
import type { Hotel } from './person-fields.tsx';
import { InviteForm, PersonForm } from './person-forms.tsx';
import { photoSrc } from './photo.tsx';
import { useMe } from './staff-shell.tsx';

export interface Person {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  can_set_temporary: boolean;
  temporary: boolean;
  title: string | null;
  role: Role;
  hotel_ids: number[] | null;
  is_active: boolean;
  invited: boolean;
  second_factor_on: boolean;
  last_login_at: string | null;
  photo: number | null;
}

export function People() {
  const { user, reload } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.accounts;
  const allowed = helpsStaff(user.role);
  // Invitations, roles and switches are for the owner.
  const manages = can(user.role, 'manageStaff');
  const [data, setData] = useState<{ items: Person[]; hotels: Hotel[] } | null>(null);
  const [failed, setFailed] = useState(false);
  /** The open panel: a new invitation, the number of a person, or nothing. */
  const [open, setOpen] = useState<'invite' | number | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setFailed(false);
    const answer = await call('/admin/users');
    if (answer.status === 200) setData(answer.body as unknown as { items: Person[]; hotels: Hotel[] });
    else if (answer.status === 401) await reload();
    else setFailed(true);
  }, [reload]);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  const title = <h1 className="text-title font-bold">{words.menuItems.staff}</h1>;
  if (can(user.role, 'helpOwner')) return <OwnerHelp words={words} language={language} />;
  if (!allowed) {
    return (
      <div className="flex flex-col gap-4">
        {title}
        <Empty message={words.staff.noAccess} />
      </div>
    );
  }

  const owners =
    data?.items.filter(
      (person) => person.role === 'owner' && person.is_active && !person.invited && !person.temporary,
    ) ?? [];
  const chosen = data?.items.find((person) => person.id === open);
  const time = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const lastSignIn = (person: Person) =>
    person.last_login_at ? time.format(new Date(person.last_login_at)) : text.never;
  const status = (person: Person) =>
    !person.is_active ? (
      <StatusLabel tone="plain">{text.switchedOff}</StatusLabel>
    ) : person.invited ? (
      <StatusLabel tone="waiting">{text.invited}</StatusLabel>
    ) : person.temporary ? (
      <StatusLabel tone="waiting">{text.temporary}</StatusLabel>
    ) : (
      <StatusLabel tone="good">{text.active}</StatusLabel>
    );
  const picture = (person: Person) => <Avatar name={person.name} src={photoSrc(person.id, person.photo)} />;
  const name = (person: Person) => (
    <button
      type="button"
      onClick={() => {
        setNotice('');
        setOpen(person.id);
      }}
      className="min-h-11 text-left font-semibold text-link underline"
    >
      {person.name}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {title}
        {data && manages && (
          <Button
            kind="main"
            onClick={() => {
              setNotice('');
              setOpen('invite');
            }}
          >
            {text.invite}
          </Button>
        )}
      </div>
      <p role="status" className="font-semibold text-success empty:-mt-4">
        {notice}
      </p>
      {!data &&
        (failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />)}
      {data && (
        <>
          {/* The table needs a wide screen. Below that each person is a card, so nothing hides to the side. */}
          <ul className="flex flex-col gap-2 xl:hidden">
            {data.items.map((person) => (
              <li key={person.id} className="flex flex-col gap-1 rounded-lg border border-outline bg-surface p-3">
                <div className="flex items-center gap-3">
                  {picture(person)}
                  <div className="min-w-0 grow">{name(person)}</div>
                  {status(person)}
                </div>
                {person.title && <p className="font-semibold">{person.title}</p>}
                <p className="break-all text-muted">{person.email ?? person.phone}</p>
                <p>{words.roles[person.role]}</p>
                <p className="text-small text-muted">
                  {text.lastSignIn}: {lastSignIn(person)}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden xl:block">
            <Table
              label={words.menuItems.staff}
              rows={data.items}
              rowKey={(person) => String(person.id)}
              columns={[
                {
                  key: 'name',
                  title: text.name,
                  cell: (person) => (
                    <div className="flex items-center gap-3 py-1">
                      {picture(person)}
                      <div>
                        {name(person)}
                        {person.title && <p>{person.title}</p>}
                        <p className="break-all text-muted">{person.email ?? person.phone}</p>
                      </div>
                    </div>
                  ),
                },
                { key: 'role', title: text.role, cell: (person) => words.roles[person.role] },
                { key: 'status', title: text.status, cell: status },
                {
                  key: 'code',
                  title: text.secondCode,
                  cell: (person) => (person.second_factor_on ? text.codeOn : text.codeOff),
                },
                { key: 'last', title: text.lastSignIn, cell: lastSignIn },
              ]}
            />
          </div>
        </>
      )}
      <SidePanel
        open={open !== null}
        onClose={() => setOpen(null)}
        closeText={words.frame.close}
        title={chosen?.name ?? text.invite}
      >
        {/* A closed panel holds no form, so the next one starts empty. */}
        {data && open === 'invite' && (
          <InviteForm
            words={words}
            language={language}
            hotels={data.hotels}
            changed={load}
            sent={(message) => {
              setOpen(null);
              setNotice(message);
            }}
          />
        )}
        {data && chosen && (
          <PersonForm
            key={chosen.id}
            words={words}
            language={language}
            hotels={data.hotels}
            changed={async () => {
              await load();
              // A change of the own account can end this session.
              await reload();
            }}
            person={chosen}
            manages={manages}
            onlyOwner={owners.length === 1 && owners[0]?.id === chosen.id}
          />
        )}
      </SidePanel>
    </div>
  );
}
