'use client';

import { messages, toLanguage } from '@rezervate/i18n';
import { Button, SelectField, TextAreaField, TextField } from '@rezervate/ui';
import type { FormEvent } from 'react';
import { numberOf } from '../rooms/types.ts';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useSend } from '../staff/use-send.ts';
import type { Extra } from './types.ts';

const MODES = ['per_stay', 'per_night', 'per_guest'] as const;

export function ExtraForm({
  extra,
  propertyId,
  onSaved,
}: {
  extra: Extra | null;
  propertyId: number;
  onSaved: () => void;
}) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.offers;
  const save = useSend();
  const wrong = save.problem?.body.details?.fields ?? [];
  const faultOf = (field: string) => (wrong.includes(field) ? words.rooms.examine : undefined);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '');
    const body = {
      ...(extra ? { id: extra.id, version: extra.version } : { property_id: propertyId }),
      name: value('name'),
      description: value('description') || null,
      pricing_mode: value('pricing_mode'),
      // An empty price is a mistake, so it does not become 0.
      price_idr: numberOf(form.get('price_idr')) ?? -1,
      max_quantity: numberOf(form.get('max_quantity')) ?? 10,
      is_public: form.has('is_public'),
      is_active: form.has('is_active'),
      translations: { id: { name: value('id_name'), description: value('id_description') } },
    };
    if (await save.send('/admin/extras', body)) onSaved();
  }

  const box = 'flex min-h-11 items-center gap-3';

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-3">
      <TextField label={text.name} name="name" maxLength={120} defaultValue={extra?.name} error={faultOf('name')} />
      <TextField
        label={text.indonesianName}
        name="id_name"
        lang="id"
        maxLength={120}
        defaultValue={extra?.translations.id?.name ?? ''}
      />
      <TextAreaField
        label={text.description}
        name="description"
        rows={3}
        maxLength={500}
        defaultValue={extra?.description ?? ''}
        error={faultOf('description')}
      />
      <TextAreaField
        label={text.indonesianDescription}
        name="id_description"
        lang="id"
        rows={3}
        maxLength={500}
        defaultValue={extra?.translations.id?.description ?? ''}
      />
      <TextField
        label={text.price}
        name="price_idr"
        inputMode="numeric"
        defaultValue={extra?.price_idr}
        error={faultOf('price_idr')}
      />
      <SelectField label={text.mode} name="pricing_mode" defaultValue={extra?.pricing_mode ?? 'per_stay'}>
        {MODES.map((mode) => (
          <option key={mode} value={mode}>
            {text.modes[mode]}
          </option>
        ))}
      </SelectField>
      <TextField
        label={text.maxQuantity}
        name="max_quantity"
        inputMode="numeric"
        defaultValue={extra?.max_quantity ?? 10}
        error={faultOf('max_quantity')}
      />
      <label className={box}>
        <input type="checkbox" name="is_public" defaultChecked={extra?.is_public ?? true} className="size-5" />
        {text.isPublic}
      </label>
      <label className={box}>
        <input type="checkbox" name="is_active" defaultChecked={extra?.is_active ?? true} className="size-5" />
        {text.extraActive}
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
