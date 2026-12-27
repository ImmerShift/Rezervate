'use client';

// The data processing terms: read, accept, and see who accepted (24.1.1 to 24.1.7).
import { can } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, Note } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useLoad } from './use-load.ts';
import { useSend } from './use-send.ts';

interface Terms {
  version: string;
  text: string;
  companies: { name: string; data: string; reason: string }[];
  accepted_now: boolean;
  accepted: { version: string; person: string; at: string; text: string }[];
}

export function DataTerms() {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const title = <h1 className="text-title font-bold">{words.terms.title}</h1>;
  return (
    <div className="flex max-w-2xl min-w-0 flex-col gap-4">
      {title}
      {can(user.role, 'manageStaff') ? <TermsBody /> : <p className="text-muted">{words.staff.noAccess}</p>}
    </div>
  );
}

function TermsBody() {
  const { user, reload } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.terms;
  const { data, failed, load } = useLoad<Terms>(`/admin/data-terms?locale=${language}`, null);
  const save = useSend();
  const [agreed, setAgreed] = useState(false);

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }

  async function accept(event: FormEvent) {
    event.preventDefault();
    if (!(await save.send('/admin/data-terms/accept', { version: data?.version, locale: language }))) return;
    await load();
    // The notice at the top of each page goes away.
    await reload();
  }

  const time = (at: string) =>
    new Date(at).toLocaleString(language === 'id' ? 'id-ID' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <>
      <Note>{text.draft}</Note>
      <Card title={fill(text.version, { version: data.version })}>
        <p className="whitespace-pre-line">{data.text}</p>
      </Card>
      <Card title={text.companies}>
        <ul className="flex flex-col divide-y divide-outline">
          {data.companies.map((company) => (
            <li key={company.name} className="py-3 first:pt-0 last:pb-0">
              <p className="font-bold">{company.name}</p>
              <p>{fill(text.gets, { data: company.data })}</p>
              <p className="text-muted">{fill(text.why, { reason: company.reason })}</p>
            </li>
          ))}
        </ul>
      </Card>
      {data.accepted_now ? (
        <p role="status" className="font-semibold text-success">
          {text.accepted}
        </p>
      ) : (
        <form onSubmit={accept} className="flex flex-col gap-3">
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              required
              className="size-5 shrink-0"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
            />
            {text.agree}
          </label>
          {save.problem && <Problem answer={save.problem} language={language} />}
          <div>
            <Button type="submit" kind="main" busy={save.busy} busyText={words.settings.saving}>
              {text.accept}
            </Button>
          </div>
        </form>
      )}
      {data.accepted.length > 0 && (
        <Card title={text.earlier}>
          <ul className="flex flex-col gap-3">
            {data.accepted.map((row) => (
              <li key={row.version}>
                <p>{fill(text.by, { person: row.person, time: time(row.at), version: row.version })}</p>
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-link">
                    {text.show}
                  </summary>
                  <p className="whitespace-pre-line text-muted">{row.text}</p>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
