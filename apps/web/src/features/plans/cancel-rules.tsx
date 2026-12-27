'use client';

// Cancel and deposit rules, with the calendar dates of a sample arrival (6.6.4 to 6.6.8).
import { addDays, CANCEL_TEMPLATES, todayIn } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, Note, SelectField, TextAreaField, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { dayShown } from '../prices/shared.ts';
import { numberOf } from '../rooms/types.ts';
import { EditPanel } from '../staff/edit-panel.tsx';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { useSend } from '../staff/use-send.ts';
import type { CancelRule, Rules } from './types.ts';

const TEMPLATES = ['flexible', 'moderate', 'strict', 'non_refundable', 'custom'] as const;
const BASES = ['percent_of_paid', 'percent_of_total'] as const;
/** How far ahead the sample arrival is. */
const SAMPLE_DAYS = 60;

export function CancelRules({ mayChange }: { mayChange: boolean }) {
  const { user, active_hotel_id } = useMe();
  const words = messages(toLanguage(user.locale));
  const text = words.plans.rules;
  const { data, failed, load } = useLoad<Rules>('/admin/policies', active_hotel_id);
  /** `null` adds a rule. */
  const [editing, setEditing] = useState<{ rule: CancelRule | null } | null>(null);
  const [saved, setSaved] = useState(false);

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  return (
    <div className="flex flex-col gap-3">
      {mayChange && (
        <div>
          <Button
            kind="main"
            icon="add"
            onClick={() => {
              setSaved(false);
              setEditing({ rule: null });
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
      {data.items.map((rule) => (
        <Card
          key={rule.id}
          title={rule.name}
          action={
            mayChange && (
              <Button
                onClick={() => {
                  setSaved(false);
                  setEditing({ rule });
                }}
              >
                {words.plans.edit}
                <span className="sr-only"> {rule.name}</span>
              </Button>
            )
          }
        >
          <p>{fill(text.summary, { deposit: rule.deposit_percent, days: rule.balance_due_days })}</p>
          <p className="break-words text-small text-muted">{rule.description}</p>
        </Card>
      ))}
      <EditPanel
        open={editing !== null}
        onClose={() => {
          setEditing(null);
          load();
        }}
        title={editing?.rule ? text.editTitle : text.newTitle}
      >
        {editing && (
          <RuleForm
            key={`${editing.rule?.id}-${editing.rule?.version}`}
            rule={editing.rule}
            propertyId={data.hotel.id}
            onSaved={async () => {
              setEditing(null);
              await load();
              setSaved(true);
            }}
          />
        )}
      </EditPanel>
    </div>
  );
}

interface Row {
  key: number;
  days: string;
  percent: string;
}
const rowsOf = (steps: readonly { days_before: number; refund_percent: number }[]): Row[] =>
  steps.map((step, key) => ({ key, days: String(step.days_before), percent: String(step.refund_percent) }));

function RuleForm({ rule, propertyId, onSaved }: { rule: CancelRule | null; propertyId: number; onSaved: () => void }) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.plans.rules;
  const save = useSend();
  const start = CANCEL_TEMPLATES.flexible;
  const [preset, setPreset] = useState<CancelRule['preset']>(rule?.preset ?? 'flexible');
  const [rows, setRows] = useState(() => rowsOf(rule?.windows ?? start.windows));
  const [deposit, setDeposit] = useState(String(rule?.deposit_percent ?? start.deposit));
  const [balance, setBalance] = useState(String(rule?.balance_due_days ?? start.balanceDays));
  const wrong = save.problem?.body.details?.fields ?? [];
  const faultOf = (field: string) => (wrong.includes(field) ? words.rooms.examine : undefined);

  // A template fills the steps, the deposit and the balance days. The person can change each of them.
  function fillFrom(chosen: CancelRule['preset']) {
    setPreset(chosen);
    if (chosen === 'custom') return;
    const template = CANCEL_TEMPLATES[chosen];
    setRows(rowsOf(template.windows));
    setDeposit(String(template.deposit));
    setBalance(String(template.balanceDays));
  }
  const edit = (key: number, part: Partial<Row>) => {
    setPreset('custom');
    setRows(rows.map((row) => (row.key === key ? { ...row, ...part } : row)));
  };

  const steps = rows.map((row) => ({
    days_before: numberOf(row.days) ?? '',
    refund_percent: numberOf(row.percent) ?? '',
  }));

  // 6.6.7: what the steps mean for 1 sample arrival.
  const arrival = addDays(todayIn('Asia/Makassar', new Date()), SAMPLE_DAYS);
  const day = dayShown(language, { year: 'numeric' });
  const sample = steps
    .filter(
      (step): step is { days_before: number; refund_percent: number } =>
        Number.isInteger(step.days_before) && Number.isInteger(step.refund_percent),
    )
    .filter((step) => step.days_before >= 0 && step.days_before <= 365 && step.refund_percent > 0)
    .sort((a, b) => b.days_before - a.days_before)
    .map((step) => ({ last: addDays(arrival, -step.days_before), percent: step.refund_percent }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '');
    const body = {
      code: value('code'),
      name: value('name'),
      preset,
      windows: steps,
      refund_basis: value('refund_basis'),
      deposit_percent: numberOf(deposit),
      balance_due_days: numberOf(balance),
      description: value('description'),
      translations: { id: { description: value('id_description') } },
      ...(rule ? { version: rule.version } : { property_id: propertyId }),
    };
    const answer = rule
      ? await save.send(`/admin/policies/${rule.id}`, body, 'PATCH')
      : await save.send('/admin/policies', body);
    if (answer) onSaved();
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-3">
      <SelectField
        label={text.template}
        value={preset}
        onChange={(event) => fillFrom(event.target.value as CancelRule['preset'])}
      >
        {TEMPLATES.map((template) => (
          <option key={template} value={template}>
            {text.templates[template]}
          </option>
        ))}
      </SelectField>
      <TextField
        label={words.plans.name}
        name="name"
        maxLength={120}
        defaultValue={rule?.name}
        error={faultOf('name')}
      />
      <TextField
        label={words.plans.code}
        name="code"
        maxLength={24}
        autoCapitalize="characters"
        defaultValue={rule?.code}
        error={faultOf('code')}
      />
      <fieldset className="flex flex-col gap-3 border-t border-outline pt-3">
        <legend className="font-bold">{text.steps}</legend>
        {rows.length === 0 && <p className="text-muted">{text.noSteps}</p>}
        {rows.map((row, index) => (
          <div key={row.key} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <TextField
              label={text.daysBefore}
              inputMode="numeric"
              value={row.days}
              onChange={(event) => edit(row.key, { days: event.target.value })}
            />
            <TextField
              label={text.refund}
              inputMode="numeric"
              value={row.percent}
              onChange={(event) => edit(row.key, { percent: event.target.value })}
            />
            <Button
              data-changes=""
              onClick={() => {
                setPreset('custom');
                setRows(rows.filter((other) => other.key !== row.key));
              }}
            >
              <span aria-hidden="true">×</span>
              <span className="sr-only">{fill(text.removeStep, { number: index + 1 })}</span>
            </Button>
          </div>
        ))}
        {faultOf('windows') && <p className="text-small font-semibold text-error">{text.fault}</p>}
        <div>
          <Button
            data-changes=""
            icon="add"
            onClick={() => {
              setPreset('custom');
              setRows([...rows, { key: Math.max(-1, ...rows.map((row) => row.key)) + 1, days: '', percent: '' }]);
            }}
          >
            {text.addStep}
          </Button>
        </div>
        <div className="rounded-md bg-info-soft p-3" aria-live="polite">
          <p className="font-semibold">{fill(text.example, { date: day(arrival) })}</p>
          {sample.length === 0 && <p>{text.never}</p>}
          {sample.map((step) => (
            <p key={step.last}>{fill(text.upTo, { date: day(step.last), percent: step.percent })}</p>
          ))}
          {sample.length > 0 && <p>{fill(text.after, { date: day(sample.at(-1)?.last ?? arrival) })}</p>}
        </div>
      </fieldset>
      <SelectField label={text.basis} name="refund_basis" defaultValue={rule?.refund_basis ?? 'percent_of_paid'}>
        {BASES.map((basis) => (
          <option key={basis} value={basis}>
            {text.bases[basis]}
          </option>
        ))}
      </SelectField>
      <TextField
        label={text.deposit}
        hint={text.depositHint}
        inputMode="numeric"
        value={deposit}
        onChange={(event) => setDeposit(event.target.value)}
        error={faultOf('deposit_percent')}
      />
      <TextField
        label={text.balance}
        inputMode="numeric"
        value={balance}
        onChange={(event) => setBalance(event.target.value)}
        error={faultOf('balance_due_days')}
      />
      <TextAreaField
        label={text.text}
        name="description"
        rows={4}
        maxLength={1000}
        hint={text.textHint}
        defaultValue={rule?.description}
        error={faultOf('description')}
      />
      <TextAreaField
        label={text.textId}
        name="id_description"
        lang="id"
        rows={4}
        maxLength={1000}
        defaultValue={rule?.translations.id?.description ?? ''}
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
