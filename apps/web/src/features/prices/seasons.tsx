'use client';

// The seasons of the hotel and the copy to a later year (6.4.9 to 6.4.12, 6.4.19 to 6.4.22).
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Dialog, Failed, Loading, Note, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { numberOf } from '../rooms/types.ts';
import { EditPanel } from '../staff/edit-panel.tsx';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { useSend } from '../staff/use-send.ts';
import { amountShown, dayShown } from './shared.ts';

interface Season {
  version: number;
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  priority: number;
  rates: { room_id: number; price_idr: number; min_nights: number | null }[];
}
interface SeasonData {
  hotel: { id: number };
  rooms: { id: number; name: string; base_rate_idr: number }[];
  items: Season[];
}

export function Seasons({ mayChange }: { mayChange: boolean }) {
  const { user, active_hotel_id } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.prices.seasons;
  const { data, failed, load } = useLoad<SeasonData>('/admin/seasons', active_hotel_id);
  /** `null` adds a season. */
  const [editing, setEditing] = useState<{ season: Season | null } | null>(null);
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const copy = useSend();
  const remove = useSend();
  const [copied, setCopied] = useState<number | null>(null);

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  if (!data.rooms.length) return <Note>{words.prices.noRooms}</Note>;

  const day = dayShown(language, { weekday: undefined, year: 'numeric' });
  const nameOf = (id: number) => data.rooms.find((room) => room.id === id)?.name;
  const year = new Date().getFullYear();

  async function copySeasons(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setCopied(null);
    const answer = await copy.send('/admin/seasons/copy', {
      property_id: data?.hotel.id,
      from_year: numberOf(form.get('from_year')),
      to_year: numberOf(form.get('to_year')),
      price_change_percent: numberOf(form.get('percent')) ?? 0,
    });
    if (!answer) return;
    setCopied(Number((answer.body as { seasons_created?: number }).seasons_created));
    await load();
  }

  async function removeSeason(id: number) {
    setRemoving(null);
    if (await remove.send(`/admin/seasons/${id}`, {}, 'DELETE')) await load();
  }

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {mayChange && (
        <div>
          <Button
            kind="main"
            icon="add"
            onClick={() => {
              setSaved(false);
              setEditing({ season: null });
            }}
          >
            {text.add}
          </Button>
        </div>
      )}
      <p role="status" className="font-semibold text-success">
        {saved && words.rooms.saved}
      </p>
      {data.items.length === 0 && <Note>{text.none}</Note>}
      {data.items.map((season) => (
        <Card key={season.id} title={season.name}>
          <p>{fill(text.range, { from: day(season.start_date), to: day(season.end_date) })}</p>
          <p className="text-small text-muted">
            {fill(text.summary, {
              priority: season.priority,
              prices: season.rates
                .filter((rate) => nameOf(rate.room_id))
                .map((rate) =>
                  fill(text.roomPrice, {
                    room: nameOf(rate.room_id) ?? '',
                    price: rate.price_idr ? amountShown(rate.price_idr) : text.asRoom,
                  }),
                )
                .join(', '),
            })}
          </p>
          {mayChange && (
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setSaved(false);
                  setEditing({ season });
                }}
              >
                {text.edit}
                <span className="sr-only"> {season.name}</span>
              </Button>
              <Button kind="danger" onClick={() => setRemoving(season.id)}>
                {text.remove}
                <span className="sr-only"> {season.name}</span>
              </Button>
            </div>
          )}
        </Card>
      ))}
      {remove.problem && <Problem answer={remove.problem} language={language} />}

      {mayChange && data.items.length > 0 && (
        <Card title={text.copy}>
          <form onSubmit={copySeasons} noValidate className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField label={text.fromYear} name="from_year" inputMode="numeric" defaultValue={year} />
              <TextField label={text.toYear} name="to_year" inputMode="numeric" defaultValue={year + 1} />
              <TextField label={text.percent} name="percent" inputMode="text" defaultValue={0} />
            </div>
            {copy.problem && (
              <Problem
                answer={copy.problem}
                language={language}
                also={{ SEASON_EXISTS: text.exists, VALIDATION_FAILED: words.accounts.checkValues }}
              />
            )}
            <p role="status" className="font-semibold text-success">
              {copied !== null && fill(text.copied, { count: copied })}
            </p>
            <div>
              <Button type="submit" busy={copy.busy} busyText={words.rooms.saving}>
                {text.copyButton}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <EditPanel
        open={editing !== null}
        // Reads the list again, so a refused save does not keep an old version.
        onClose={() => {
          setEditing(null);
          load();
        }}
        title={editing?.season ? text.editTitle : text.newTitle}
      >
        {editing && (
          <SeasonForm
            key={`${editing.season?.id}-${editing.season?.version}`}
            season={editing.season}
            rooms={data.rooms}
            onSaved={async () => {
              setEditing(null);
              await load();
              setSaved(true);
            }}
          />
        )}
      </EditPanel>
      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        closeText={words.frame.close}
        title={text.removeTitle}
      >
        <p>{text.removeText}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setRemoving(null)}>{words.rooms.stay}</Button>
          <Button kind="danger" onClick={() => removing !== null && removeSeason(removing)}>
            {text.remove}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function SeasonForm({
  season,
  rooms,
  onSaved,
}: {
  season: Season | null;
  rooms: SeasonData['rooms'];
  onSaved: () => void;
}) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.prices.seasons;
  const save = useSend();
  const wrong = save.problem?.body.details?.fields ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const minNights = numberOf(form.get('min_nights'));
    const body = {
      id: season?.id,
      version: season?.version,
      name: form.get('name'),
      start_date: form.get('start_date'),
      end_date: form.get('end_date'),
      priority: numberOf(form.get('priority')) ?? 10,
      rates: rooms.flatMap((room) => {
        const raw = String(form.get(`price-${room.id}`) ?? '').trim();
        // Blank skips this room so any underlying season still applies. Explicit 0 uses room price (6.4.21).
        if (!raw) return [];
        const price = numberOf(raw);
        // Non-blank invalid input sends -1 so server validation rejects it instead of silently dropping the room.
        return [{ room_id: room.id, price_idr: price ?? -1, min_nights: minNights }];
      }),
    };
    if (await save.send('/admin/seasons', body)) onSaved();
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-3">
      <TextField
        label={text.name}
        name="name"
        maxLength={80}
        defaultValue={season?.name}
        error={wrong.includes('name') ? words.rooms.faults.name : undefined}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label={words.prices.firstNight}
          name="start_date"
          type="date"
          defaultValue={season?.start_date}
          error={wrong.includes('start_date') ? words.rooms.examine : undefined}
        />
        <TextField
          label={words.prices.lastNight}
          name="end_date"
          type="date"
          defaultValue={season?.end_date}
          error={wrong.includes('end_date') ? text.badDates : undefined}
        />
      </div>
      <TextField
        label={text.priority}
        name="priority"
        inputMode="numeric"
        hint={text.priorityHint}
        defaultValue={season?.priority ?? 10}
        error={wrong.includes('priority') ? text.badPriority : undefined}
      />
      <fieldset className="flex flex-col gap-3 border-t border-outline pt-3">
        <legend className="font-bold">{text.prices}</legend>
        <p className="text-small text-muted">{text.priceHint}</p>
        {rooms.map((room) => (
          <TextField
            key={room.id}
            label={room.name}
            name={`price-${room.id}`}
            inputMode="numeric"
            defaultValue={season?.rates.find((rate) => rate.room_id === room.id)?.price_idr ?? ''}
            error={wrong.includes('rates') ? words.rooms.examine : undefined}
          />
        ))}
      </fieldset>
      <TextField
        label={words.prices.minNights}
        name="min_nights"
        inputMode="numeric"
        defaultValue={season?.rates.find((rate) => rate.min_nights)?.min_nights ?? ''}
      />
      {save.problem && (
        <Problem
          answer={save.problem}
          language={language}
          also={{ ...words.rooms.errors, VALIDATION_FAILED: words.accounts.checkValues }}
        />
      )}
      <div>
        <Button type="submit" kind="main" busy={save.busy} busyText={words.rooms.saving}>
          {words.rooms.save}
        </Button>
      </div>
    </form>
  );
}
