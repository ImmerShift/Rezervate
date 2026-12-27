'use client';

// 1 change that a form sends: the busy button, the fault and the end of a session.
import { useState } from 'react';
import { type Answer, call } from './api.ts';
import { useMe } from './staff-shell.tsx';

export function useSend() {
  const { reload } = useMe();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Answer | null>(null);
  const [done, setDone] = useState('');

  /** The answer when the server did the change, or null. */
  async function send(path: string, body: object, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'POST') {
    setBusy(true);
    setProblem(null);
    setDone('');
    const answer = await call(path, body, method);
    setBusy(false);
    if (answer.status === 200 || answer.status === 201) return answer;
    if (answer.body.code === 'UNAUTHENTICATED') await reload();
    else setProblem(answer);
    return null;
  }

  return { busy, problem, done, setDone, send };
}
