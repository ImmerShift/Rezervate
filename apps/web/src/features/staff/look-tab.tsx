'use client';

// Logo, color and font of the guest pages, with a preview before the save (7.5.1 to 7.5.3, 7.5.12).
import { GUEST_FONTS, LOGO_MAX_BYTES } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import {
  Button,
  buttonClass,
  Card,
  contrastRatio,
  DEFAULT_ACTION_COLOR,
  Failed,
  hotelLookVariables,
  isHexColor,
  Loading,
  MIN_CONTRAST,
  SelectField,
  TextField,
} from '@rezervate/ui';
import { type ChangeEvent, type CSSProperties, type FormEvent, useState } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useLoad } from './use-load.ts';
import { useSend } from './use-send.ts';

interface Look {
  brand_color: string | null;
  font: string | null;
  logo: number | null;
  version: number;
}

export function LookTab() {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const { data, failed, load } = useLoad<Look>('/admin/settings', null);
  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  return <LookForm key={data.version} data={data} load={load} />;
}

/** The text after "base64," of the address that a file reader makes. */
const readBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

function LookForm({ data, load }: { data: Look; load: () => Promise<void> }) {
  const { user, hotels, active_hotel_id } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.settings;
  const save = useSend();
  const [color, setColor] = useState(data.brand_color ?? '');
  const [font, setFont] = useState(data.font ?? '');
  /** Undefined keeps the logo, null removes it, a text is a new file as a data address. */
  const [logo, setLogo] = useState<string | null | undefined>(undefined);
  const [logoFault, setLogoFault] = useState('');
  const scan = useSend();
  const [url, setUrl] = useState('');
  const [found, setFound] = useState<{ colors: string[]; fonts: string[]; logo: boolean } | null>(null);

  const colorOk = color === '' || isHexColor(color);
  const chosen = isHexColor(color) ? color : DEFAULT_ACTION_COLOR;
  const hotelName = hotels.find(({ id }) => id === active_hotel_id)?.name ?? '';
  const saved = data.logo === null ? null : `/api/public/logo?v=${data.logo}`;
  const shown = logo === undefined ? saved : logo;

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setLogoFault('');
    setLogo(undefined);
    if (!file) return;
    // The server checks the content again. These 2 checks give a quick answer.
    if (file.type !== 'image/png') return setLogoFault(text.logoWrongType);
    if (file.size > LOGO_MAX_BYTES) return setLogoFault(text.logoTooLarge);
    setLogo(await readBase64(file));
  }

  /** Fills the fields with what the website shows. The owner examines them, then saves. */
  async function readWebsite() {
    setFound(null);
    const answer = await scan.send('/admin/look/scan', { url });
    if (!answer) return;
    const { colors = [], fonts = [], font: nearest, logo: picture } = answer.body;
    setFound({ colors, fonts, logo: Boolean(picture) });
    if (colors[0]) setColor(colors[0]);
    if (nearest) setFont(nearest);
    // A scan with no logo must not keep the logo of an earlier scan.
    setLogo(picture ? `data:image/png;base64,${picture}` : undefined);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!colorOk) return;
    const picture = logo === undefined ? {} : { logo: logo === null ? null : logo.slice(logo.indexOf(',') + 1) };
    const body = { version: data.version, brand_color: color || null, font: font || null, ...picture };
    if (await save.send('/admin/settings', body, 'PATCH')) await load();
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-4">
      <Card title={text.scanTitle}>
        <p className="text-muted">{text.scanText}</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <TextField
              label={text.scanUrl}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              // The Enter key scans, and does not save the form.
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                if (url.trim().length >= 4 && !scan.busy) readWebsite();
              }}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="www.example.com"
              maxLength={300}
            />
          </div>
          <Button busy={scan.busy} busyText={text.scanning} disabled={url.trim().length < 4} onClick={readWebsite}>
            {text.scan}
          </Button>
        </div>
        {scan.problem && (
          <Problem
            answer={scan.problem}
            language={language}
            also={{
              SITE_UNREADABLE: text.faultUnreadable,
              SITE_PARKED: text.faultParked,
              SITE_BLOCKED: text.faultBlocked,
              TOO_MANY_ATTEMPTS: text.faultScans,
              VALIDATION_FAILED: text.faultUnreadable,
            }}
          />
        )}
        {found && (
          <div role="status" className="flex flex-col gap-2">
            {found.colors.length > 0 && (
              <>
                <p>{text.scanColors}</p>
                <div className="flex flex-wrap gap-2">
                  {found.colors.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setColor(option)}
                      aria-label={fill(text.scanColor, { color: option })}
                      aria-pressed={color.toLowerCase() === option}
                      title={option}
                      style={{ backgroundColor: option }}
                      className="size-11 rounded-md border border-muted aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink"
                    />
                  ))}
                </div>
              </>
            )}
            {found.fonts.length > 0 && <p>{fill(text.scanFonts, { fonts: found.fonts.join(', ') })}</p>}
            <p>{found.logo ? text.scanLogo : text.scanNoLogo}</p>
          </div>
        )}
      </Card>

      <Card title={text.logoTitle}>
        {shown ? (
          // biome-ignore lint/performance/noImgElement: a new file is a data address, which next/image cannot resize.
          <img src={shown} alt={text.logoTitle} className="max-h-24 max-w-full self-start object-contain" />
        ) : (
          <p className="text-muted">{text.logoNone}</p>
        )}
        <TextField
          label={text.logoFile}
          type="file"
          accept="image/png"
          onChange={pick}
          error={logoFault || undefined}
        />
        {shown && (
          <div>
            <Button onClick={() => setLogo(null)}>{text.logoRemove}</Button>
          </div>
        )}
        {logo === null && saved && (
          <div>
            <Button onClick={() => setLogo(undefined)}>{text.logoKeep}</Button>
          </div>
        )}
      </Card>

      <Card title={text.colorTitle}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-small font-semibold">
            {text.colorPick}
            <input
              type="color"
              value={chosen.toLowerCase()}
              onChange={(event) => setColor(event.target.value)}
              className="h-11 w-16 rounded-md border border-muted bg-surface p-1"
            />
          </label>
          <div className="min-w-48 flex-1">
            <TextField
              label={text.color}
              value={color}
              onChange={(event) => setColor(event.target.value.trim())}
              maxLength={7}
              autoCapitalize="none"
              spellCheck={false}
              hint={text.colorHint}
              error={colorOk ? undefined : text.colorWrong}
            />
          </div>
        </div>
        {contrastRatio(chosen, '#ffffff') < MIN_CONTRAST && (
          <p role="status" className="rounded-md bg-warning-soft p-3 text-warning">
            {text.colorWarn}
          </p>
        )}
      </Card>

      <Card title={text.fontTitle}>
        <SelectField label={text.font} value={font} onChange={(event) => setFont(event.target.value)}>
          <option value="">{text.fontStandard}</option>
          {GUEST_FONTS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </SelectField>
      </Card>

      <Card title={text.preview}>
        {/* The same variables as the guest page, so the preview shows the true result. */}
        <div
          style={hotelLookVariables({ color: chosen, font: font || undefined }) as CSSProperties}
          className="overflow-hidden rounded-lg border border-outline font-sans"
        >
          <div className="flex items-center gap-2 border-b border-outline bg-surface p-3">
            {shown ? (
              // biome-ignore lint/performance/noImgElement: the same data address as above.
              <img src={shown} alt="" className="size-10 rounded-md object-contain" />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-10 items-center justify-center rounded-md bg-action font-bold text-on-action"
              >
                {hotelName.charAt(0).toUpperCase()}
              </span>
            )}
            <p className="min-w-0 truncate font-bold">{hotelName}</p>
          </div>
          <div className="flex flex-col items-start gap-3 p-4">
            <span className={buttonClass('main')}>{text.previewButton}</span>
            <span className="font-semibold text-link underline">{text.previewLink}</span>
          </div>
        </div>
        <p className="text-small text-muted">{text.previewText}</p>
      </Card>

      {save.problem && (
        <Problem
          answer={save.problem}
          language={language}
          also={{
            VERSION_CONFLICT: text.conflict,
            VALIDATION_FAILED: words.accounts.checkValues,
            FILE_TOO_LARGE: text.logoTooLarge,
            FILE_TYPE_NOT_ALLOWED: text.logoWrongType,
          }}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" kind="main" busy={save.busy} busyText={text.saving} disabled={!colorOk}>
          {text.save}
        </Button>
        {save.problem?.body.code === 'VERSION_CONFLICT' && <Button onClick={load}>{text.reload}</Button>}
      </div>
    </form>
  );
}
