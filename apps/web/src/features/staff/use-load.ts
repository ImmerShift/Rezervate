'use client';

// The data of a screen, read when it opens and when the person changes the hotel.
import { useCallback, useEffect, useState } from 'react';
import { call } from './api.ts';
import { useMe } from './staff-shell.tsx';

export function useLoad<T>(path: string, hotelId: number | null) {
  const { reload } = useMe();
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const answer = await call(path);
    if (answer.status === 200) setData(answer.body as unknown as T);
    else if (answer.status === 401) await reload();
    else setFailed(true);
  }, [path, reload]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a different hotel has different data.
  useEffect(() => {
    // The values of the earlier hotel must not stay on the screen.
    setData(null);
    load();
  }, [load, hotelId]);

  return { data, failed, load };
}
