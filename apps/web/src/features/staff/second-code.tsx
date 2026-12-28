'use client';

// The second step of sign in (26.3.3, 26.3.7): enter a code, or set up a way to get codes.
import { messages } from '@rezervate/i18n';
import { Button, buttonClass, Note, QrCode, TextField } from '@rezervate/ui';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { type Answer, call, type Method } from './api.ts';
import { Problem } from './problem.tsx';

interface Props {
  /** The ways that are turned on. Empty means that the person must set one up. */
  methods: Method[];
  /** The way that already got a code request, or null when the person must select. */
  start: Method | null;
  /** False for a person with a phone number only. */
  canEmail: boolean;
  /** Why the first email code did not go out. */
  failed: Answer | null;
  onDone: () => void;
  /** The 15 minutes for this step ended, or the person goes back. */
  onBack: (answer: Answer | null) => void;
}

export function SecondCode({ methods, start, failed, canEmail, onDone, onBack }: Props) {
  const all = messages('en');
  const words = all.staff;
  const setUp = methods.length === 0;
  const [method, setMethod] = useState<Method | null>(start);
  const [app, setApp] = useState<{ key: string; link: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [codeError, setCodeError] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(failed);
  // The server sends at most 1 code in 60 seconds (26.3.9), so the button rests that long.
  const [sent, setSent] = useState(start === 'email' ? 1 : 0);
  const [resting, setResting] = useState(false);
  useEffect(() => {
    if (!sent) return;
    setResting(true);
    const timer = setTimeout(() => setResting(false), 60_000);
    return () => clearTimeout(timer);
  }, [sent]);
  const title = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLDivElement>(null);

  // The code field gets the keyboard as soon as it shows. Without a field, the title gets it.
  const showField = method === 'email' || (method === 'app' && (!setUp || app));
  useEffect(() => {
    if (showField) field.current?.querySelector('input')?.focus();
    else title.current?.focus();
  }, [showField]);

  async function send(path: string, body: object, then: (answer: Answer) => void) {
    setBusy(true);
    setProblem(null);
    setCodeError(undefined);
    const answer = await call(path, body);
    setBusy(false);
    if (answer.status === 200) then(answer);
    else if (answer.body.code === 'UNAUTHENTICATED') onBack(answer);
    else {
      setProblem(answer);
      field.current?.querySelector('input')?.select();
    }
  }

  const chooseEmail = () =>
    send('/admin/auth/second-factor', { method: 'email' }, () => {
      setMethod('email');
      setSent((count) => count + 1);
    });
  const chooseApp = () => {
    // Reuse the key already shown so switching away and back does not break what the person started adding.
    if (!setUp || app) {
      setProblem(null);
      setCodeError(undefined);
      setMethod('app');
      return;
    }
    send('/admin/auth/second-factor/setup', {}, ({ body }) => {
      setApp({ key: body.secret as string, link: body.otpauth_url as string });
      setCopied(false);
      setMethod('app');
    });
  };

  async function startAgain() {
    setBusy(true);
    // Clear the step-one cookie so the next person at a shared computer cannot finish setup.
    await call('/admin/auth/logout', {});
    onBack(null);
  }

  function copyKey() {
    if (!app) return;
    navigator.clipboard
      ?.writeText(app.key)
      .then(() => setCopied(true))
      .catch(() => {});
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Some apps copy a code with a space or dash in the middle.
    const code = String(new FormData(event.currentTarget).get('code')).replace(/[\s-]/g, '');
    if (!/^\d{6}$/.test(code)) {
      setCodeError(words.codeInvalid);
      field.current?.querySelector('input')?.select();
      return;
    }
    if (setUp && method === 'app') send('/admin/auth/second-factor/enable', { code }, onDone);
    else send('/admin/auth/second-factor', { method, code }, onDone);
  }

  const offerEmail = canEmail && (setUp || methods.includes('email'));
  const offerApp = setUp || methods.includes('app');
  const groups = app?.key.match(/.{4}/g) ?? [];

  return (
    <>
      <h1 ref={title} tabIndex={-1} className="text-title font-bold">
        {setUp ? words.setupTitle : words.codeTitle}
      </h1>
      {setUp && !method && <p>{words.setupIntro}</p>}
      {method === 'email' && <Note>{words.emailSent}</Note>}
      {setUp && method === 'email' && <Note>{words.emailRisk}</Note>}
      {method === 'app' && !setUp && <p>{words.appHint}</p>}
      {method === 'app' && app && (
        <div className="flex flex-col gap-3">
          <p>{words.keyIntro}</p>
          <div className="flex justify-center">
            <QrCode value={app.link} label={words.qrLabel} />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-small font-semibold">{words.key}</p>
              <button
                type="button"
                onClick={copyKey}
                className="min-h-11 rounded-md px-3 text-small font-semibold text-link hover:bg-info-soft"
              >
                {copied ? all.accounts.copied : all.accounts.copy}
              </button>
            </div>
            {/* 2 balanced rows of 4 groups so the key is easy to read and never wraps an orphan group. */}
            <code className="rounded-md bg-info-soft p-3 text-center font-mono text-body font-semibold whitespace-pre select-all">
              {`${groups.slice(0, 4).join(' ')}\n${groups.slice(4).join(' ')}`}
            </code>
          </div>
          {/* A phone opens the code app from this link. Most computers have no app for it. */}
          <a href={app.link} className={`${buttonClass('second')} pointer-fine:hidden`}>
            {words.openApp}
          </a>
        </div>
      )}
      {showField && (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <div ref={field}>
            <TextField
              label={words.code}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={11}
              error={codeError}
              onChange={() => codeError && setCodeError(undefined)}
              required
            />
          </div>
          {problem && <Problem answer={problem} />}
          <Button type="submit" kind="main" busy={busy}>
            {setUp && method === 'app' ? words.turnOn : words.confirm}
          </Button>
        </form>
      )}
      {!showField && problem && <Problem answer={problem} />}
      <div className="flex flex-col gap-2">
        {offerApp && method !== 'app' && (
          <Button kind={setUp && !method ? 'main' : 'second'} onClick={chooseApp} disabled={busy}>
            {setUp ? words.setupApp : words.useApp}
          </Button>
        )}
        {offerEmail && (
          <Button onClick={chooseEmail} disabled={busy || (method === 'email' && resting)}>
            {method === 'email' ? words.sendAgain : setUp ? words.setupEmail : words.sendCode}
          </Button>
        )}
        <Button onClick={startAgain} disabled={busy}>
          {words.startAgain}
        </Button>
      </div>
    </>
  );
}
