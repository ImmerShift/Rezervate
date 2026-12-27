'use client';

// After a temporary password, a person chooses an own one before anything else.
import { messages } from '@rezervate/i18n';
import { Button, PasswordField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { type Answer, call } from './api.ts';
import { AuthPage } from './auth-page.tsx';
import { Problem } from './problem.tsx';

interface Props {
  language: 'en' | 'id';
  onDone: () => Promise<void>;
  onSignOut: () => void;
}

export function ChoosePassword({ language, onDone, onSignOut }: Props) {
  const words = messages(language);
  const text = words.staff;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Answer | null>(null);
  const eye = { showText: text.show, hideText: text.hide, maxLength: 200, required: true };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setProblem(null);
    const body = { current_password: form.get('current'), new_password: form.get('new') };
    const answer = await call('/admin/me', body, 'PATCH');
    setBusy(false);
    if (answer.status === 200 || answer.body.code === 'UNAUTHENTICATED') await onDone();
    else setProblem(answer);
  }

  return (
    <AuthPage>
      <h1 className="text-title font-bold">{text.chooseTitle}</h1>
      <p>{text.chooseIntro}</p>
      <form method="post" onSubmit={submit} className="flex flex-col gap-4">
        <PasswordField {...eye} label={text.temporaryPassword} name="current" autoComplete="current-password" />
        <PasswordField
          {...eye}
          label={text.newPassword}
          hint={text.passwordHint}
          name="new"
          autoComplete="new-password"
        />
        {problem && (
          <Problem answer={problem} language={language} also={{ LOGIN_FAILED: words.accounts.wrongPassword }} />
        )}
        <Button type="submit" kind="main" busy={busy}>
          {text.savePassword}
        </Button>
      </form>
      <Button onClick={onSignOut}>{words.frame.signOut}</Button>
    </AuthPage>
  );
}
