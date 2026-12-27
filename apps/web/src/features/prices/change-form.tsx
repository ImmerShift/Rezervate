'use client';

// 1 change of prices and limits for many rooms and nights (6.4.4 to 6.4.8, 6.4.15 to 6.4.18).
import { addDays, nightsBetween, weekdayOf } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { numberOf } from '../rooms/types.ts';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useSend } from '../staff/use-send.ts';
import { dayName, dayShown, type GridData } from './shared.ts';

const REMOVABLE = ['price_idr', 'min_nights', 'note'] as const;
const LIMITS = ['closed_to_arrival', 'closed_to_departure', 'stop_sell'] as const;

export function ChangeForm({
  data,
  roomId,
  onSaved,
  onReload,
}: {
  data: GridData;
  /** The room of the phone view, selected at the start. */
  roomId: number | undefined;
  onSaved: (nights: number) => void;
  onReload: () => void;
}) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.prices;
  const save = useSend();
  const [rooms, setRooms] = useState<number[]>(roomId ? [roomId] : []);
  const [from, setFrom] = useState([data.from, data.today].sort()[1] ?? data.today);
  const [to, setTo] = useState(from);
  const [weekdays, setWeekdays] = useState<number[]>([]);

  const wrong = save.problem?.body.details?.fields ?? [];
  const conflict = save.problem?.body.details?.date;
  // 6.4.17: the form says how much it changes before the person saves.
  const nights =
    from && to && from <= to && to <= addDays(from, 365)
      ? nightsBetween(from, addDays(to, 1)).filter((date) => !weekdays.length || weekdays.includes(weekdayOf(date)))
      : [];
  const toggle = (list: number[], value: number) =>
    list.includes(value) ? list.filter((other) => other !== value) : [...list, value];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const clear = form.getAll('clear').map(String);
    const given = (name: string) => (form.get(name) ? form.get(name) : undefined);
    const body = {
      room_ids: rooms,
      from,
      to,
      weekdays,
      price_idr: numberOf(form.get('price_idr')) ?? undefined,
      min_nights: numberOf(form.get('min_nights')) ?? undefined,
      note: given('note'),
      ...Object.fromEntries(LIMITS.map((name) => [name, given(name) && given(name) === 'yes'])),
      clear,
      loaded_at: data.loaded_at,
    };
    const answer = await save.send('/admin/rate-grid', body, 'PUT');
    if (answer) onSaved(Number((answer.body as { nights_changed?: number }).nights_changed));
  }

  const box = 'flex min-h-11 items-center gap-3';
  const choice = (name: (typeof LIMITS)[number], label: string, yes: string, no: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-small font-semibold">{label}</span>
      <select name={name} className="min-h-11 rounded-md border border-muted bg-surface px-3 pointer-coarse:text-large">
        <option value="">{text.keep}</option>
        <option value="yes">{yes}</option>
        <option value="no">{no}</option>
      </select>
    </label>
  );

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-3">
      <fieldset>
        <legend className="font-bold">{text.rooms}</legend>
        <label className={box}>
          <input
            type="checkbox"
            className="size-5"
            checked={rooms.length === data.rooms.length}
            onChange={(event) => setRooms(event.target.checked ? data.rooms.map((room) => room.id) : [])}
          />
          {text.allRooms}
        </label>
        {data.rooms.map((room) => (
          <label key={room.id} className={box}>
            <input
              type="checkbox"
              className="size-5"
              checked={rooms.includes(room.id)}
              onChange={() => setRooms(toggle(rooms, room.id))}
            />
            {room.name}
          </label>
        ))}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label={text.firstNight}
          type="date"
          min={data.today}
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
            if (event.target.value > to) setTo(event.target.value);
          }}
          error={wrong.includes('from') ? text.pastDate : undefined}
        />
        <TextField
          label={text.lastNight}
          type="date"
          min={from}
          value={to}
          onChange={(event) => setTo(event.target.value)}
          error={wrong.includes('to') ? text.lastDate : undefined}
        />
      </div>
      <fieldset>
        <legend className="text-small font-semibold">{text.days}</legend>
        <div className="grid grid-cols-2">
          {[1, 2, 3, 4, 5, 6, 7].map((weekday) => (
            <label key={weekday} className={box}>
              <input
                type="checkbox"
                className="size-5"
                checked={weekdays.includes(weekday)}
                onChange={() => setWeekdays(toggle(weekdays, weekday))}
              />
              {dayName(language, weekday)}
            </label>
          ))}
        </div>
      </fieldset>

      <TextField
        label={text.price}
        name="price_idr"
        inputMode="numeric"
        hint={text.emptyKeeps}
        error={wrong.includes('price_idr') ? text.priceFault : undefined}
      />
      <TextField label={text.minNights} name="min_nights" inputMode="numeric" />
      {choice('closed_to_arrival', text.arrival, text.refused, text.allowed)}
      {choice('closed_to_departure', text.departure, text.refused, text.allowed)}
      {choice('stop_sell', text.sale, text.stopped, text.open)}
      <TextField label={text.note} name="note" maxLength={200} />
      <fieldset>
        <legend className="text-small font-semibold">{text.remove}</legend>
        {REMOVABLE.map((field) => (
          <label key={field} className={box}>
            <input type="checkbox" className="size-5" name="clear" value={field} />
            {text.removeFields[field]}
          </label>
        ))}
      </fieldset>

      <p className="font-semibold">{fill(text.count, { rooms: rooms.length, nights: nights.length })}</p>
      {save.problem && (
        <Problem
          answer={save.problem}
          language={language}
          also={{
            VERSION_CONFLICT: fill(text.conflict, { date: conflict ? dayShown(language)(conflict) : '' }),
            VALIDATION_FAILED: wrong.includes('nothing') ? text.nothing : words.accounts.checkValues,
          }}
        />
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" kind="main" busy={save.busy} busyText={words.rooms.saving}>
          {text.apply}
        </Button>
        {conflict && <Button onClick={onReload}>{words.rooms.reload}</Button>}
      </div>
    </form>
  );
}
