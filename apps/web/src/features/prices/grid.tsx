'use client';

// The rate grid: each room and each night with its price, state and limits (6.4.1 to 6.4.3).
import { addDays } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Failed, Loading, Note, SelectField, SidePanel, TextField } from '@rezervate/ui';
import { useState, useSyncExternalStore } from 'react';
import { ClosedDates } from '../rooms/closed-dates.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { ChangeForm } from './change-form.tsx';
import { amountShown, dayShown, type GridData, type GridNight, tagsOf } from './shared.ts';

const WIDE = '(min-width: 48rem)';
const watch = (changed: () => void) => {
  const list = window.matchMedia(WIDE);
  list.addEventListener('change', changed);
  return () => list.removeEventListener('change', changed);
};

export function Grid({ mayChange }: { mayChange: boolean }) {
  const { user, active_hotel_id } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.prices;
  // 6.4.3: 14 days on a phone, 31 days on a computer.
  const wide = useSyncExternalStore(
    watch,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
  const days = wide ? 31 : 14;
  const [from, setFrom] = useState('');
  const [roomId, setRoomId] = useState(0);
  const [changing, setChanging] = useState(false);
  const [saved, setSaved] = useState(0);
  const { data, failed, load } = useLoad<GridData>(
    `/admin/rate-grid?days=${days}${from && `&from=${from}`}`,
    active_hotel_id,
  );

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  if (!data.rooms.length) return <Note>{text.noRooms}</Note>;

  const day = dayShown(language);
  const room = data.rooms.find(({ id }) => id === roomId) ?? data.rooms[0];
  const source = (night: GridNight) => (
    <abbr
      title={night.season_name ?? text.sourceLong[night.source]}
      className="rounded-sm border border-outline px-1 text-small font-bold text-muted no-underline"
    >
      {text.source[night.source]}
    </abbr>
  );
  const busy = (night: GridNight) => (night.used_by || night.stop_sell ? 'bg-warning-soft' : '');

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-40">
          <TextField
            label={text.from}
            type="date"
            value={data.from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <Button onClick={() => setFrom(addDays(data.from, -days))}>{text.previous}</Button>
        <Button onClick={() => setFrom(addDays(data.from, days))}>{text.next}</Button>
        {mayChange && (
          <Button
            kind="main"
            onClick={() => {
              setSaved(0);
              setChanging(true);
            }}
          >
            {text.change}
          </Button>
        )}
      </div>
      <p role="status" className="font-semibold text-success">
        {saved > 0 && fill(text.changed, { count: saved })}
      </p>
      <p className="text-small text-muted">{text.legend}</p>

      {!wide && room && (
        <>
          <SelectField label={text.room} value={room.id} onChange={(event) => setRoomId(Number(event.target.value))}>
            {data.rooms.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </SelectField>
          <ul className="flex flex-col divide-y divide-outline rounded-lg border border-outline bg-surface">
            {room.nights.map((night) => (
              <li key={night.date} className={`flex flex-col gap-1 px-3 py-2 ${busy(night)}`}>
                <p className="flex items-center justify-between gap-2">
                  <span>{day(night.date)}</span>
                  <span className="flex items-center gap-2 font-bold tabular-nums">
                    {amountShown(night.price_idr)}
                    {source(night)}
                  </span>
                </p>
                {tagsOf(night, words).length > 0 && (
                  <p className="break-words text-small font-semibold text-muted">{tagsOf(night, words).join('. ')}</p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {wide && (
        // A long row of nights scrolls inside this box, never the page.
        <section
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a keyboard user must be able to scroll the box.
          tabIndex={0}
          aria-label={words.menuItems.rates}
          className="overflow-x-auto rounded-lg border border-outline bg-surface"
        >
          <table className="border-collapse text-small">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-surface p-2 text-left">
                  {text.room}
                </th>
                {data.rooms[0]?.nights.map((night) => (
                  <th key={night.date} scope="col" className="min-w-24 border-l border-outline p-2 font-semibold">
                    {day(night.date)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rooms.map((one) => (
                <tr key={one.id} className="border-t border-outline">
                  <th scope="row" className="sticky left-0 z-10 min-w-32 bg-surface p-2 text-left">
                    {one.name}
                    <span className="block font-normal text-muted">{one.type}</span>
                  </th>
                  {one.nights.map((night) => (
                    <td key={night.date} className={`border-l border-outline p-2 align-top ${busy(night)}`}>
                      <span className="flex items-center justify-between gap-1 font-bold tabular-nums">
                        {amountShown(night.price_idr)}
                        {source(night)}
                      </span>
                      {tagsOf(night, words).map((tag) => (
                        <span key={tag} className="block max-w-28 break-words text-muted">
                          {tag}
                        </span>
                      ))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <ClosedDates onChange={load} />

      <SidePanel
        open={changing}
        onClose={() => setChanging(false)}
        closeText={words.frame.close}
        title={text.changeTitle}
      >
        {changing && (
          <ChangeForm
            data={data}
            roomId={wide ? undefined : room?.id}
            onReload={load}
            onSaved={async (count) => {
              setChanging(false);
              setSaved(count);
              await load();
            }}
          />
        )}
      </SidePanel>
    </div>
  );
}
