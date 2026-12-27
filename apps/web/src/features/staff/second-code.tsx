'use client';

// The second step of sign in (26.3.3, 26.3.7): enter a code, or set up a way to get codes.
import { messages } from '@rezervate/i18n';
import { Button, buttonClass, Note, TextField } from '@rezervate/ui';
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
  const words = messages('en').staff;
  const setUp = methods.length === 0;
  const [method, setMethod] = useState<Method | null>(start);
  const [app, setApp] = useState<{ key: string; link: string } | null>(null);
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
    if (!setUp) {
      setProblem(null);
      setMethod('app');
      return;
    }
    send('/admin/auth/second-factor/setup', {}, ({ body }) => {
      setApp({ key: body.secret as string, link: body.otpauth_url as string });
      setMethod('app');
    });
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Some apps copy a code with a space in the middle.
    const code = String(new FormData(event.currentTarget).get('code')).replace(/\s/g, '');
    if (setUp && method === 'app') send('/admin/auth/second-factor/enable', { code }, onDone);
    else send('/admin/auth/second-factor', { method, code }, onDone);
  }

  const offerEmail = canEmail && (setUp || methods.includes('email'));
  const offerApp = setUp || methods.includes('app');

  return (
    <>
      <h1 ref={title} tabIndex={-1} className="text-title font-bold">
        {setUp ? words.setupTitle : words.codeTitle}
      </h1>
      {setUp && !method && <p>{words.setupIntro}</p>}
      {method === 'email' && <Note>{words.emailSent}</Note>}
      {method === 'app' && !setUp && <p>{words.appHint}</p>}
      {method === 'app' && app && (
        <div className="flex flex-col gap-2">
          <p>{words.keyIntro}</p>
          <p className="text-small font-semibold">{words.key}</p>
          {/* In groups of 4, so a person can type it without losing the place. */}
          <code className="rounded-md bg-info-soft p-3 text-large break-words select-all">
            {app.key.match(/.{4}/g)?.join(' ')}
          </code>
          {/* A phone opens the code app from this link. Most computers have no app for it. */}
          <a href={app.link} className={`${buttonClass('second')} pointer-fine:hidden`}>
            {words.openApp}
          </a>
        </div>
      )}
      {showField && (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div ref={field}>
            <TextField
              label={words.code}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\s*(\d\s*){6}"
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
          <Button onClick={chooseApp} disabled={busy}>
            {setUp ? words.setupApp : words.useApp}
          </Button>
        )}
        {offerEmail && (
          <Button onClick={chooseEmail} disabled={busy || (method === 'email' && resting)}>
            {method === 'email' ? words.sendAgain : setUp ? words.setupEmail : words.sendCode}
          </Button>
        )}
        <Button onClick={() => onBack(null)}>{words.startAgain}</Button>
      </div>
    </>
  );
}
