'use client';

// Choose or remove the picture of a person. The browser makes it small before it goes to the server.
import type { messages } from '@rezervate/i18n';
import { Avatar, Button, buttonClass, Icon } from '@rezervate/ui';
import { type ChangeEvent, useState } from 'react';
import { Problem } from './problem.tsx';
import { useSend } from './use-send.ts';

export const photoSrc = (id: number, version: number | null) =>
  version === null ? null : `/api/admin/users/${id}/photo?v=${version}`;

/** The middle of the picture as a square JPEG of 256 pixels, as base64 text. */
async function smallJpeg(file: File) {
  const picture = await createImageBitmap(file);
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const draw = canvas.getContext('2d') as CanvasRenderingContext2D;
  // A JPEG has no see-through parts, so they become white and not black.
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, 256, 256);
  draw.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1] as string;
}

interface Props {
  words: ReturnType<typeof messages>;
  language: 'en' | 'id';
  name: string;
  src: string | null;
  /** The address for the own picture or for the picture of 1 person. */
  path: string;
  changed: () => Promise<void>;
}

export function PhotoPicker({ words, language, name, src, path, changed }: Props) {
  const text = words.accounts;
  const photo = useSend();
  const [unreadable, setUnreadable] = useState(false);

  async function apply(method: 'PUT' | 'DELETE', body: object, message: string) {
    if (!(await photo.send(path, body, method))) return;
    await changed();
    photo.setDone(message);
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUnreadable(false);
    const image = await smallJpeg(file).catch(() => null);
    // The same file must work a second time.
    input.value = '';
    if (!image) return setUnreadable(true);
    await apply('PUT', { image }, text.photoSaved);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={name} src={src} size="large" />
        <div className="flex flex-wrap gap-2">
          {/* The label looks like a button. The file field inside it keeps the keyboard. */}
          <label className={`${buttonClass('second')} cursor-pointer focus-within:outline-2 focus-within:outline-link`}>
            <input type="file" accept="image/*" className="sr-only" onChange={choose} disabled={photo.busy} />
            {photo.busy && <Icon name="busy" className="size-4.5 animate-spin" />}
            {text.choosePhoto}
          </label>
          {src && (
            <Button busy={photo.busy} onClick={() => apply('DELETE', {}, text.photoRemoved)}>
              {text.removePhoto}
            </Button>
          )}
        </div>
      </div>
      <p className="text-small text-muted">{text.photoHelp}</p>
      {unreadable && (
        <p role="alert" className="font-semibold text-error">
          {text.photoUnreadable}
        </p>
      )}
      {photo.problem && <Problem answer={photo.problem} language={language} />}
      <p role="status" className="font-semibold text-success empty:-mt-2">
        {photo.done}
      </p>
    </div>
  );
}
