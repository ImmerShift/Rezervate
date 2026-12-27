'use client';

// Invite a person, and change 1 account (26.2, 26.5.3 to 26.5.5).
import { fill, type messages } from '@rezervate/i18n';
import { Button, Note, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import type { Person } from './people.tsx';
import { type Hotel, PersonFields, readPerson } from './person-fields.tsx';
import { PhotoPicker, photoSrc } from './photo.tsx';
import { Problem } from './problem.tsx';
import { TemporaryPassword } from './temporary-password.tsx';
import { useSend } from './use-send.ts';

interface Shared {
  words: ReturnType<typeof messages>;
  language: 'en' | 'id';
  hotels: Hotel[];
  /** Reads the list again. */
  changed: () => Promise<void>;
}

const faults = ({ accounts }: ReturnType<typeof messages>) => ({
  EMAIL_IN_USE: accounts.emailInUse,
  LAST_OWNER: accounts.lastOwner,
  VALIDATION_FAILED: accounts.checkValues,
});

export function InviteForm({ words, language, hotels, changed, sent }: Shared & { sent: (text: string) => void }) {
  const text = words.accounts;
  const invite = useSend();
  const [noHotel, setNoHotel] = useState(false);
  const [noName, setNoName] = useState(false);
  /** Set for a person with no email, who gets no invitation link. */
  const [first, setFirst] = useState<{ name: string; password: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { missingHotel, values } = readPerson(form);
    const email = String(form.get('email')).trim();
    const phone = String(form.get('phone')).trim();
    setNoHotel(missingHotel);
    setNoName(!email && !phone);
    if (missingHotel || (!email && !phone)) return;
    const body = { ...values, ...(email ? { email } : {}), ...(phone ? { phone } : {}) };
    const answer = await invite.send('/admin/users', body);
    if (!answer) return;
    await changed();
    const password = answer.body.temporary_password;
    if (password) setFirst({ name: String(values.name), password });
    else sent(answer.body.email_sent ? fill(text.inviteSent, { email }) : text.inviteNotSent);
  }

  if (first) {
    return (
      <div className="flex flex-col gap-4">
        <TemporaryPassword words={words} {...first} />
        <Button kind="main" onClick={() => sent('')}>
          {text.done}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-muted">{text.oneOfTwo}</p>
      <TextField label={words.staff.email} name="email" type="email" autoComplete="off" maxLength={190} />
      <TextField label={text.phone} hint={text.phoneHint} name="phone" type="tel" autoComplete="off" maxLength={30} />
      <PersonFields words={words} hotels={hotels} />
      {noHotel && (
        <p role="alert" className="font-semibold text-error">
          {text.pickHotel}
        </p>
      )}
      {noName && (
        <p role="alert" className="font-semibold text-error">
          {text.oneOfTwo}
        </p>
      )}
      {invite.problem && <Problem answer={invite.problem} language={language} also={faults(words)} />}
      <Button type="submit" kind="main" busy={invite.busy}>
        {text.sendInvite}
      </Button>
    </form>
  );
}

export function PersonForm({ words, language, hotels, changed, person, onlyOwner, manages }: Shared & PersonProps) {
  const text = words.accounts;
  const change = useSend();
  const [noHotel, setNoHotel] = useState(false);
  const [password, setPassword] = useState('');
  const path = `/admin/users/${person.id}`;

  async function makePassword() {
    const answer = await change.send(`${path}/temporary-password`, {});
    if (!answer) return;
    setPassword(answer.body.temporary_password as string);
    await changed();
  }

  /** Sends 1 change, reads the list again and says what happened. */
  async function apply(body: object, message: string, method: 'POST' | 'PATCH' = 'PATCH', to = path) {
    if (!(await change.send(to, body, method))) return;
    await changed();
    change.setDone(message);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { missingHotel, values } = readPerson(form);
    setNoHotel(missingHotel);
    if (!missingHotel) await apply({ ...values, phone: form.get('phone') }, text.saved);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="break-all text-muted">{person.email ?? person.phone}</p>
      <PhotoPicker
        words={words}
        language={language}
        name={person.name}
        src={photoSrc(person.id, person.photo)}
        path={`${path}/photo`}
        changed={changed}
      />
      {password && <TemporaryPassword words={words} name={person.name} password={password} />}
      {person.can_set_temporary && (
        <Button disabled={change.busy} onClick={makePassword}>
          {text.setTemporary}
        </Button>
      )}
      {!manages && change.problem && <Problem answer={change.problem} language={language} also={faults(words)} />}
      {manages && (
        <>
          {onlyOwner ? <Note>{text.lastOwner}</Note> : <Note>{text.sessionNote}</Note>}
          <form onSubmit={submit} className="flex flex-col gap-4">
            <PersonFields
              words={words}
              hotels={hotels}
              name={person.name}
              title={person.title}
              role={person.role}
              limit={person.hotel_ids}
              roleLocked={onlyOwner}
            />
            <TextField
              label={text.phone}
              hint={text.phoneHint}
              name="phone"
              type="tel"
              autoComplete="off"
              defaultValue={person.phone ?? ''}
              maxLength={30}
            />
            {noHotel && (
              <p role="alert" className="font-semibold text-error">
                {text.pickHotel}
              </p>
            )}
            <Button type="submit" kind="main" busy={change.busy}>
              {text.save}
            </Button>
          </form>
          {change.problem && <Problem answer={change.problem} language={language} also={faults(words)} />}
          <p role="status" className="font-semibold text-success empty:-mt-4">
            {change.done}
          </p>
          <div className="flex flex-col gap-2 border-t border-outline pt-4">
            {person.invited && person.is_active && person.email && (
              <Button disabled={change.busy} onClick={() => apply({}, text.sentAgain, 'POST', `${path}/invite`)}>
                {text.sendAgain}
              </Button>
            )}
            {person.second_factor_on && (
              <Button disabled={change.busy} onClick={() => apply({ reset_second_factor: true }, text.codeRemoved)}>
                {text.removeCode}
              </Button>
            )}
            {!onlyOwner && (
              <Button
                kind={person.is_active ? 'danger' : 'second'}
                disabled={change.busy}
                onClick={() => apply({ is_active: !person.is_active }, text.saved)}
              >
                {person.is_active ? text.switchOff : text.switchOn}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

interface PersonProps {
  person: Person;
  /** False for a manager, who only helps with the photo. */
  manages: boolean;
  /** The only owner who can sign in. The role and the switch stay (26.5.4). */
  onlyOwner: boolean;
}
