'use client';

// The page of a link from an invitation or from "I forgot my password" (26.2.2, 26.2.7, 26.3.13).
import { messages } from '@rezervate/i18n';
import { Button, buttonClass, PasswordField } from '@rezervate/ui';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { type Answer, call } from './api.ts';
import { AuthPage } from './auth-page.tsx';
import { Problem } from './problem.tsx';

export function SetPassword() {
  const words = messages('en').staff;
  const [state, setState] = useState<'loading' | 'form' | 'saved' | 'dead'>('loading');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Answer | null>(null);
  // The secret of the link is after "#". Only the browser can read it.
  // A second link in the same tab changes only that part, so the page watches it.
  useEffect(() => {
    const read = () => {
      setProblem(null);
      setState(window.location.hash.length > 1 ? 'form' : 'dead');
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  // The rule of the password shows under its field. Other faults show above the button.
  const weak = problem?.body.code === 'PASSWORD_WEAK';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { elements } = event.currentTarget;
    const password = new FormData(event.currentTarget).get('password');
    setBusy(true);
    setProblem(null);
    const answer = await call('/admin/auth/password-reset/confirm', {
      token: window.location.hash.slice(1),
      new_password: password,
    });
    setBusy(false);
    if (answer.status === 200) setState('saved');
    else if (answer.body.code === 'LINK_INVALID') setState('dead');
    else {
      setProblem(answer);
      (elements.namedItem('password') as HTMLInputElement).select();
    }
  }

  return (
    <AuthPage>
      <h1 className="text-title font-bold">{words.setTitle}</h1>
      {state === 'form' && (
        <form method="post" onSubmit={submit} className="flex flex-col gap-4">
          <PasswordField
            label={words.newPassword}
            hint={words.passwordHint}
            error={weak ? words.passwordWeak : undefined}
            showText={words.show}
            hideText={words.hide}
            name="password"
            autoComplete="new-password"
            required
            maxLength={200}
          />
          {problem && !weak && <Problem answer={problem} />}
          <Button type="submit" kind="main" busy={busy}>
            {words.savePassword}
          </Button>
        </form>
      )}
      {state === 'saved' && <p role="status">{words.passwordSaved}</p>}
      {state === 'dead' && (
        <div role="status" className="flex flex-col gap-2">
          <p className="font-semibold">{words.linkDead}</p>
          <p>{words.linkDeadHelp}</p>
          <Link href="/admin/forgot-password" className={buttonClass('second')}>
            {words.newLink}
          </Link>
        </div>
      )}
      {(state === 'saved' || state === 'dead') && (
        <Link href="/admin/sign-in" className={buttonClass(state === 'saved' ? 'main' : 'second')}>
          {words.toSignIn}
        </Link>
      )}
    </AuthPage>
  );
}
