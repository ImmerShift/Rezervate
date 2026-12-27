'use client';

// Sign in with email and password (26.3.1), then the second code for the roles that need it.
import { messages } from '@rezervate/i18n';
import { Button, PasswordField, TextField } from '@rezervate/ui';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { type Answer, call, type Method, safeNext } from './api.ts';
import { AuthPage } from './auth-page.tsx';
import { Problem } from './problem.tsx';
import { SecondCode } from './second-code.tsx';

export function SignIn({ next }: { next?: string | undefined }) {
  // Staff screens open in English until the person selects a language.
  const words = messages('en').staff;
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Answer | null>(null);
  /** Set after a right password when a second code is missing. */
  const [second, setSecond] = useState<{
    methods: Method[];
    start: Method | null;
    failed: Answer | null;
    canEmail: boolean;
  } | null>(null);
  // Before the page is ready, a press would send the password in a way that this page does not control.
  useEffect(() => setReady(true), []);
  const enter = () => window.location.assign(safeNext(next));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { elements } = event.currentTarget;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setProblem(null);
    const answer = await call('/admin/auth/login', { login: form.get('login'), password: form.get('password') });
    if (answer.status === 200 && answer.body.next === 'done') {
      enter();
      return;
    }
    if (answer.status === 200) {
      const methods = answer.body.methods ?? [];
      const canEmail = answer.body.has_email !== false;
      // With the app, the person only types. With email only, send the code now.
      const start = methods[0] ?? null;
      if (start === 'email') {
        const sent = await call('/admin/auth/second-factor', { method: 'email' });
        setSecond(
          sent.status === 200
            ? { methods, start, failed: null, canEmail }
            : { methods, start: null, failed: sent, canEmail },
        );
      } else setSecond({ methods, start, failed: null, canEmail });
      setBusy(false);
    } else {
      setBusy(false);
      setProblem(answer);
      // The keyboard goes back to the field that a person most often corrects.
      (elements.namedItem('password') as HTMLInputElement).select();
    }
  }

  return (
    <AuthPage>
      {second ? (
        <SecondCode
          {...second}
          onDone={enter}
          onBack={(answer) => {
            setProblem(answer);
            setSecond(null);
          }}
        />
      ) : (
        <>
          <h1 className="text-title font-bold">{words.signInTitle}</h1>
          <form method="post" onSubmit={submit} className="flex flex-col gap-4">
            <TextField label={words.emailOrPhone} name="login" autoComplete="username" autoCapitalize="none" required />
            <PasswordField
              label={words.password}
              showText={words.show}
              hideText={words.hide}
              name="password"
              autoComplete="current-password"
              required
              maxLength={200}
            />
            {problem && <Problem answer={problem} />}
            <Button type="submit" kind="main" busy={busy} busyText={words.signingIn} disabled={!ready}>
              {words.signIn}
            </Button>
          </form>
          <Link href="/admin/forgot-password" className="min-h-11 content-center text-center font-semibold text-link">
            {words.forgot}
          </Link>
        </>
      )}
    </AuthPage>
  );
}
