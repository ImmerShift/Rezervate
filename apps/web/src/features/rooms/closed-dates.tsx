'use client';

// Close a room for dates, and open it again (6.5).
import { addDays, can } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, SelectField, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { useSend } from '../staff/use-send.ts';

const REASONS = ['closed', 'owner_stay', 'maintenance', 'staff_use'] as const;

interface Closed {
  today: string;
  rooms: { id: number; name: string }[];
  items: {
    id: number;
    room_id: number;
    block_type: (typeof REASONS)[number];
    from: string;
    to: string;
    note: string | null;
  }[];
}

export function ClosedDates({ onChange }: { onChange?: () => void } = {}) {
  const { user, active_hotel_id } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.rooms.closed;
  const { data, failed, load } = useLoad<Closed>('/admin/blocks', active_hotel_id);
  const add = useSend();
  const open = useSend();
  const [from, setFrom] = useState('');

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  const mayClose = can(user.role, 'closeDates');
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' });
  const shown = (date: string) => day.format(new Date(`${date}T00:00:00Z`));
  const wrong = add.problem?.body.details?.fields ?? [];
  const taken = add.problem?.body.details?.date;
  const first = from || data.today;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const body = {
      room_id: Number(form.get('room_id')),
      from: form.get('from'),
      to: form.get('to'),
      block_type: form.get('block_type'),
      note: form.get('note'),
    };
    open.setDone('');
    if (!(await add.send('/admin/blocks', body))) return;
    target.reset();
    setFrom('');
    await load();
    onChange?.();
    add.setDone('closed');
  }

  async function openAgain(id: number) {
    add.setDone('');
    if (!(await open.send(`/admin/blocks/${id}`, {}, 'DELETE'))) return;
    await load();
    onChange?.();
    open.setDone('opened');
  }

  return (
    <Card title={text.title}>
      {data.items.length === 0 && <p className="text-muted">{text.none}</p>}
      <ul className="flex flex-col divide-y divide-outline">
        {data.items.map((item) => {
          const room = data.rooms.find(({ id }) => id === item.room_id)?.name ?? '';
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-2 py-3 first:pt-0">
              <div className="min-w-40 flex-1">
                <p className="font-bold">{room}</p>
                <p>{fill(text.range, { from: shown(item.from), to: shown(item.to) })}</p>
                <p className="break-words text-small text-muted">
                  {text.reasons[item.block_type]}
                  {item.note && `. ${item.note}`}
                </p>
              </div>
              {mayClose && (
                <Button busy={open.busy} onClick={() => openAgain(item.id)}>
                  {text.open}
                  <span className="sr-only"> {`${room} ${shown(item.from)}`}</span>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {open.problem && <Problem answer={open.problem} language={language} />}
      <p role="status" className="font-semibold text-success">
        {(add.done && text.done) || (open.done && text.opened)}
      </p>

      {mayClose && data.rooms.length > 0 && (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-outline pt-3">
          <SelectField label={text.room} name="room_id">
            {data.rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={text.from}
              name="from"
              type="date"
              min={data.today}
              value={first}
              onChange={(event) => setFrom(event.target.value)}
              error={wrong.includes('from') ? text.faultFrom : undefined}
            />
            <TextField
              label={text.to}
              name="to"
              type="date"
              min={addDays(first, 1)}
              error={wrong.includes('to') ? text.faultTo : undefined}
            />
          </div>
          <SelectField label={text.reason} name="block_type">
            {REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {text.reasons[reason]}
              </option>
            ))}
          </SelectField>
          <TextField label={text.note} name="note" maxLength={200} />
          {add.problem && (
            <Problem
              answer={add.problem}
              language={language}
              also={{
                ROOM_TAKEN: words.rooms.errors.ROOM_TAKEN.replace('{date}', taken ? shown(taken) : ''),
                VALIDATION_FAILED: words.accounts.checkValues,
              }}
            />
          )}
          <div>
            <Button type="submit" kind="main" busy={add.busy} busyText={words.rooms.saving}>
              {text.add}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
