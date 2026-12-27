'use client';

// The own web address of the business and the start of booking numbers (7.5.4 to 7.5.6).
import { BOOKING_PREFIX } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, TextField } from '@rezervate/ui';
import type { FormEvent } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useLoad } from './use-load.ts';
import { useSend } from './use-send.ts';

interface Web {
  reference_prefix: string;
  custom_domain: string | null;
  domain_target: string;
  version: number;
}

export function WebTab() {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.settings;
  const { data, failed, load } = useLoad<Web>('/admin/settings', null);
  const save = useSend();
  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  const wrong = save.problem?.body.details?.fields ?? [];
  const code = save.problem?.body.code;
  const domainFault = wrong.includes('custom_domain')
    ? text.customDomainWrong
    : code === 'DOMAIN_IN_USE'
      ? text.domainTaken
      : code === 'DOMAIN_NOT_POINTED'
        ? text.domainNotPointed
        : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // People paste the whole address from their browser. Only the name counts.
    const domain = String(form.get('custom_domain'))
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '');
    const body = {
      version: data?.version,
      custom_domain: domain || null,
      reference_prefix: String(form.get('reference_prefix')).trim().toUpperCase(),
    };
    if (!(await save.send('/admin/settings', body, 'PATCH'))) return;
    await load();
    save.setDone('saved');
  }

  const record = [
    [text.recordType, 'CNAME'],
    [text.recordName, text.recordNameText],
    [text.recordValue, data.domain_target],
  ];
  const url = `https://${data.custom_domain ?? data.domain_target}/`;

  return (
    // The key makes the fields show the saved values. A refused save keeps the typed values.
    <form key={data.version} onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-4">
      <Card title={text.ownAddress}>
        <p className="break-all">{fill(text.addressNow, { url })}</p>
        <p className="text-muted">{text.ownAddressText}</p>
        <dl className="flex flex-col gap-2 rounded-md border border-outline p-3">
          {record.map(([label, value]) => (
            <div key={label}>
              <dt className="text-small text-muted">{label}</dt>
              <dd className="break-all font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <TextField
          label={text.customDomain}
          name="custom_domain"
          defaultValue={data.custom_domain ?? ''}
          hint={text.customDomainHint}
          error={domainFault}
          maxLength={255}
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
        />
      </Card>
      <Card title={text.numbers}>
        <TextField
          label={text.prefix}
          name="reference_prefix"
          defaultValue={data.reference_prefix}
          hint={text.prefixHint}
          error={wrong.includes('reference_prefix') ? text.prefixHint : undefined}
          maxLength={6}
          pattern={BOOKING_PREFIX.source}
          autoCapitalize="characters"
        />
      </Card>
      {save.problem && !domainFault && (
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
        {code === 'VERSION_CONFLICT' && <Button onClick={load}>{text.reload}</Button>}
        <span role="status" className="font-semibold text-success">
          {save.done && text.saved}
        </span>
      </div>
    </form>
  );
}
