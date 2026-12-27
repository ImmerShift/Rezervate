'use client';

// The email address and the phone number of the own account. A person signs in with either one.
import { fill, type messages } from '@rezervate/i18n';
import { Button, PasswordField, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useSend } from './use-send.ts';

export function SignInDetails({ words, language }: { words: ReturnType<typeof messages>; language: 'en' | 'id' }) {
  const text = words.accounts;
  const { user, reload } = useMe();
  const phone = useSend();
  const email = useSend();
  /** The address that waits for its code. */
  const [waiting, setWaiting] = useState('');
  const also = { LOGIN_FAILED: text.wrongPassword, VALIDATION_FAILED: text.checkValues, EMAIL_IN_USE: text.emailInUse };
  const password = (
    <PasswordField
      label={text.currentPassword}
      showText={words.staff.show}
      hideText={words.staff.hide}
      name="current"
      autoComplete="current-password"
      required
      maxLength={200}
    />
  );
  const values = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return { form: new FormData(event.currentTarget), target: event.currentTarget };
  };

  async function savePhone(event: FormEvent<HTMLFormElement>) {
    const { form, target } = values(event);
    const body = { phone: form.get('phone'), current_password: form.get('current') };
    if (!(await phone.send('/admin/me', body, 'PATCH'))) return;
    target.reset();
    await reload();
    phone.setDone('saved');
  }

  async function askCode(event: FormEvent<HTMLFormElement>) {
    const { form } = values(event);
    const address = String(form.get('email'));
    if (await email.send('/admin/me/email', { email: address, current_password: form.get('current') })) {
      setWaiting(address);
    }
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    const { form } = values(event);
    if (!(await email.send('/admin/me/email/confirm', { email: waiting, code: form.get('code') }))) return;
    setWaiting('');
    await reload();
    email.setDone('saved');
  }

  return (
    <div className="flex flex-col gap-4">
      <p>{text.signInHelp}</p>
      <form onSubmit={savePhone} className="flex flex-col gap-3">
        <TextField
          key={user.phone}
          label={text.phone}
          hint={text.phoneHint}
          name="phone"
          type="tel"
          autoComplete="tel"
          defaultValue={user.phone ?? ''}
          maxLength={30}
        />
        {password}
        {phone.problem && <Problem answer={phone.problem} language={language} also={also} />}
        <p role="status" className="font-semibold text-success empty:-mt-3">
          {phone.done && text.phoneSaved}
        </p>
        <Button type="submit" busy={phone.busy}>
          {text.savePhone}
        </Button>
      </form>
      <div className="flex flex-col gap-3 border-t border-outline pt-4">
        {user.email && (
          <p className="break-all">
            {words.staff.email}: <strong>{user.email}</strong>
          </p>
        )}
        {waiting ? (
          <form onSubmit={confirm} className="flex flex-col gap-3">
            <p className="break-all">{fill(text.codeSentTo, { email: waiting })}</p>
            <TextField
              label={words.staff.code}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
            />
            {email.problem && <Problem answer={email.problem} language={language} also={also} />}
            <Button type="submit" busy={email.busy}>
              {text.confirmEmail}
            </Button>
            <Button
              onClick={() => {
                email.setDone('');
                setWaiting('');
              }}
            >
              {text.otherAddress}
            </Button>
          </form>
        ) : (
          <form onSubmit={askCode} className="flex flex-col gap-3">
            <TextField label={text.newEmail} name="email" type="email" autoComplete="email" required maxLength={190} />
            {password}
            {email.problem && <Problem answer={email.problem} language={language} also={also} />}
            <p role="status" className="font-semibold text-success empty:-mt-3">
              {email.done && text.emailSaved}
            </p>
            <Button type="submit" busy={email.busy}>
              {text.sendCodeTo}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
