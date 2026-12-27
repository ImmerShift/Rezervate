'use client';

// The own account (26.5.1, 26.5.2, 26.3.7).
import { needsSecondCode } from '@rezervate/domain';
import { messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, PasswordField, SelectField, TextField } from '@rezervate/ui';
import type { FormEvent } from 'react';
import { PhotoPicker, photoSrc } from './photo.tsx';
import { Problem } from './problem.tsx';
import { SignInDetails } from './sign-in-details.tsx';
import { useMe } from './staff-shell.tsx';
import { useSend } from './use-send.ts';

export function Account() {
  const { user, hotels, active_hotel_id, reload } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.accounts;
  const profile = useSend();
  const password = useSend();
  const code = useSend();
  const also = { LOGIN_FAILED: text.wrongPassword, VALIDATION_FAILED: text.checkValues };
  const values = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return new FormData(event.currentTarget);
  };

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    const form = values(event);
    const hotel = form.get('hotel');
    const saved = await profile.send(
      '/admin/me',
      {
        name: form.get('name'),
        title: form.get('title'),
        locale: form.get('locale'),
        ...(hotel ? { active_hotel_id: Number(hotel) } : {}),
      },
      'PATCH',
    );
    if (!saved) return;
    profile.setDone('saved');
    await reload();
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    const form = values(event);
    const target = event.currentTarget;
    const body = { current_password: form.get('current'), new_password: form.get('new') };
    if (!(await password.send('/admin/me', body, 'PATCH'))) return;
    target.reset();
    password.setDone('saved');
  }

  async function removeCode(event: FormEvent<HTMLFormElement>) {
    const form = values(event);
    const body = { current_password: form.get('current'), reset_second_factor: true };
    if (await code.send('/admin/me', body, 'PATCH')) window.location.assign('/admin/sign-in?next=%2Fadmin%2Faccount');
  }

  const current = (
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
  const hasCode = user.second_factor.length > 0;

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-title font-bold">{text.myAccount}</h1>
      <Card title={text.photo}>
        <PhotoPicker
          words={words}
          language={language}
          name={user.name}
          src={photoSrc(user.id, user.photo)}
          path="/admin/me/photo"
          changed={reload}
        />
      </Card>

      <Card title={text.profile}>
        <form onSubmit={saveProfile} className="flex flex-col gap-4">
          <TextField label={text.name} name="name" defaultValue={user.name} required minLength={2} maxLength={120} />
          <TextField
            label={text.jobTitle}
            hint={text.jobTitleHint}
            name="title"
            defaultValue={user.title ?? ''}
            maxLength={80}
          />
          <SelectField label={text.language} name="locale" defaultValue={language}>
            <option value="en">{text.languages.en}</option>
            <option value="id">{text.languages.id}</option>
          </SelectField>
          {hotels.length > 1 && (
            <SelectField label={text.activeHotel} name="hotel" defaultValue={active_hotel_id ?? undefined}>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name}
                </option>
              ))}
            </SelectField>
          )}
          {profile.problem && <Problem answer={profile.problem} language={language} also={also} />}
          <p role="status" className="font-semibold text-success empty:-mt-4">
            {profile.done && text.saved}
          </p>
          <Button type="submit" kind="main" busy={profile.busy}>
            {text.save}
          </Button>
        </form>
      </Card>

      <Card title={text.signInDetails}>
        <SignInDetails words={words} language={language} />
      </Card>

      <Card title={text.passwordTitle}>
        <form onSubmit={savePassword} className="flex flex-col gap-4">
          {/* A password manager needs the address to save the new password for the right account. */}
          <input type="email" autoComplete="username" value={user.email ?? user.phone ?? ''} readOnly hidden />
          {current}
          <PasswordField
            label={words.staff.newPassword}
            hint={words.staff.passwordHint}
            showText={words.staff.show}
            hideText={words.staff.hide}
            name="new"
            autoComplete="new-password"
            required
            maxLength={200}
          />
          {password.problem && <Problem answer={password.problem} language={language} also={also} />}
          <p role="status" className="font-semibold text-success empty:-mt-4">
            {password.done && text.passwordChanged}
          </p>
          <Button type="submit" busy={password.busy}>
            {text.changePassword}
          </Button>
        </form>
      </Card>

      {(hasCode || needsSecondCode(user.role)) && (
        <Card title={text.secondCode}>
          <form onSubmit={removeCode} className="flex flex-col gap-4">
            <p>{user.second_factor.includes('app') ? text.byApp : text.byEmail}</p>
            <p className="text-muted">{text.codeAgainHelp}</p>
            {current}
            {code.problem && <Problem answer={code.problem} language={language} also={also} />}
            <Button type="submit" busy={code.busy}>
              {text.codeAgain}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
