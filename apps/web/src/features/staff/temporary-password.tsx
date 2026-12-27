'use client';

// A temporary password, shown 1 time to the person who made it.
import { fill, type messages } from '@rezervate/i18n';
import { Button, Note } from '@rezervate/ui';
import { useState } from 'react';

interface Props {
  words: ReturnType<typeof messages>;
  name: string;
  password: string;
}

export function TemporaryPassword({ words, name, password }: Props) {
  const text = words.accounts;
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="flex flex-col gap-2">
      <Note>{fill(text.temporaryShown, { name })}</Note>
      <code className="rounded-md bg-info-soft p-3 text-center text-large font-bold break-all select-all">
        {password}
      </code>
      <Button onClick={() => navigator.clipboard.writeText(password).then(() => setCopied(true))}>{text.copy}</Button>
      <p className="font-semibold text-success empty:-mt-2">{copied && text.copied}</p>
    </div>
  );
}
