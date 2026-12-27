'use client';

// The data of a screen, read when it opens and when the person changes the hotel.
import { useCallback, useEffect, useRef, useState } from 'react';
import { call } from './api.ts';
import { useMe } from './staff-shell.tsx';

export function useLoad<T>(path: string, hotelId: number | null) {
  const { reload } = useMe();
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);

  // The answer of an older request must not replace a newer one.
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setFailed(false);
    const answer = await call(path);
    if (mine !== latest.current) return;
    if (answer.status === 200) setData(answer.body as unknown as T);
    else if (answer.status === 401) await reload();
    else setFailed(true);
  }, [path, reload]);

  // The values of the earlier hotel must not stay on the screen. A new path keeps them until the answer
  // comes, so an open form stays open when a phone turns.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a different hotel has different data.
  useEffect(() => setData(null), [hotelId]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a different hotel has different data.
  useEffect(() => {
    load();
  }, [load, hotelId]);

  return { data, failed, load };
}
