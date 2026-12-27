'use client';

// The profile and the switches of a hotel, close online booking and add a hotel (7.2, 7.1.7).
import { HOTEL_SWITCHES, LOST_ITEM_DAYS } from '@rezervate/domain';
import { messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Dialog, Failed, Loading, Note, SelectField, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useLoad } from './use-load.ts';
import { useSend } from './use-send.ts';

type Profile = Record<(typeof HOTEL_SWITCHES)[number], boolean> & {
  id: number;
  name: string;
  property_type: string;
  address_line: string | null;
  city: string | null;
  region: string | null;
  country_code: string;
  postal_code: string | null;
  latitude: number | null;
  longitude: number | null;
  whatsapp: string | null;
  email: string | null;
  check_in_time: string;
  check_out_time: string;
  lost_item_days: number;
  live: boolean;
  version: number;
};

/** A number as the server wants it. A text that is no number goes as it is, so the server names the field. */
const numberOrText = (value: string) => {
  const trimmed = value.trim();
  return trimmed === '' ? null : Number.isFinite(Number(trimmed)) ? Number(trimmed) : trimmed;
};

export function HotelTab() {
  const { user, active_hotel_id, reload } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.settings;
  const owner = user.role === 'owner';
  const { data, failed, load } = useLoad<{ hotel: Profile }>('/admin/hotel', active_hotel_id);
  const save = useSend();
  const close = useSend();
  const add = useSend();
  const [asking, setAsking] = useState(false);

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  const { hotel } = data;
  const conflict = save.problem?.body.code === 'VERSION_CONFLICT';
  const wrong = save.problem?.body.details?.fields ?? [];
  const faultOf = (field: string) =>
    wrong.includes(field) ? (text.faults[field as keyof typeof text.faults] ?? text.examine) : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name));
    const names = [
      'name',
      'property_type',
      'address_line',
      'city',
      'region',
      'country_code',
      'postal_code',
      'whatsapp',
    ];
    const body = {
      property_id: hotel.id,
      version: hotel.version,
      ...Object.fromEntries([...names, 'email', 'check_in_time', 'check_out_time'].map((name) => [name, value(name)])),
      latitude: numberOrText(value('latitude')),
      longitude: numberOrText(value('longitude')),
      ...Object.fromEntries(HOTEL_SWITCHES.map((key) => [key, form.has(key)])),
      lost_item_days: numberOrText(value('lost_item_days')),
    };
    if (!(await save.send('/admin/hotel', body, 'PATCH'))) return;
    await load();
    // The name of the hotel also shows in the menu.
    await reload();
    save.setDone('saved');
  }

  async function closeBooking() {
    const done = await close.send('/admin/setup/close', { property_id: hotel.id });
    setAsking(false);
    if (done) await load();
  }

  async function addHotel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const body = { name: form.get('new_name'), hotel_code: String(form.get('code')).trim().toUpperCase() };
    if (!(await add.send('/admin/hotels', body))) return;
    target.reset();
    add.setDone('saved');
    await reload();
  }

  const field = (name: keyof Profile & string, label: string, more: object = {}) => (
    <TextField label={label} name={name} defaultValue={String(hotel[name] ?? '')} error={faultOf(name)} {...more} />
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!owner && <Note>{text.readOnly}</Note>}
      {/* The key makes the fields show the saved values. A refused save keeps the typed values (7.2.7). */}
      <form key={`${hotel.id}-${hotel.version}`} onSubmit={submit} noValidate>
        <fieldset disabled={!owner} className="flex min-w-0 flex-col gap-4">
          <Card title={text.nameType}>
            {field('name', text.name, { maxLength: 160 })}
            <SelectField label={text.type} name="property_type" defaultValue={hotel.property_type}>
              <option value="villa">{text.villa}</option>
              <option value="hotel">{text.hotelType}</option>
              <option value="resort">{text.resort}</option>
            </SelectField>
          </Card>
          <Card title={text.addressTitle}>
            {field('address_line', text.address, { maxLength: 255, autoComplete: 'street-address' })}
            <div className="grid gap-3 sm:grid-cols-2">
              {field('city', text.city, { maxLength: 80 })}
              {field('region', text.region, { maxLength: 80 })}
              {field('postal_code', text.postal, { maxLength: 16, inputMode: 'numeric' })}
              {field('country_code', text.country, { maxLength: 2 })}
              {field('latitude', text.latitude, { inputMode: 'decimal' })}
              {field('longitude', text.longitude, { inputMode: 'decimal' })}
            </div>
            <p className="text-small text-muted">{text.mapHint}</p>
          </Card>
          <Card title={text.contact}>
            {field('whatsapp', text.whatsapp, { type: 'tel', maxLength: 30, hint: text.whatsappHint })}
            {field('email', text.email, { type: 'email', maxLength: 190 })}
          </Card>
          <Card title={text.times}>
            <div className="grid gap-3 sm:grid-cols-2">
              {field('check_in_time', text.arrival, { type: 'time' })}
              {field('check_out_time', text.departure, { type: 'time', hint: text.timeHint })}
            </div>
          </Card>
          <Card title={text.functions}>
            {HOTEL_SWITCHES.map((key) => (
              <label key={key} className="flex min-h-11 items-start gap-3">
                <input type="checkbox" name={key} defaultChecked={hotel[key]} className="mt-1 size-5 shrink-0" />
                <span>
                  <span className="block font-semibold">{text.switches[key]}</span>
                  <span className="block text-small text-muted">{text.switchHints[key]}</span>
                </span>
              </label>
            ))}
            {field('lost_item_days', text.lostDays, {
              type: 'number',
              min: LOST_ITEM_DAYS.least,
              max: LOST_ITEM_DAYS.most,
              hint: text.lostHint,
            })}
          </Card>
          {owner && (
            <div className="flex flex-col gap-2">
              {save.problem && (
                <Problem
                  answer={save.problem}
                  language={language}
                  also={{ VERSION_CONFLICT: text.conflict, VALIDATION_FAILED: words.accounts.checkValues }}
                />
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" kind="main" busy={save.busy} busyText={text.saving}>
                  {text.save}
                </Button>
                {conflict && <Button onClick={load}>{text.reload}</Button>}
                <span role="status" className="font-semibold text-success">
                  {save.done && text.saved}
                </span>
              </div>
            </div>
          )}
        </fieldset>
      </form>

      {owner && hotel.live && (
        <Card title={text.close}>
          <p className="text-muted">{text.closeText}</p>
          {close.problem && <Problem answer={close.problem} language={language} />}
          <div>
            <Button kind="danger" onClick={() => setAsking(true)}>
              {text.close}
            </Button>
          </div>
          <Dialog open={asking} onClose={() => setAsking(false)} title={text.close} closeText={words.frame.close}>
            <p>{text.closeText}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => setAsking(false)}>{text.keepOpen}</Button>
              <Button kind="danger" busy={close.busy} onClick={closeBooking}>
                {text.closeNow}
              </Button>
            </div>
          </Dialog>
        </Card>
      )}

      {owner && (
        <Card title={text.addHotel}>
          <form onSubmit={addHotel} className="flex flex-col gap-3">
            <TextField label={text.newName} name="new_name" required minLength={2} maxLength={160} />
            <TextField
              label={text.code}
              name="code"
              hint={text.codeHint}
              required
              pattern="[A-Za-z0-9]{2,8}"
              maxLength={8}
              autoCapitalize="characters"
            />
            {add.problem && (
              <Problem
                answer={add.problem}
                language={language}
                also={{ CODE_IN_USE: text.codeInUse, VALIDATION_FAILED: words.accounts.checkValues }}
              />
            )}
            <div>
              <Button type="submit" busy={add.busy} busyText={text.saving}>
                {text.add}
              </Button>
            </div>
            <p role="status" className="font-semibold text-success">
              {add.done && text.added}
            </p>
          </form>
        </Card>
      )}
    </div>
  );
}
