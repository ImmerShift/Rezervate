'use client';

// Payment gateway settings tab for owners (7.4.1 to 7.4.12): requests B135, B36 and B37.
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, Note, SelectField, StatusLabel, TextField } from '@rezervate/ui';
import { type FormEvent, useEffect, useState } from 'react';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useLoad } from './use-load.ts';
import { useSend } from './use-send.ts';

interface GatewayDef {
  code: string;
  name: string;
  key_fields: string[];
}

interface SavedGateway {
  gateway: string;
  environment: 'sandbox' | 'production';
  key_hints: Record<string, string>;
  webhook_url: string;
  last_tested_at: string | null;
  last_test_ok: boolean | null;
  last_test_message: string | null;
  last_test_environment: string | null;
  updated_at: string;
}

interface GatewaysResponse {
  gateways: GatewayDef[];
  current: SavedGateway | null;
  configured: SavedGateway[];
}

export function PaymentTab() {
  const { user, active_hotel_id, reload: reloadMe } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.settings;
  const { data, failed, load } = useLoad<GatewaysResponse>('/admin/settings/payment/gateways', active_hotel_id);

  const saveSend = useSend();
  const testSend = useSend();
  const codeSend = useSend();

  const [gateway, setGateway] = useState('');
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [keyValues, setKeyValues] = useState<Record<string, string>>({});
  const [code, setCode] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setGateway((prev) => prev || data.current?.gateway || data.gateways[0]?.code || '');
    if (data.current) setEnvironment(data.current.environment);
  }, [data]);

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }

  const chosen = data.gateways.find((g) => g.code === gateway) ?? data.gateways[0];
  const savedForChosen = data.configured.find((c) => c.gateway === chosen?.code) ?? null;
  const current = data.current;

  function labelForKey(field: string): string {
    const map = text.paymentKeyLabels as Record<string, string>;
    return map[field] ?? field;
  }

  async function sendEmailCode() {
    setCodeSent(false);
    if (await codeSend.send('/admin/settings/payment/code', {}, 'POST')) {
      setCodeSent(true);
    }
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    if (!chosen) return;
    setSavedNotice(false);
    setTestResult(null);
    const keys: Record<string, string> = {};
    for (const field of chosen.key_fields) keys[field] = (keyValues[field] ?? '').trim();

    const ok = await saveSend.send(
      '/admin/settings/payment',
      { environment, gateway: chosen.code, keys, code: code.trim() },
      'PUT',
    );
    if (ok) {
      setKeyValues({});
      setCode('');
      setCodeSent(false);
      setSavedNotice(true);
      await load();
      await reloadMe();
    }
  }

  async function onTest() {
    setTestResult(null);
    const result = await testSend.send('/admin/settings/payment/test', {}, 'POST');
    if (result) {
      const body = result as unknown as { ok?: boolean; message?: string };
      if (typeof body.ok === 'boolean') {
        setTestResult({ ok: body.ok, message: body.message ?? '' });
      }
      await load();
    }
  }

  async function copyWebhook(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      // Clipboard blocked in restricted contexts; the field remains selectable.
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {current?.environment === 'sandbox' && (
        <div
          role="status"
          className="rounded-lg border border-outline bg-waiting-soft px-4 py-3 font-semibold text-ink"
        >
          {text.paymentTestBanner}
        </div>
      )}

      <Card title={text.paymentGatewayTitle}>
        <form onSubmit={onSave} className="flex flex-col gap-4">
          <p className="text-body text-muted">{text.paymentGatewayIntro}</p>

          <SelectField
            label={text.paymentGateway}
            value={chosen?.code ?? ''}
            onChange={(event) => {
              const nextCode = event.target.value;
              setGateway(nextCode);
              setKeyValues({});
              const existing = data.configured.find((c) => c.gateway === nextCode);
              if (existing) setEnvironment(existing.environment);
            }}
          >
            {data.gateways.map((gw) => (
              <option key={gw.code} value={gw.code}>
                {gw.name}
              </option>
            ))}
          </SelectField>

          <SelectField
            label={text.paymentEnvironment}
            value={environment}
            onChange={(event) => setEnvironment(event.target.value as 'sandbox' | 'production')}
          >
            <option value="sandbox">{text.paymentSandbox}</option>
            <option value="production">{text.paymentProduction}</option>
          </SelectField>

          {chosen?.key_fields.map((field) => {
            const hint = savedForChosen?.key_hints[field];
            return (
              <TextField
                key={`${chosen.code}-${field}`}
                label={labelForKey(field)}
                type="password"
                autoComplete="off"
                required
                minLength={5}
                maxLength={200}
                value={keyValues[field] ?? ''}
                hint={hint ? fill(text.paymentKeySavedHint, { hint }) : undefined}
                placeholder={hint ? `••••${hint}` : undefined}
                onChange={(event) => setKeyValues((prev) => ({ ...prev, [field]: event.target.value }))}
              />
            );
          })}

          <div className="flex flex-col gap-2 rounded-md border border-outline bg-info-soft/40 p-3">
            <TextField
              label={text.paymentSecondCode}
              hint={text.paymentSecondCodeHint}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            {user.email && (
              <div className="flex flex-wrap items-center gap-3">
                <Button kind="second" busy={codeSend.busy} onClick={sendEmailCode}>
                  {text.paymentSendCode}
                </Button>
                {codeSent && <span className="text-small font-semibold text-success">{text.paymentCodeSent}</span>}
              </div>
            )}
            {codeSend.problem && (
              <Problem answer={codeSend.problem} language={language} also={{ EMAIL_WAIT: words.staff.emailWait }} />
            )}
          </div>

          {saveSend.problem && <Problem answer={saveSend.problem} language={language} also={text.paymentErrors} />}

          {savedNotice && <Note>{text.paymentSaved}</Note>}

          <div>
            <Button type="submit" kind="main" busy={saveSend.busy} busyText={text.saving}>
              {text.paymentSave}
            </Button>
          </div>
        </form>
      </Card>

      {current && (
        <>
          <Card title={text.paymentTestTitle}>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Button kind="second" busy={testSend.busy} busyText={text.paymentTesting} onClick={onTest}>
                  {text.paymentTestButton}
                </Button>
                {(testResult ??
                  (current.last_test_ok !== null
                    ? { ok: current.last_test_ok, message: current.last_test_message ?? '' }
                    : null)) && (
                  <StatusLabel tone={(testResult?.ok ?? current.last_test_ok) ? 'good' : 'bad'}>
                    {(testResult?.ok ?? current.last_test_ok) ? text.paymentTestPassed : text.paymentTestFailed}
                  </StatusLabel>
                )}
              </div>

              {(testResult?.message || current.last_test_message) && (
                <p className="text-body text-ink">{testResult?.message || current.last_test_message}</p>
              )}

              {testSend.problem && <Problem answer={testSend.problem} language={language} also={text.paymentErrors} />}
            </div>
          </Card>

          <Card title={text.paymentWebhookTitle}>
            <div className="flex flex-col gap-3">
              <p className="text-small text-muted">{text.paymentWebhookHint}</p>
              <code className="break-all rounded-md border border-outline bg-info-soft/40 p-3 text-small text-ink">
                {current.webhook_url}
              </code>
              <div className="flex items-center gap-3">
                <Button kind="second" onClick={() => copyWebhook(current.webhook_url)}>
                  {words.accounts.copy}
                </Button>
                {copiedWebhook && (
                  <span className="text-small font-semibold text-success">{words.accounts.copied}</span>
                )}
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
