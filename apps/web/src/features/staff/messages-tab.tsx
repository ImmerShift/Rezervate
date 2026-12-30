'use client';

// Settings -> Messages tab: owner and manager customize guest message texts, preview with sample data, test and reset (23.4, F01 to F04).
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, Note, StatusLabel, TextAreaField, TextField } from '@rezervate/ui';
import { useCallback, useEffect, useState } from 'react';
import { useMe } from './staff-shell.tsx';

interface MessageTextState {
  subject: string;
  text: string;
  is_custom: boolean;
  preview_subject: string;
  preview_text: string;
}

interface MessageItem {
  code: string;
  name: string;
  channels: ('email' | 'whatsapp')[];
  is_automatic: boolean;
  is_marketing: boolean;
  is_on: boolean;
  send_time: string | null;
  whatsapp_status: 'approved' | 'pending' | 'rejected' | 'paused';
  allowed_fields: string[];
  required_fields: string[];
  texts: {
    en: MessageTextState;
    id: MessageTextState;
  };
}

export function MessagesTab() {
  const { user, active_hotel_id } = useMe();
  const words = messages(toLanguage(user.locale));
  const t = words.messagesPage;

  const [items, setItems] = useState<MessageItem[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [selectedCode, setSelectedCode] = useState<string>('M01');
  const [locale, setLocale] = useState<'en' | 'id'>('en');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [isOn, setIsOn] = useState(true);
  const [sendTime, setSendTime] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'none' | 'save' | 'test' | 'reset'>('none');

  const propertyId = active_hotel_id;

  const syncEditor = useCallback((list: MessageItem[], code: string, loc: 'en' | 'id') => {
    const found = list.find((item) => item.code === code) ?? list[0];
    if (!found) return;
    setSelectedCode(found.code);
    setSubject(found.texts[loc].subject);
    setBody(found.texts[loc].text);
    setIsOn(found.is_on);
    setSendTime(found.send_time ?? '');
  }, []);

  const load = useCallback(async () => {
    if (!propertyId) return;
    setPhase('loading');
    try {
      const res = await fetch(`/api/admin/messages?property_id=${propertyId}`, { cache: 'no-store' });
      if (!res.ok) {
        setPhase('error');
        return;
      }
      const data = (await res.json()) as { messages: MessageItem[] };
      setItems(data.messages);
      syncEditor(data.messages, selectedCode, locale);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }, [propertyId, selectedCode, locale, syncEditor]);

  useEffect(() => {
    void load();
  }, [load]);

  const current = items.find((item) => item.code === selectedCode) ?? items[0] ?? null;

  function onSelectMessage(code: string) {
    setNotice(null);
    setError(null);
    syncEditor(items, code, locale);
  }

  function onSwitchLocale(next: 'en' | 'id') {
    setLocale(next);
    setNotice(null);
    setError(null);
    if (current) {
      setSubject(current.texts[next].subject);
      setBody(current.texts[next].text);
    }
  }

  async function onSave() {
    if (!current || !propertyId || busy !== 'none') return;
    setBusy('save');
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/messages/${encodeURIComponent(current.code)}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          property_id: propertyId,
          channel: 'email',
          locale,
          subject,
          text: body,
          is_on: isOn,
          ...(sendTime.trim() ? { send_time: sendTime.trim() } : {}),
        }),
      });
      if (res.ok) {
        setNotice(t.saved);
        await load();
        return;
      }
      const err = (await res.json().catch(() => null)) as { code?: string; details?: { fields?: string[] } } | null;
      const key = err?.code as keyof typeof t.errors | undefined;
      const baseMsg = key && key in t.errors ? t.errors[key] : t.errors.other;
      const fieldsList = err?.details?.fields?.length ? ` (${err.details.fields.join(', ')})` : '';
      setError(`${baseMsg}${fieldsList}`);
    } catch {
      setError(t.errors.other);
    } finally {
      setBusy('none');
    }
  }

  async function onSendTest() {
    if (!current || !propertyId || busy !== 'none') return;
    setBusy('test');
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/messages/${encodeURIComponent(current.code)}/test`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ property_id: propertyId, channel: 'email', locale }),
      });
      const data = (await res.json().catch(() => null)) as { sent_to?: string; code?: string } | null;
      if (res.ok && data?.sent_to) {
        setNotice(fill(t.testSent, { email: data.sent_to }));
        return;
      }
      setError(t.errors.other);
    } catch {
      setError(t.errors.other);
    } finally {
      setBusy('none');
    }
  }

  async function onReset() {
    if (!current || !propertyId || busy !== 'none') return;
    setBusy('reset');
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/messages/${encodeURIComponent(current.code)}/text?property_id=${propertyId}&channel=email&locale=${locale}`,
        { method: 'DELETE' },
      );
      if (res.ok) {
        setNotice(t.resetDone);
        await load();
        return;
      }
      setError(t.errors.other);
    } catch {
      setError(t.errors.other);
    } finally {
      setBusy('none');
    }
  }

  if (phase === 'loading') return <Loading words={words.states} onRetry={() => void load()} />;
  if (phase === 'error') return <Failed words={words.states} onRetry={() => void load()} />;

  return (
    <div className="flex flex-col gap-4">
      <Card title={t.title}>
        <div className="flex flex-col gap-3">
          <p className="text-body text-muted">{t.intro}</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-small">
              <thead>
                <tr className="border-b border-outline text-muted">
                  <th className="py-2 pr-3 font-semibold">{t.code}</th>
                  <th className="py-2 pr-3 font-semibold">{t.name}</th>
                  <th className="py-2 pr-3 font-semibold">{t.way}</th>
                  <th className="py-2 pr-3 font-semibold">{t.state}</th>
                  <th className="py-2 font-semibold">{t.edit}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.code}
                    className={`border-b border-outline/60 ${item.code === current?.code ? 'bg-info-soft/40' : ''}`}
                  >
                    <td className="py-2 pr-3 font-bold text-ink">{item.code}</td>
                    <td className="py-2 pr-3 text-ink">{item.name}</td>
                    <td className="py-2 pr-3 text-muted">{item.channels.join(', ')}</td>
                    <td className="py-2 pr-3">
                      <StatusLabel tone={item.is_on ? 'good' : 'bad'}>{item.is_on ? t.on : t.off}</StatusLabel>
                    </td>
                    <td className="py-2">
                      <Button kind="second" onClick={() => onSelectMessage(item.code)}>
                        {t.edit}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>

      {current && (
        <Card title={`${current.code}: ${current.name}`}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <Button kind={locale === 'en' ? 'main' : 'second'} onClick={() => onSwitchLocale('en')}>
                  {t.languageEn}
                </Button>
                <Button kind={locale === 'id' ? 'main' : 'second'} onClick={() => onSwitchLocale('id')}>
                  {t.languageId}
                </Button>
              </div>
              {current.channels.includes('whatsapp') && (
                <div className="flex items-center gap-2 text-small">
                  <span className="text-muted">{t.whatsappApproval}:</span>
                  <StatusLabel tone={current.whatsapp_status === 'approved' ? 'good' : 'waiting'}>
                    {t.waStatuses[current.whatsapp_status]}
                  </StatusLabel>
                </div>
              )}
            </div>

            {current.is_automatic && (
              <div className="flex flex-wrap items-end gap-4">
                <label className="flex items-center gap-2 text-body text-ink">
                  <input type="checkbox" checked={isOn} onChange={(e) => setIsOn(e.target.checked)} />
                  <span>{t.isOnLabel}</span>
                </label>
                {current.send_time !== null && (
                  <div className="w-40">
                    <TextField
                      label={t.sendTimeLabel}
                      value={sendTime}
                      onChange={(e) => setSendTime(e.target.value)}
                      placeholder="19:00"
                    />
                  </div>
                )}
              </div>
            )}

            <TextField label={t.subject} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
            <TextAreaField label={t.body} rows={6} value={body} onChange={(e) => setBody(e.target.value)} />

            <div className="flex flex-col gap-1 rounded-md border border-outline bg-info-soft/20 p-3 text-small">
              <p className="font-semibold text-ink">
                {t.allowedFields}:{' '}
                <span className="font-normal text-muted">{current.allowed_fields.map((f) => `{${f}}`).join(', ')}</span>
              </p>
              <p className="font-semibold text-ink">
                {t.requiredFields}:{' '}
                <span className="font-normal text-muted">
                  {current.required_fields.map((f) => `{${f}}`).join(', ')}
                </span>
              </p>
            </div>

            <div className="flex flex-col gap-1 rounded-md border border-outline p-3 text-small">
              <p className="font-bold text-ink">{t.previewTitle}</p>
              <p className="font-semibold text-ink">{current.texts[locale].preview_subject}</p>
              <pre className="whitespace-pre-wrap font-sans text-body text-ink">
                {current.texts[locale].preview_text}
              </pre>
            </div>

            {notice && <Note>{notice}</Note>}
            {error && <Note>{error}</Note>}

            <div className="flex flex-wrap gap-2">
              <Button kind="main" busy={busy === 'save'} onClick={() => void onSave()}>
                {busy === 'save' ? t.saving : t.save}
              </Button>
              <Button kind="second" busy={busy === 'test'} onClick={() => void onSendTest()}>
                {t.sendTest}
              </Button>
              <Button kind="second" busy={busy === 'reset'} onClick={() => void onReset()}>
                {t.reset}
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
