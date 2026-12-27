'use client';

// The fields that an invitation and a change of an account share (26.2.1, 26.1.4).
import { ROLES, type Role } from '@rezervate/domain';
import type { messages } from '@rezervate/i18n';
import { SelectField, TextField } from '@rezervate/ui';
import { useState } from 'react';

export interface Hotel {
  id: number;
  name: string;
}

interface Props {
  words: ReturnType<typeof messages>;
  hotels: Hotel[];
  name?: string;
  title?: string | null | undefined;
  role?: Role;
  /** Null means all hotels. */
  limit?: number[] | null;
  roleLocked?: boolean;
}

export function PersonFields({ words, hotels, name, title, role = 'reservations', limit = null, roleLocked }: Props) {
  const text = words.accounts;
  const [picked, setPicked] = useState<Role>(role);
  const [all, setAll] = useState(limit === null);
  const box = 'flex min-h-11 items-center gap-3';

  return (
    <>
      <TextField label={text.name} name="name" defaultValue={name} required minLength={2} maxLength={120} />
      <TextField
        label={text.jobTitle}
        hint={text.jobTitleHint}
        name="title"
        defaultValue={title ?? ''}
        maxLength={80}
      />
      <SelectField
        label={text.role}
        name="role"
        value={picked}
        onChange={(event) => setPicked(event.target.value as Role)}
        hint={text.roleHelp[picked]}
        disabled={roleLocked}
      >
        {ROLES.map((value) => (
          <option key={value} value={value}>
            {words.roles[value]}
          </option>
        ))}
      </SelectField>
      {/* With 1 hotel there is nothing to select. */}
      {/* An owner sees all hotels. */}
      {hotels.length > 1 && picked !== 'owner' && (
        <fieldset className="flex flex-col">
          <input type="hidden" name="has_hotels" value="1" />
          <legend className="text-small font-semibold">{text.hotels}</legend>
          <label className={box}>
            <input type="checkbox" name="all_hotels" checked={all} onChange={(event) => setAll(event.target.checked)} />
            {text.allHotels}
          </label>
          {!all &&
            hotels.map((hotel) => (
              <label key={hotel.id} className={`${box} pl-6`}>
                <input type="checkbox" name="hotel" value={hotel.id} defaultChecked={limit?.includes(hotel.id)} />
                {hotel.name}
              </label>
            ))}
        </fieldset>
      )}
    </>
  );
}

/** The values of the fields. `missingHotel` is true when a limit names no hotel. */
export function readPerson(form: FormData) {
  const shown = form.has('has_hotels');
  const role = form.get('role');
  const ids = form.get('all_hotels') ? [] : form.getAll('hotel').map(Number);
  return {
    missingHotel: shown && !form.get('all_hotels') && ids.length === 0,
    values: {
      name: form.get('name'),
      title: form.get('title'),
      ...(role ? { role } : {}),
      ...(shown ? { hotel_ids: ids } : {}),
    },
  };
}
