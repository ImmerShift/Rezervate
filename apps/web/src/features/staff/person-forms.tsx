'use client';

// Invite a person, and change 1 account (26.2, 26.5.3 to 26.5.5).
import { fill, type messages } from '@rezervate/i18n';
import { Button, Note, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import type { Person } from './people.tsx';
import { type Hotel, PersonFields, readPerson } from './person-fields.tsx';
import { PhotoPicker, photoSrc } from './photo.tsx';
import { Problem } from './problem.tsx';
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { missingHotel, values } = readPerson(form);
    setNoHotel(missingHotel);
    if (missingHotel) return;
    const email = String(form.get('email'));
    const answer = await invite.send('/admin/users', { ...values, email });
    if (!answer) return;
    await changed();
    sent(answer.body.email_sent ? fill(text.inviteSent, { email }) : text.inviteNotSent);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField label={words.staff.email} name="email" type="email" autoComplete="off" required maxLength={190} />
      <PersonFields words={words} hotels={hotels} />
      {noHotel && (
        <p role="alert" className="font-semibold text-error">
          {text.pickHotel}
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
  const path = `/admin/users/${person.id}`;

  /** Sends 1 change, reads the list again and says what happened. */
  async function apply(body: object, message: string, method: 'POST' | 'PATCH' = 'PATCH', to = path) {
    if (!(await change.send(to, body, method))) return;
    await changed();
    change.setDone(message);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { missingHotel, values } = readPerson(new FormData(event.currentTarget));
    setNoHotel(missingHotel);
    if (!missingHotel) await apply(values, text.saved);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="break-all text-muted">{person.email}</p>
      <PhotoPicker
        words={words}
        language={language}
        name={person.name}
        src={photoSrc(person.id, person.photo)}
        path={`${path}/photo`}
        changed={changed}
      />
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
            {person.invited && person.is_active && (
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
