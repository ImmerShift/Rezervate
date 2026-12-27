'use client';

// Ask for a link to set a new password (26.3.10, 26.3.13).
import { messages } from '@rezervate/i18n';
import { Button, buttonClass, TextField } from '@rezervate/ui';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { type Answer, call } from './api.ts';
import { AuthPage } from './auth-page.tsx';
import { Problem } from './problem.tsx';

export function ForgotPassword() {
  const words = messages('en').staff;
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<Answer | null>(null);
  useEffect(() => setReady(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setProblem(null);
    const answer = await call('/admin/auth/password-reset/request', { email: form.get('email') });
    setBusy(false);
    if (answer.status === 200) setSent(true);
    else setProblem(answer);
  }

  return (
    <AuthPage>
      <h1 className="text-title font-bold">{words.forgotTitle}</h1>
      {sent ? (
        <p role="status">{words.linkSent}</p>
      ) : (
        <form method="post" onSubmit={submit} className="flex flex-col gap-4">
          <p>{words.forgotIntro}</p>
          <p className="text-muted">{words.noEmailHelp}</p>
          <TextField
            label={words.email}
            name="email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            required
          />
          {problem && <Problem answer={problem} />}
          <Button type="submit" kind="main" busy={busy} disabled={!ready}>
            {words.sendLink}
          </Button>
        </form>
      )}
      <Link href="/admin/sign-in" className={buttonClass('second')}>
        {words.startAgain}
      </Link>
    </AuthPage>
  );
}
