'use client';

import { fill, formatRupiah, type Language, messages } from '@rezervate/i18n';
import { Button, buttonClass, Card, GuestFrame, isHexColor, SelectField, StatusLabel, TextField } from '@rezervate/ui';
import { useState } from 'react';
import { HOTEL, ROOM_TYPES, SAMPLE_COLORS } from './sample.ts';

export function GuestPreview({ language, startColor }: { language: Language; startColor?: string | undefined }) {
  const all = messages(language);
  const words = all.review;
  const [color, setColor] = useState(isHexColor(startColor) ? startColor.toLowerCase() : '#2a5adb');

  return (
    <div lang={language}>
      <GuestFrame
        look={{ color }}
        hotelName={HOTEL.name}
        hotelPlace={HOTEL.place}
        skipToContent={all.frame.skipToContent}
        headerAction={
          <a href="#manage" className={`${buttonClass('second')} shrink-0 whitespace-nowrap`}>
            {all.guest.manageBooking}
          </a>
        }
        footer={
          <>
            <span>
              {HOTEL.name}, {HOTEL.place}
            </span>
            <a href="#privacy" className="inline-flex min-h-11 items-center underline">
              {all.guest.privacy}
            </a>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <h1 className="text-title font-bold">{words.headingPlace}</h1>
          <Card>
            <form
              className="grid grid-cols-2 items-end gap-3 md:grid-cols-4"
              onSubmit={(event) => event.preventDefault()}
            >
              <TextField label={words.checkIn} type="date" defaultValue="2027-03-12" />
              <TextField label={words.checkOut} type="date" defaultValue="2027-03-15" />
              <SelectField label={words.guests}>
                <option>{words.twoAdults}</option>
              </SelectField>
              <Button kind="main" type="submit">
                {words.search}
              </Button>
            </form>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            {ROOM_TYPES.map((room) => (
              <Card
                key={room.name}
                title={room.name}
                action={<StatusLabel tone="good">{fill(words.available, { count: room.available })}</StatusLabel>}
              >
                <p className="font-semibold tabular-nums">{fill(words.from, { price: formatRupiah(room.price) })}</p>
                <Button kind="main">{words.view}</Button>
              </Card>
            ))}
          </div>
          <a href="#rules" className="inline-flex min-h-11 items-center self-start font-semibold text-link underline">
            {words.moreInfo}
          </a>

          <Card title={words.hotelColor}>
            <p className="text-small text-muted">{words.hotelColorHint}</p>
            <div className="flex flex-wrap items-center gap-2">
              {SAMPLE_COLORS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  aria-label={sample}
                  aria-pressed={sample === color}
                  onClick={() => setColor(sample)}
                  style={{ backgroundColor: sample }}
                  className={`size-11 rounded-md border ${sample === color ? 'border-ink outline-2 outline-offset-2 outline-ink' : 'border-outline'}`}
                />
              ))}
              <label className="inline-flex min-h-11 items-center gap-2 text-body">
                {words.pickColor}
                <input
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  className="size-11"
                />
              </label>
            </div>
          </Card>
        </div>
      </GuestFrame>
    </div>
  );
}
