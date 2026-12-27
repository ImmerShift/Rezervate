'use client';

// The 7 weekday rules of a room, with the price of 1 sample week (6.4.13, 6.4.14).
import { fill, formatRupiah, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, Note, SelectField, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { numberOf } from '../rooms/types.ts';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { useSend } from '../staff/use-send.ts';
import { dayName } from './shared.ts';

const TYPES = ['none', 'percent', 'fixed_idr'] as const;

interface Day {
  weekday: number;
  adjustment_type: (typeof TYPES)[number];
  adjustment_value: number;
  arrival_allowed: boolean;
  sample_price_idr: number;
}
interface Rules {
  rooms: { id: number; name: string; days: Day[] }[];
}

export function Weekdays({ mayChange }: { mayChange: boolean }) {
  const { user, active_hotel_id } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.prices.weekdays;
  const { data, failed, load } = useLoad<Rules>('/admin/weekday-rules', active_hotel_id);
  const [roomId, setRoomId] = useState(0);
  const save = useSend();

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  const room = data.rooms.find(({ id }) => id === roomId) ?? data.rooms[0];
  if (!room) return <Note>{words.prices.noRooms}</Note>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
      const type = String(form.get(`type-${weekday}`));
      return {
        weekday,
        adjustment_type: type,
        adjustment_value: type === 'none' ? 0 : (numberOf(form.get(`value-${weekday}`)) ?? 0),
        arrival_allowed: form.has(`arrival-${weekday}`),
      };
    });
    const ids = form.has('all') ? data?.rooms.map(({ id }) => id) : [room?.id];
    if (!(await save.send('/admin/weekday-rules', { room_ids: ids, days }, 'PUT'))) return;
    await load();
    save.setDone('saved');
  }

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <SelectField
        label={words.prices.room}
        value={room.id}
        onChange={(event) => {
          setRoomId(Number(event.target.value));
          save.setDone('');
        }}
      >
        {data.rooms.map((one) => (
          <option key={one.id} value={one.id}>
            {one.name}
          </option>
        ))}
      </SelectField>
      <p className="text-small text-muted">{text.hint}</p>
      <form key={JSON.stringify(room)} onSubmit={submit} noValidate className="flex flex-col gap-3">
        {room.days.map((day) => (
          <Card key={day.weekday} title={dayName(language, day.weekday)}>
            <fieldset disabled={!mayChange} className="grid min-w-0 grid-cols-2 items-start gap-3">
              <SelectField label={text.type} name={`type-${day.weekday}`} defaultValue={day.adjustment_type}>
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {text.types[type]}
                  </option>
                ))}
              </SelectField>
              <TextField
                label={text.value}
                name={`value-${day.weekday}`}
                inputMode="decimal"
                defaultValue={day.adjustment_value || ''}
              />
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  name={`arrival-${day.weekday}`}
                  defaultChecked={day.arrival_allowed}
                  className="size-5"
                />
                {text.arrival}
              </label>
              <p className="self-center break-words text-small font-semibold">
                {fill(text.sample, { price: formatRupiah(day.sample_price_idr) })}
              </p>
            </fieldset>
          </Card>
        ))}
        {save.problem && (
          <Problem
            answer={save.problem}
            language={language}
            also={{ VALIDATION_FAILED: `${words.accounts.checkValues} ${text.fault}` }}
          />
        )}
        <p role="status" className="font-semibold text-success">
          {save.done && text.saved}
        </p>
        {mayChange && (
          <>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="all" className="size-5" />
              {text.all}
            </label>
            <div>
              <Button type="submit" kind="main" busy={save.busy} busyText={words.rooms.saving}>
                {text.save}
              </Button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
