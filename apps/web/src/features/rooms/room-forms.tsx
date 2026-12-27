'use client';

// The forms of a room type and of a room (6.2). They show in the side panel of the rooms screen.
import { messages, toLanguage } from '@rezervate/i18n';
import { Button, SelectField, TextAreaField, TextField } from '@rezervate/ui';
import { type FormEvent, useEffect } from 'react';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useSend } from '../staff/use-send.ts';
import { numberOf, type Room, type RoomType } from './types.ts';

interface Common {
  /** Called at the first typed change, so leaving can ask first (6.1.6). */
  onDirty: () => void;
  onSaved: () => void;
  onReload: () => void;
}

function useForm() {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.rooms;
  const save = useSend();
  const wrong = save.problem?.body.details?.fields ?? [];
  // The form is long, so the screen moves to the first field that needs a change.
  useEffect(() => {
    if (save.problem) document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus();
  }, [save.problem]);
  const faultOf = (field: string) =>
    wrong.includes(field) ? (text.faults[field as keyof typeof text.faults] ?? text.examine) : undefined;
  return { language, words, text, save, faultOf };
}

function Footer({ form, onReload }: { form: ReturnType<typeof useForm>; onReload: () => void }) {
  const { save, text, language, words } = form;
  const code = save.problem?.body.code;
  const date = save.problem?.body.details?.date;
  const errors = Object.fromEntries(
    Object.entries(text.errors).map(([key, value]) => [key, value.replace('{date}', date ?? '')]),
  );
  return (
    <div className="flex flex-col gap-2">
      {save.problem && (
        <Problem
          answer={save.problem}
          language={language}
          also={{ ...errors, VALIDATION_FAILED: words.accounts.checkValues }}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" kind="main" busy={save.busy} busyText={text.saving}>
          {text.save}
        </Button>
        {code === 'VERSION_CONFLICT' && <Button onClick={onReload}>{text.reload}</Button>}
      </div>
    </div>
  );
}

const group = 'flex min-w-0 flex-col gap-3 border-t border-outline pt-3';
const heading = 'text-large font-bold';

export function TypeForm({
  type,
  propertyId,
  onDirty,
  onSaved,
  onReload,
}: Common & { type: RoomType | null; propertyId: number }) {
  const form = useForm();
  const { text, save, faultOf } = form;
  const indonesian = type?.translations.id ?? {};

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? '');
    const texts = ['name', 'code', 'inventory_mode', 'short_description', 'description', 'before_you_book_notes'];
    const body = {
      ...Object.fromEntries([...texts, 'bed_setup'].map((name) => [name, value(name)])),
      ...Object.fromEntries(
        ['bedrooms', 'bathrooms', 'guests_included', 'max_guests', 'base_rate_idr', 'size_sqm'].map((name) => [
          name,
          numberOf(data.get(name)),
        ]),
      ),
      extra_guest_fee_idr: numberOf(data.get('extra_guest_fee_idr')) ?? 0,
      cleaning_fee_idr: numberOf(data.get('cleaning_fee_idr')) ?? 0,
      default_min_nights: numberOf(data.get('default_min_nights')) ?? 1,
      translations: {
        id: {
          name: value('id_name'),
          short_description: value('id_short_description'),
          description: value('id_description'),
          before_you_book_notes: value('id_before_you_book_notes'),
        },
      },
      ...(type ? { version: type.version, is_active: data.has('is_active') } : { property_id: propertyId }),
    };
    const answer = type
      ? await save.send(`/admin/room-types/${type.id}`, body, 'PATCH')
      : await save.send('/admin/room-types', body);
    if (answer) onSaved();
  }

  const field = (name: keyof RoomType & string, label: string, more: object = {}) => (
    <TextField label={label} name={name} defaultValue={String(type?.[name] ?? '')} error={faultOf(name)} {...more} />
  );
  const amount = (name: keyof RoomType & string, label: string, more: object = {}) =>
    field(name, label, { inputMode: 'numeric', ...more });

  return (
    <form onSubmit={submit} onChange={onDirty} noValidate className="flex min-w-0 flex-col gap-3">
      <h3 className={heading}>{text.details}</h3>
      {field('name', text.name, { maxLength: 120 })}
      {field('code', text.code, { maxLength: 16, autoCapitalize: 'characters', hint: text.typeCodeHint })}
      <SelectField
        label={text.mode}
        name="inventory_mode"
        defaultValue={type?.inventory_mode ?? 'pooled'}
        error={faultOf('inventory_mode')}
      >
        <option value="pooled">{text.modes.pooled}</option>
        <option value="unique">{text.modes.unique}</option>
      </SelectField>
      <div className="grid grid-cols-2 gap-3">
        {amount('bedrooms', text.bedrooms)}
        {field('bathrooms', text.bathrooms, { inputMode: 'decimal', hint: text.bathroomsHint })}
        {amount('guests_included', text.included)}
        {amount('max_guests', text.most)}
        {amount('size_sqm', text.size)}
        {field('bed_setup', text.bed, { maxLength: 120, hint: text.bedHint })}
      </div>

      <div className={group}>
        <h3 className={heading}>{text.priceTitle}</h3>
        {amount('base_rate_idr', text.baseRate, { hint: text.baseHint })}
        {amount('extra_guest_fee_idr', text.extraFee)}
        {amount('cleaning_fee_idr', text.cleaningFee, { hint: text.cleaningHint })}
        {amount('default_min_nights', text.minNights)}
      </div>

      <div className={group}>
        <h3 className={heading}>{text.texts}</h3>
        {field('short_description', text.short, { maxLength: 240 })}
        <TextAreaField
          label={text.description}
          name="description"
          rows={5}
          maxLength={5000}
          defaultValue={type?.description ?? ''}
        />
        <TextAreaField
          label={text.notes}
          name="before_you_book_notes"
          rows={3}
          maxLength={1000}
          hint={text.notesHint}
          defaultValue={type?.before_you_book_notes ?? ''}
        />
      </div>

      <div className={group} lang="id">
        <h3 className={heading}>{text.indonesian}</h3>
        <p className="text-small text-muted">{text.indonesianHint}</p>
        <TextField label={text.name} name="id_name" maxLength={120} defaultValue={indonesian.name ?? ''} />
        <TextField
          label={text.short}
          name="id_short_description"
          maxLength={240}
          defaultValue={indonesian.short_description ?? ''}
        />
        <TextAreaField
          label={text.description}
          name="id_description"
          rows={5}
          maxLength={5000}
          defaultValue={indonesian.description ?? ''}
        />
        <TextAreaField
          label={text.notes}
          name="id_before_you_book_notes"
          rows={3}
          maxLength={1000}
          defaultValue={indonesian.before_you_book_notes ?? ''}
        />
      </div>

      {type && (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="is_active" defaultChecked={type.is_active} className="size-5" />
          {text.typeActive}
        </label>
      )}
      <Footer form={form} onReload={onReload} />
    </form>
  );
}

export function RoomForm({
  room,
  typeId,
  others,
  onDirty,
  onSaved,
  onReload,
}: Common & {
  room: Room | null;
  typeId: number;
  /** The rooms that can be inside this one. */
  others: Room[];
}) {
  const form = useForm();
  const { text, save, faultOf } = form;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = {
      code: String(data.get('code')),
      name: String(data.get('name')),
      floor: String(data.get('floor')),
      floor_rate_idr: numberOf(data.get('floor_rate_idr')),
      ceiling_rate_idr: numberOf(data.get('ceiling_rate_idr')),
      bookable_online: data.has('bookable_online'),
      ...(room ? { version: room.version, is_active: data.has('is_active') } : { room_type_id: typeId }),
    };
    const parts = data.getAll('part').map(Number);
    const changed = room && String([...parts].sort()) !== String([...room.part_ids].sort());
    if (!room) {
      if (await save.send('/admin/rooms', body)) onSaved();
      return;
    }
    // The links first: a refused link leaves the room as it was, with its version.
    if (changed && !(await save.send(`/admin/rooms/${room.id}/links`, { part_ids: parts }, 'PUT'))) return;
    if (await save.send(`/admin/rooms/${room.id}`, body, 'PATCH')) onSaved();
  }

  const field = (name: keyof Room & string, label: string, more: object = {}) => (
    <TextField label={label} name={name} defaultValue={String(room?.[name] ?? '')} error={faultOf(name)} {...more} />
  );

  return (
    <form onSubmit={submit} onChange={onDirty} noValidate className="flex min-w-0 flex-col gap-3">
      {field('name', text.name, { maxLength: 120 })}
      {field('code', text.code, { maxLength: 16, autoCapitalize: 'characters', hint: text.roomCodeHint })}
      {field('floor', text.floor, { maxLength: 16 })}
      {field('floor_rate_idr', text.floorRate, { inputMode: 'numeric', hint: text.limitsHint })}
      {field('ceiling_rate_idr', text.ceilingRate, { inputMode: 'numeric', hint: text.limitsHint })}
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="bookable_online"
          defaultChecked={room?.bookable_online ?? true}
          className="size-5"
        />
        {text.online}
      </label>
      {room && (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="is_active" defaultChecked={room.is_active} className="size-5" />
          {text.active}
        </label>
      )}
      {room && others.length > 0 && (
        <fieldset className={group}>
          <legend className={heading}>{text.inside}</legend>
          <p className="text-small text-muted">{text.insideHint}</p>
          {others.map((other) => (
            <label key={other.id} className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="part"
                value={other.id}
                defaultChecked={room.part_ids.includes(other.id)}
                className="size-5"
              />
              {other.name}
            </label>
          ))}
        </fieldset>
      )}
      <Footer form={form} onReload={onReload} />
    </form>
  );
}
