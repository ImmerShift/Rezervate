'use client';

// Service charge and tax with a sample total, rounding, guest ages and currencies (7.3).
import { CURRENCIES, type Currency, percentValue, withTax } from '@rezervate/domain';
import { fill, formatRupiah, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, SelectField, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useLoad } from './use-load.ts';
import { useSend } from './use-send.ts';

interface Rate {
  currency: Currency;
  rate: number | null;
  fixed_rate: number | null;
}

interface Money {
  tax_percent: string;
  service_charge_percent: string;
  tax_mode: 'added' | 'included';
  tax_compounds_on_service: boolean;
  rounding_step_idr: number;
  rounding_mode: string;
  free_child_max_age: number;
  adult_from_age: number;
  infant_below_age: number;
  currencies: Currency[];
  rates: Rate[];
  version: number;
}

export function MoneyTab() {
  const { user, reload } = useMe();
  const words = messages(toLanguage(user.locale));
  // 1 set of money settings for the business, so the hotel does not change what shows.
  const { data, failed, load } = useLoad<Money>('/admin/settings', null);
  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  return <MoneyForm key={data.version} data={data} load={load} reload={reload} />;
}

function MoneyForm({ data, load, reload }: { data: Money; load: () => Promise<void>; reload: () => Promise<void> }) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.settings;
  const save = useSend();
  const [tax, setTax] = useState({
    service: data.service_charge_percent,
    tax: data.tax_percent,
    mode: data.tax_mode,
    onService: data.tax_compounds_on_service,
  });
  const [price, setPrice] = useState('1000000');
  const wrong = save.problem?.body.details?.fields ?? [];
  const faultOf = (field: string) =>
    wrong.includes(field) ? (text.faults[field as keyof typeof text.faults] ?? text.examine) : undefined;

  // The total shows before the owner saves (7.3.4). The same code calculates it for a booking.
  const service = percentValue(tax.service);
  const rate = percentValue(tax.tax);
  const amount = /^\d{1,12}$/.test(price) ? Number(price) : null;
  const sample =
    service === null || rate === null || amount === null
      ? null
      : withTax(amount, { serviceCharge: service, tax: rate, mode: tax.mode, taxOnService: tax.onService });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const number = (name: string) => Number(form.get(name));
    const body = {
      version: data.version,
      service_charge_percent: tax.service,
      tax_percent: tax.tax,
      tax_mode: tax.mode,
      tax_compounds_on_service: tax.onService,
      rounding_step_idr: number('rounding_step_idr'),
      rounding_mode: form.get('rounding_mode'),
      free_child_max_age: number('free_child_max_age'),
      adult_from_age: number('adult_from_age'),
      infant_below_age: number('infant_below_age'),
      currencies: form.getAll('currency'),
    };
    if (!(await save.send('/admin/settings', body, 'PATCH'))) return;
    await load();
    await reload();
  }

  const age = (name: 'free_child_max_age' | 'adult_from_age' | 'infant_below_age', label: string, most: number) => (
    <TextField
      label={label}
      name={name}
      type="number"
      min={0}
      max={most}
      defaultValue={data[name]}
      error={faultOf(name)}
    />
  );
  const lines = sample && [
    [text.sampleRoom, sample.price],
    [text.sampleService, sample.serviceCharge],
    [text.sampleTax, sample.tax],
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-4">
        <Card title={text.taxTitle}>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={text.servicePercent}
              inputMode="decimal"
              value={tax.service}
              onChange={(event) => setTax({ ...tax, service: event.target.value })}
              hint={text.percentHint}
              error={service === null ? text.faults.service_charge_percent : faultOf('service_charge_percent')}
            />
            <TextField
              label={text.taxPercent}
              inputMode="decimal"
              value={tax.tax}
              onChange={(event) => setTax({ ...tax, tax: event.target.value })}
              hint={text.percentHint}
              error={rate === null ? text.faults.tax_percent : faultOf('tax_percent')}
            />
          </div>
          <fieldset className="flex flex-col">
            <legend className="text-small font-semibold">{text.taxMode}</legend>
            {(['added', 'included'] as const).map((mode) => (
              <label key={mode} className="flex min-h-11 items-center gap-3">
                <input
                  type="radio"
                  name="tax_mode"
                  className="size-5"
                  checked={tax.mode === mode}
                  onChange={() => setTax({ ...tax, mode })}
                />
                {mode === 'added' ? text.taxAdded : text.includedMode}
              </label>
            ))}
          </fieldset>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={tax.onService}
              onChange={(event) => setTax({ ...tax, onService: event.target.checked })}
            />
            {text.compounds}
          </label>
          <div className="flex flex-col gap-2 rounded-md bg-info-soft p-3">
            <h3 className="font-bold">{text.sampleTitle}</h3>
            <TextField
              label={text.samplePrice}
              inputMode="numeric"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
            {lines && (
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 tabular-nums">
                {lines.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt>{label}</dt>
                    <dd className="text-right">{formatRupiah(value as number)}</dd>
                  </div>
                ))}
                <dt className="border-t border-outline pt-1 font-bold">{text.sampleTotal}</dt>
                <dd className="border-t border-outline pt-1 text-right font-bold">{formatRupiah(sample.total)}</dd>
              </dl>
            )}
          </div>
        </Card>

        <Card title={text.roundTitle}>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label={text.step} name="rounding_step_idr" defaultValue={data.rounding_step_idr}>
              {[1, 100, 500, 1000, 5000, 10000].map((step) => (
                <option key={step} value={step}>
                  {formatRupiah(step)}
                </option>
              ))}
            </SelectField>
            <SelectField label={text.direction} name="rounding_mode" defaultValue={data.rounding_mode}>
              {(['nearest', 'up', 'down', 'none'] as const).map((mode) => (
                <option key={mode} value={mode}>
                  {text[mode]}
                </option>
              ))}
            </SelectField>
          </div>
          <p className="text-small text-muted">{text.roundHint}</p>
        </Card>

        <Card title={text.agesTitle}>
          <div className="grid gap-3 sm:grid-cols-3">
            {age('free_child_max_age', text.freeAge, 17)}
            {age('adult_from_age', text.adultAge, 21)}
            {age('infant_below_age', text.infantAge, 5)}
          </div>
        </Card>

        <Card title={text.currenciesTitle}>
          <p className="text-small text-muted">{text.currenciesHint}</p>
          <div className="flex flex-wrap gap-x-5">
            {CURRENCIES.map((currency) => (
              <label key={currency} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  name="currency"
                  value={currency}
                  className="size-5"
                  defaultChecked={data.currencies.includes(currency)}
                />
                {currency}
              </label>
            ))}
          </div>
        </Card>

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
          {save.problem?.body.code === 'VERSION_CONFLICT' && <Button onClick={load}>{text.reload}</Button>}
        </div>
      </form>

      {data.currencies.length > 0 && (
        <Card title={text.rateTitle}>
          {data.rates
            .filter(({ currency }) => data.currencies.includes(currency))
            .map((row) => (
              <RateRow key={`${row.currency}-${row.fixed_rate}`} row={row} load={load} />
            ))}
        </Card>
      )}
    </div>
  );
}

function RateRow({ row, load }: { row: Rate; load: () => Promise<void> }) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const text = messages(language).settings;
  const save = useSend();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get('rate')).trim();
    // A text that is no number goes as it is, so the server refuses it.
    const rate = typed === '' ? null : Number.isFinite(Number(typed)) ? Number(typed) : typed;
    if (await save.send(`/admin/exchange-rates/${row.currency}`, { fixed_rate: rate }, 'PUT')) await load();
  }

  // An exchange rate is an estimate, not money, so it can have decimals.
  const shown =
    row.rate === null ? null : `Rp ${new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(row.rate)}`;
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 border-b border-outline pb-3 last:border-0 last:pb-0">
      <p className="font-semibold">
        {shown ? fill(text.rateLine, { currency: row.currency, amount: shown }) : `${row.currency}: ${text.rateHidden}`}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <TextField
            label={fill(text.fixedRate, { currency: row.currency })}
            name="rate"
            inputMode="decimal"
            defaultValue={row.fixed_rate ?? ''}
            hint={text.fixedHint}
          />
        </div>
        <Button type="submit" busy={save.busy} busyText={text.saving}>
          {text.saveRate}
        </Button>
      </div>
      {save.problem && <Problem answer={save.problem} language={language} />}
    </form>
  );
}
