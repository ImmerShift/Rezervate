'use client';

import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';

export interface Tab {
  key: string;
  title: string;
  content: ReactNode;
}

/** Left, right, Home and End move between the tabs. */
export function Tabs({ label, tabs, start }: { label: string; tabs: readonly Tab[]; start?: string | undefined }) {
  const id = useId();
  const [selected, setSelected] = useState(start ?? tabs[0]?.key);
  const current = tabs.find((tab) => tab.key === selected) ?? tabs[0];

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    const target = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    const next = target === undefined ? undefined : tabs[target];
    if (!next) return;
    event.preventDefault();
    setSelected(next.key);
    document.getElementById(`${id}-tab-${next.key}`)?.focus();
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* The tabs go to a second line on a phone, so no tab hides past the edge. */}
      <div role="tablist" aria-label={label} className="flex flex-wrap border-b border-outline">
        {tabs.map((tab, index) => {
          const on = tab.key === current?.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`${id}-tab-${tab.key}`}
              aria-selected={on}
              aria-controls={`${id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setSelected(tab.key)}
              onKeyDown={(event) => move(event, index)}
              className={`-mb-px min-h-11 whitespace-nowrap border-b-2 px-4 text-body focus-visible:-outline-offset-2 ${on ? 'border-link font-bold text-link' : 'border-transparent font-semibold text-muted'}`}
            >
              {tab.title}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${current?.key}`}>
        {current?.content}
      </div>
    </div>
  );
}
