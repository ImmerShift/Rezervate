'use client';

// How long guest data stays (7.5.8, 7.5.9) and the guest texts of a hotel (7.5.7, 7.5.13).
import { GUEST_DATA_KEEP_MONTHS, ID_PHOTO_KEEP_DAYS, TEXT_KINDS, type TextKind } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, Note, TextAreaField, TextField } from '@rezervate/ui';
import type { FormEvent } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useLoad } from './use-load.ts';
import { useSend } from './use-send.ts';

interface Times {
  id_photo_keep_days: number;
  guest_data_keep_months: number;
  version: number;
}

interface Texts {
  hotel: { id: number; name: string; slug: string };
  texts: Record<TextKind, { body: string; version: number }>;
}

function TimesForm() {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.settings;
  const { data, failed, load } = useLoad<Times>('/admin/settings', null);
  const save = useSend();
  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  const wrong = save.problem?.body.details?.fields ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // An empty field is no number, so the server names it. Number('') would save 0 days.
    const number = (name: string) => (String(form.get(name)).trim() === '' ? null : Number(form.get(name)));
    const body = {
      version: data?.version,
      id_photo_keep_days: number('id_photo_keep_days'),
      guest_data_keep_months: number('guest_data_keep_months'),
    };
    if (!(await save.send('/admin/settings', body, 'PATCH'))) return;
    await load();
    save.setDone('saved');
  }

  const field = (
    name: 'id_photo_keep_days' | 'guest_data_keep_months',
    label: string,
    hint: string,
    limits: { least: number; most: number },
  ) => (
    <TextField
      label={label}
      name={name}
      type="number"
      min={limits.least}
      max={limits.most}
      defaultValue={data[name]}
      hint={hint}
      error={wrong.includes(name) ? hint : undefined}
    />
  );

  return (
    <form key={data.version} onSubmit={submit} noValidate>
      <Card title={text.dataTimes}>
        {field('id_photo_keep_days', text.idDays, text.idDaysHint, ID_PHOTO_KEEP_DAYS)}
        {field('guest_data_keep_months', text.months, text.monthsHint, GUEST_DATA_KEEP_MONTHS)}
        {save.problem && (
          <Problem
            answer={save.problem}
            language={language}
            also={{ VERSION_CONFLICT: text.conflict, VALIDATION_FAILED: words.accounts.checkValues }}
          />
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" busy={save.busy} busyText={text.saving}>
            {text.save}
          </Button>
          <span role="status" className="font-semibold text-success">
            {save.done && text.saved}
          </span>
        </div>
      </Card>
    </form>
  );
}

function TextForm({ kind, data, load }: { kind: TextKind; data: Texts; load: () => Promise<void> }) {
  const { user } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.settings;
  const save = useSend();
  const own = data.texts[kind];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = String(new FormData(event.currentTarget).get('body'));
    if (!(await save.send(`/admin/settings/guest-texts/${kind}`, { property_id: data.hotel.id, body }, 'PUT'))) return;
    await load();
    save.setDone('saved');
  }

  return (
    <form onSubmit={submit}>
      <Card title={text.textKinds[kind]}>
        <TextAreaField
          key={`${data.hotel.id}-${own.version}`}
          label={text.textKinds[kind]}
          name="body"
          rows={6}
          maxLength={20_000}
          defaultValue={own.body}
          hint={text.textHint}
        />
        {save.problem && <Problem answer={save.problem} language={language} />}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" busy={save.busy} busyText={text.saving}>
            {text.saveText}
          </Button>
          <a
            href={`/${kind}?hotel=${encodeURIComponent(data.hotel.slug)}`}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center font-semibold text-link"
          >
            {text.seePage}
          </a>
          <span role="status" className="font-semibold text-success">
            {save.done && text.saved}
          </span>
        </div>
      </Card>
    </form>
  );
}

export function DataTab() {
  const { user, active_hotel_id } = useMe();
  const words = messages(toLanguage(user.locale));
  const text = words.settings;
  const { data, failed, load } = useLoad<Texts>('/admin/settings/guest-texts', active_hotel_id);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <TimesForm />
      {data ? (
        <>
          <h2 className="text-large font-bold">{fill(text.textsFor, { hotel: data.hotel.name })}</h2>
          <Note>{text.textsDraft}</Note>
          {TEXT_KINDS.map((kind) => (
            <TextForm key={`${data.hotel.id}-${kind}`} kind={kind} data={data} load={load} />
          ))}
        </>
      ) : failed ? (
        <Failed words={words.states} onRetry={load} />
      ) : (
        <Loading words={words.states} onRetry={load} />
      )}
    </div>
  );
}
