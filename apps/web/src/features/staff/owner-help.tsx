'use client';

// The screen of the IT person: send a password link to an owner, or remove the second code of an owner.
import { fill, type messages } from '@rezervate/i18n';
import { Button, Card, Empty, Failed, Loading } from '@rezervate/ui';
import { useCallback, useEffect, useState } from 'react';
import { call } from './api.ts';
import { Problem } from './problem.tsx';
import { useMe } from './staff-shell.tsx';
import { useSend } from './use-send.ts';

interface Owner {
  id: number;
  name: string;
  email: string | null;
  second_factor_on: boolean;
}

interface Words {
  words: ReturnType<typeof messages>;
  language: 'en' | 'id';
}

function OwnerCard({ words, language, owner, changed }: Words & { owner: Owner; changed: () => Promise<void> }) {
  const text = words.accounts;
  const { busy, problem, done, setDone, send } = useSend();
  const path = `/admin/owners/${owner.id}`;

  async function sendLink() {
    if (await send(`${path}/reset-link`, {})) setDone(fill(text.resetLinkSent, { email: owner.email ?? '' }));
  }

  async function removeCode() {
    if (!window.confirm(fill(text.resetOwnerCodeSure, { name: owner.name }))) return;
    if (!(await send(`${path}/reset-second-code`, {}))) return;
    await changed();
    setDone(fill(text.ownerCodeReset, { name: owner.name }));
  }

  return (
    <Card title={owner.name}>
      <div className="flex flex-col gap-3">
        <p className="break-all text-muted">{owner.email ?? text.ownerNoEmail}</p>
        {owner.email && (
          <Button disabled={busy} onClick={sendLink}>
            {text.sendResetLink}
          </Button>
        )}
        {owner.email && owner.second_factor_on && (
          <Button disabled={busy} onClick={removeCode}>
            {text.resetOwnerCode}
          </Button>
        )}
        {problem && <Problem answer={problem} language={language} also={{ EMAIL_WAIT: text.linkWait }} />}
        <p role="status" className="font-semibold text-success empty:-mt-3">
          {done}
        </p>
      </div>
    </Card>
  );
}

export function OwnerHelp({ words, language }: Words) {
  const text = words.accounts;
  const { reload } = useMe();
  const [owners, setOwners] = useState<Owner[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const answer = await call('/admin/owners');
    if (answer.status === 200) setOwners((answer.body as unknown as { items: Owner[] }).items);
    else if (answer.status === 401) await reload();
    else setFailed(true);
  }, [reload]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="flex max-w-lg flex-col gap-4">
      <h1 className="text-title font-bold">{text.helpOwnerTitle}</h1>
      <p>{text.helpOwnerIntro}</p>
      {!owners &&
        (failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />)}
      {owners?.length === 0 && <Empty message={text.noOwners} />}
      {owners?.map((owner) => (
        <OwnerCard key={owner.id} words={words} language={language} owner={owner} changed={load} />
      ))}
      {owners && <p className="text-muted">{text.ownerHelpMore}</p>}
    </div>
  );
}
