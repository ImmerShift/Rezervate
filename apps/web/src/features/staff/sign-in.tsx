'use client';

// Sign in with email and password (26.3.1).
import { fill, messages } from '@rezervate/i18n';
import { Button, Card, Note, PasswordField, TextField } from '@rezervate/ui';
import { type FormEvent, useEffect, useState } from 'react';
import { type Answer, call, safeNext } from './api.ts';

export function SignIn({ next }: { next?: string | undefined }) {
  // Staff screens open in English until the person selects a language.
  const words = messages('en').staff;
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Answer | null>(null);
  const [needsCode, setNeedsCode] = useState(false);
  // Before the page is ready, a press would send the password in a way that this page does not control.
  useEffect(() => setReady(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { elements } = event.currentTarget;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setProblem(null);
    const answer = await call('/admin/auth/login', { email: form.get('email'), password: form.get('password') });
    if (answer.status === 200 && answer.body.next === 'done') {
      window.location.assign(safeNext(next));
      return;
    }
    setBusy(false);
    if (answer.status === 200) setNeedsCode(true);
    else {
      setProblem(answer);
      // The keyboard goes back to the field that a person most often corrects.
      (elements.namedItem('password') as HTMLInputElement).select();
    }
  }

  const message = (answer: Answer) => {
    if (answer.status === 0) return words.offline;
    if (answer.body.code === 'LOGIN_FAILED' || answer.body.code === 'VALIDATION_FAILED') return words.loginFailed;
    if (answer.body.code === 'TOO_MANY_ATTEMPTS') return words.tooMany;
    if (answer.body.code === 'NOT_FOUND') return words.noHotel;
    return words.fault;
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-navy p-4">
      {/* The approved logo file is for a dark background. */}
      {/* biome-ignore lint/performance/noImgElement: a small SVG needs no resize. */}
      <img src="/brand/rezervate-horizontal.svg" alt="Rezervate" width={182} height={28} />
      <div className="w-full max-w-sm">
        <Card>
          <h1 className="text-title font-bold">{words.signInTitle}</h1>
          {needsCode ? (
            <Note>{words.codeNotReady}</Note>
          ) : (
            <form method="post" onSubmit={submit} className="flex flex-col gap-4">
              <TextField
                label={words.email}
                name="email"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                required
              />
              <PasswordField
                label={words.password}
                showText={words.show}
                hideText={words.hide}
                name="password"
                autoComplete="current-password"
                required
                maxLength={200}
              />
              {problem && (
                <div role="alert" className="rounded-md bg-error-soft p-3 text-error">
                  <p className="font-semibold">{message(problem)}</p>
                  {problem.body.request_id && (
                    <p className="break-all text-small">
                      {fill(words.faultNumber, { number: problem.body.request_id })}
                    </p>
                  )}
                </div>
              )}
              <Button type="submit" kind="main" busy={busy} busyText={words.signingIn} disabled={!ready}>
                {words.signIn}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </main>
  );
}
