'use client';

import { useEffect } from 'react';

const HIDE_AFTER_MS = 800;

/** Marks the scrolling element with data-scrolling so thin scrollbars appear only while scrolling. */
export function ScrollbarAutoHide() {
  useEffect(() => {
    const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

    const onScroll = (event: Event) => {
      const target = event.target === document ? document.documentElement : event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!('scrolling' in target.dataset)) target.dataset.scrolling = '';
      const existing = timers.get(target);
      if (existing) clearTimeout(existing);
      timers.set(
        target,
        setTimeout(() => {
          delete target.dataset.scrolling;
          timers.delete(target);
        }, HIDE_AFTER_MS),
      );
    };

    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  return null;
}
