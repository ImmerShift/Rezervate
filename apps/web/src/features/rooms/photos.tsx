'use client';

// The photos of 1 room type or room (6.3). The first photo is the cover.
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Dialog, Failed, Loading, Note, StatusLabel, TextField } from '@rezervate/ui';
import { type FormEvent, useState } from 'react';
import { call } from '../staff/api.ts';
import { Problem } from '../staff/problem.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { useSend } from '../staff/use-send.ts';

const MOST_BYTES = 10 * 1024 * 1024;

interface Photo {
  id: number;
  url_400: string;
  alt_text: string;
  is_cover: boolean;
}

export function Photos({ query, mayChange }: { query: string; mayChange: boolean }) {
  const { user, active_hotel_id, reload } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.rooms.photos;
  const { data, failed, load } = useLoad<{ items: Photo[] }>(`/admin/photos?${query}`, active_hotel_id);
  const change = useSend();
  const [files, setFiles] = useState<File[]>([]);
  const [report, setReport] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }

  async function update(id: number, body: object, method: 'PATCH' | 'DELETE' = 'PATCH') {
    setRemoving(null);
    if (await change.send(`/admin/photos/${id}`, body, method)) await load();
  }

  const reasonOf = (code: string) => text.reasons[code as keyof typeof text.reasons] ?? text.reasons.other;

  // 1 request for each file, so a file that fails leaves the others in place (6.3.7).
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const descriptions = new FormData(event.currentTarget).getAll('alt_text').map(String);
    setBusy(true);
    setReport([]);
    const faults: string[] = [];
    const left: File[] = [];
    for (const [index, file] of files.entries()) {
      let code = file.size > MOST_BYTES ? 'FILE_TOO_LARGE' : '';
      if (!code) {
        const form = new FormData();
        const [owner = '', id = ''] = query.split('=');
        form.set(owner, id);
        form.set('alt_text', descriptions[index] ?? '');
        form.set('file', file);
        const answer = await call('/admin/photos', form);
        if (answer.status === 401) {
          setBusy(false);
          await reload();
          return;
        }
        if (answer.status !== 201) code = answer.body.code ?? 'other';
      }
      if (code) {
        faults.push(fill(text.failed, { file: file.name, reason: reasonOf(code) }));
        left.push(file);
      }
    }
    const added = files.length - left.length;
    setReport(added ? [fill(text.uploaded, { count: added }), ...faults] : faults);
    // The files that failed stay, so a person can correct a description and try again.
    setFiles(left);
    setBusy(false);
    await load();
  }

  const last = data.items.length - 1;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {data.items.length === 0 && <Note>{text.none}</Note>}
      <ul className="flex flex-col gap-4">
        {data.items.map((photo, index) => (
          <li key={photo.id} className="flex flex-col gap-2 border-b border-outline pb-4">
            {/* biome-ignore lint/performance/noImgElement: the photo needs the staff cookie, which next/image does not send. */}
            <img
              src={photo.url_400}
              alt={photo.alt_text}
              width={400}
              height={300}
              loading="lazy"
              className="aspect-4/3 w-full max-w-100 rounded-md bg-info-soft object-cover"
            />
            {photo.is_cover && (
              <div>
                <StatusLabel tone="info">{text.cover}</StatusLabel>
              </div>
            )}
            {mayChange ? (
              <>
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    update(photo.id, { alt_text: new FormData(event.currentTarget).get('alt_text') });
                  }}
                >
                  <div className="min-w-40 flex-1">
                    <TextField label={text.description} name="alt_text" defaultValue={photo.alt_text} maxLength={160} />
                  </div>
                  <Button type="submit" busy={change.busy} busyText={words.rooms.saving}>
                    {text.saveText}
                  </Button>
                </form>
                <div className="flex flex-wrap gap-2">
                  {index > 0 && (
                    <>
                      <Button disabled={change.busy} onClick={() => update(photo.id, { is_cover: true })}>
                        {text.makeCover}
                      </Button>
                      <Button disabled={change.busy} onClick={() => update(photo.id, { sort_order: index - 1 })}>
                        {text.earlier}
                      </Button>
                    </>
                  )}
                  {index < last && (
                    <Button disabled={change.busy} onClick={() => update(photo.id, { sort_order: index + 1 })}>
                      {text.later}
                    </Button>
                  )}
                  <Button kind="danger" disabled={change.busy} onClick={() => setRemoving(photo.id)}>
                    {text.remove}
                  </Button>
                </div>
              </>
            ) : (
              <p>{photo.alt_text}</p>
            )}
          </li>
        ))}
      </ul>
      {change.problem && <Problem answer={change.problem} language={language} />}

      {mayChange && (
        <form onSubmit={upload} noValidate className="flex flex-col gap-3">
          <TextField
            label={text.choose}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hint={text.hint}
            onChange={(event) => {
              setFiles([...(event.target.files ?? [])]);
              setReport([]);
              event.target.value = '';
            }}
          />
          {files.map((file) => (
            <TextField
              key={`${file.name} ${file.size} ${file.lastModified}`}
              label={fill(text.about, { file: file.name })}
              name="alt_text"
              maxLength={160}
              hint={text.aboutHint}
            />
          ))}
          {files.length > 0 && (
            <div>
              <Button type="submit" kind="main" busy={busy} busyText={text.uploading}>
                {text.upload}
              </Button>
            </div>
          )}
          <div role="status" className="flex flex-col gap-1">
            {report.map((line) => (
              <p key={line} className="break-words font-semibold">
                {line}
              </p>
            ))}
          </div>
        </form>
      )}

      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        closeText={words.frame.close}
        title={text.removeTitle}
      >
        <p>{text.removeText}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setRemoving(null)}>{words.rooms.stay}</Button>
          <Button kind="danger" busy={change.busy} onClick={() => removing !== null && update(removing, {}, 'DELETE')}>
            {text.remove}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
