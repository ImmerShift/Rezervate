'use client';

// The house rules of the hotel. Each save makes a new version (6.6.9).
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Failed, Loading, TextAreaField } from '@rezervate/ui';
import type { FormEvent } from 'react';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { useSend } from '../staff/use-send.ts';

interface House {
  hotel: { id: number };
  version: number;
  content: string;
  content_id: string;
}

export function HouseRules({ mayChange }: { mayChange: boolean }) {
  const { user, active_hotel_id } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.plans.house;
  const { data, failed, load } = useLoad<House>('/admin/house-rules', active_hotel_id);
  const save = useSend();

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  const wrong = save.problem?.body.details?.fields ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      property_id: data?.hotel.id,
      version: data?.version,
      content: form.get('content'),
      content_id: form.get('content_id'),
    };
    if (!(await save.send('/admin/house-rules', body, 'PUT'))) return;
    await load();
    save.setDone('saved');
  }

  return (
    <form
      key={data.version}
      onSubmit={submit}
      onChange={() => save.setDone('')}
      noValidate
      className="flex flex-col gap-3"
    >
      <p className="text-small text-muted">
        {data.version ? fill(text.version, { version: data.version }) : text.none}
      </p>
      <TextAreaField
        label={text.english}
        name="content"
        rows={10}
        maxLength={20000}
        hint={text.hint}
        readOnly={!mayChange}
        defaultValue={data.content}
        error={wrong.includes('content') ? words.rooms.examine : undefined}
      />
      <TextAreaField
        label={text.indonesian}
        name="content_id"
        lang="id"
        rows={10}
        maxLength={20000}
        readOnly={!mayChange}
        defaultValue={data.content_id}
      />
      {save.problem && (
        <Problem
          answer={save.problem}
          language={language}
          also={{ ...words.rooms.errors, VALIDATION_FAILED: words.accounts.checkValues }}
        />
      )}
      <p role="status" className="font-semibold text-success">
        {save.done && text.saved}
      </p>
      {mayChange && (
        <div>
          <Button type="submit" kind="main" busy={save.busy} busyText={words.rooms.saving}>
            {text.save}
          </Button>
        </div>
      )}
    </form>
  );
}
