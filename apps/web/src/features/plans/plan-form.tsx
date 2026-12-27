'use client';

import { messages, toLanguage } from '@rezervate/i18n';
import { Button, SelectField, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { numberOf, type Room } from '../rooms/types.ts';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useSend } from '../staff/use-send.ts';
import type { CancelRule, Plan } from './types.ts';

const CHANGES = ['none', 'percent', 'fixed_idr'] as const;
const MEALS = ['none', 'breakfast', 'half_board', 'full_board'] as const;
const NUMBERS = ['min_nights', 'max_nights', 'advance_purchase_min_days'] as const;
const DATES = ['booking_from', 'booking_until', 'stay_from', 'stay_until'] as const;

export function PlanForm({
  plan,
  rules,
  rooms,
  onSaved,
}: {
  plan: Plan | null;
  rules: CancelRule[];
  rooms: Room[];
  onSaved: () => void;
}) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.plans;
  const save = useSend();
  const [change, setChange] = useState(plan?.derivation_type ?? 'none');
  const wrong = save.problem?.body.details?.fields ?? [];
  const faultOf = (field: string) =>
    wrong.includes(field) ? (text.faults[field as keyof typeof text.faults] ?? words.rooms.examine) : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '');
    const body = {
      code: value('code'),
      name: value('name'),
      policy_id: Number(form.get('policy_id')),
      derivation_type: change,
      derivation_value: change === 'none' ? 0 : (numberOf(form.get('derivation_value')) ?? 0),
      meals_included: value('meals_included'),
      min_nights: numberOf(form.get('min_nights')) ?? 1,
      max_nights: numberOf(form.get('max_nights')),
      advance_purchase_min_days: numberOf(form.get('advance_purchase_min_days')),
      ...Object.fromEntries(DATES.map((name) => [name, value(name) || null])),
      is_public: form.has('is_public'),
      translations: { id: { name: value('id_name') } },
      room_ids: form.getAll('room').map(Number),
      ...(plan ? { version: plan.version, is_active: form.has('is_active') } : {}),
    };
    const answer = plan
      ? await save.send(`/admin/rate-plans/${plan.id}`, body, 'PATCH')
      : await save.send('/admin/rate-plans', body);
    if (answer) onSaved();
  }

  const box = 'flex min-h-11 items-center gap-3';
  const field = (name: keyof Plan & string, label: string, more: object = {}) => (
    <TextField label={label} name={name} defaultValue={String(plan?.[name] ?? '')} error={faultOf(name)} {...more} />
  );

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-3">
      {field('name', text.name, { maxLength: 120 })}
      <TextField
        label={text.indonesianName}
        name="id_name"
        lang="id"
        maxLength={120}
        defaultValue={plan?.translations.id?.name ?? ''}
      />
      {field('code', text.code, { maxLength: 16, autoCapitalize: 'characters', hint: text.codeHint })}
      <SelectField label={text.rule} name="policy_id" defaultValue={plan?.policy_id}>
        {rules.map((rule) => (
          <option key={rule.id} value={rule.id}>
            {rule.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={text.change}
        value={change}
        onChange={(event) => setChange(event.target.value as typeof change)}
      >
        {CHANGES.map((type) => (
          <option key={type} value={type}>
            {text.changes[type]}
          </option>
        ))}
      </SelectField>
      {change !== 'none' && field('derivation_value', text.amount, { inputMode: 'text', hint: text.amountHint })}
      <SelectField label={text.meals} name="meals_included" defaultValue={plan?.meals_included ?? 'none'}>
        {MEALS.map((meal) => (
          <option key={meal} value={meal}>
            {text.mealNames[meal]}
          </option>
        ))}
      </SelectField>

      <fieldset className="border-t border-outline pt-3">
        <legend className="font-bold">{text.rooms}</legend>
        {rooms.map((room) => (
          <label key={room.id} className={box}>
            <input
              type="checkbox"
              name="room"
              value={room.id}
              defaultChecked={plan ? plan.room_ids.includes(room.id) : true}
              className="size-5"
            />
            {room.name}
          </label>
        ))}
        {faultOf('room_ids') && <p className="text-small font-semibold text-error">{faultOf('room_ids')}</p>}
      </fieldset>

      <fieldset className="flex flex-col gap-3 border-t border-outline pt-3">
        <legend className="font-bold">{text.limits}</legend>
        <p className="text-small text-muted">{text.emptyNoLimit}</p>
        <div className="grid grid-cols-2 items-end gap-3">
          {NUMBERS.map((name) => (
            <div key={name}>
              {field(
                name,
                { min_nights: text.minNights, max_nights: text.maxNights, advance_purchase_min_days: text.advance }[
                  name
                ],
                { inputMode: 'numeric' },
              )}
            </div>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {DATES.map((name) => (
            <div key={name}>
              {field(
                name,
                {
                  booking_from: text.bookingFrom,
                  booking_until: text.bookingUntil,
                  stay_from: text.stayFrom,
                  stay_until: text.stayUntil,
                }[name],
                { type: 'date' },
              )}
            </div>
          ))}
        </div>
      </fieldset>

      <label className={box}>
        <input type="checkbox" name="is_public" defaultChecked={plan?.is_public ?? true} className="size-5" />
        {text.isPublic}
      </label>
      {plan && (
        <label className={box}>
          <input type="checkbox" name="is_active" defaultChecked={plan.is_active} className="size-5" />
          {text.active}
        </label>
      )}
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
