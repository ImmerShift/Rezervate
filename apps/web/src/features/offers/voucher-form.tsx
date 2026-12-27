'use client';

import { messages, toLanguage } from '@rezervate/i18n';
import { Button, Note, SelectField, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { numberOf, type Room } from '../rooms/types.ts';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useSend } from '../staff/use-send.ts';
import type { Voucher } from './types.ts';

const TYPES = ['percent', 'fixed_idr'] as const;
const DATES = ['valid_from', 'valid_until', 'stay_from', 'stay_until'] as const;

export function VoucherForm({
  voucher,
  propertyId,
  rooms,
  onSaved,
}: {
  voucher: Voucher | null;
  propertyId: number;
  rooms: Room[];
  onSaved: () => void;
}) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.offers;
  const save = useSend();
  const [type, setType] = useState(voucher?.discount_type ?? 'percent');
  const used = (voucher?.uses_count ?? 0) > 0;
  const wrong = save.problem?.body.details?.fields ?? [];
  const faultOf = (field: string) =>
    wrong.includes(field) ? (text.faults[field as keyof typeof text.faults] ?? words.rooms.examine) : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '');
    const body = {
      ...(voucher ? { id: voucher.id, version: voucher.version } : { property_id: propertyId }),
      code: used ? voucher?.code : value('code'),
      discount_type: type,
      discount_value: used ? voucher?.discount_value : (numberOf(form.get('discount_value')) ?? 0),
      min_nights: numberOf(form.get('min_nights')) ?? 1,
      max_uses: numberOf(form.get('max_uses')),
      ...Object.fromEntries(DATES.map((name) => [name, value(name) || null])),
      room_ids: form.getAll('room').map(Number),
      is_active: form.has('is_active'),
    };
    if (await save.send('/admin/vouchers', body)) onSaved();
  }

  const box = 'flex min-h-11 items-center gap-3';

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-3">
      {used && <Note>{text.usedNote}</Note>}
      <TextField
        label={text.code}
        name="code"
        maxLength={40}
        autoCapitalize="characters"
        hint={text.codeHint}
        defaultValue={voucher?.code}
        readOnly={used}
        error={faultOf('code')}
      />
      <SelectField
        label={text.type}
        value={type}
        disabled={used}
        onChange={(event) => setType(event.target.value as typeof type)}
      >
        {TYPES.map((option) => (
          <option key={option} value={option}>
            {text.types[option]}
          </option>
        ))}
      </SelectField>
      <TextField
        label={text.value}
        name="discount_value"
        inputMode="numeric"
        hint={text.valueHint[type]}
        defaultValue={voucher?.discount_value}
        readOnly={used}
        error={faultOf('discount_value')}
      />
      <p className="text-small text-muted">{words.plans.emptyNoLimit}</p>
      <div className="grid grid-cols-2 items-end gap-3">
        <TextField
          label={text.minNights}
          name="min_nights"
          inputMode="numeric"
          defaultValue={voucher?.min_nights}
          error={faultOf('min_nights')}
        />
        <TextField
          label={text.maxUses}
          name="max_uses"
          inputMode="numeric"
          defaultValue={voucher?.max_uses ?? ''}
          error={faultOf('max_uses')}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {DATES.map((name) => (
          <TextField
            key={name}
            label={
              {
                valid_from: text.validFrom,
                valid_until: text.validUntil,
                stay_from: text.stayFrom,
                stay_until: text.stayUntil,
              }[name]
            }
            name={name}
            type="date"
            defaultValue={voucher?.[name] ?? ''}
            error={faultOf(name)}
          />
        ))}
      </div>
      <fieldset className="border-t border-outline pt-3">
        <legend className="font-bold">{text.rooms}</legend>
        <p className="text-small text-muted">{text.roomsHint}</p>
        {rooms.map((room) => (
          <label key={room.id} className={box}>
            <input
              type="checkbox"
              name="room"
              value={room.id}
              defaultChecked={voucher?.room_ids.includes(room.id)}
              className="size-5"
            />
            {room.name}
          </label>
        ))}
      </fieldset>
      <label className={box}>
        <input type="checkbox" name="is_active" defaultChecked={voucher?.is_active ?? true} className="size-5" />
        {text.active}
      </label>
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
