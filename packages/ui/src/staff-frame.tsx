'use client';

import { type ReactNode, useState } from 'react';
import { Layer } from './dialog.tsx';
import { Icon } from './icon.tsx';
import { type MenuGroupKey, type MenuKey, STAFF_MENU } from './menu.ts';

export interface StaffFrameWords {
  skipToContent: string;
  menu: string;
  openMenu: string;
  close: string;
  openAlerts: (count: number) => string;
  groups: Record<MenuGroupKey, string>;
  items: Record<MenuKey, string>;
}

interface StaffFrameProps {
  words: StaffFrameWords;
  current: MenuKey;
  hotelName: string;
  userLine: string;
  /** The approved logo file for dark backgrounds (27.6.8, 27.6.9, 27.6.10). */
  logoSrc: string;
  alertCount: number;
  hrefFor: (key: MenuKey) => string;
  children: ReactNode;
}

type MenuListProps = Omit<StaffFrameProps, 'children'> & { onSelect?: () => void };

function MenuList({ words, current, alertCount, hrefFor, onSelect }: MenuListProps) {
  return (
    <nav aria-label={words.menu} className="flex flex-col gap-3">
      {STAFF_MENU.map((group) => (
        <div key={group.key} className="flex flex-col gap-1">
          <p className="px-2 text-small font-semibold uppercase tracking-wider text-light-blue">
            {words.groups[group.key]}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const on = item === current;
              return (
                <li key={item}>
                  <a
                    href={hrefFor(item)}
                    onClick={onSelect}
                    aria-current={on ? 'page' : undefined}
                    className={`flex min-h-10 items-center gap-2 rounded-md px-2 text-body pointer-coarse:min-h-11 ${on ? 'bg-lime font-semibold text-navy' : 'text-white hover:bg-primary'}`}
                  >
                    <Icon name={item} className="size-4.5" />
                    <span className="min-w-0 grow">{words.items[item]}</span>
                    {item === 'alerts' && alertCount > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-light-blue px-1 text-small font-semibold tabular-nums text-navy">
                        <span aria-hidden="true">{alertCount}</span>
                        <span className="sr-only">{words.openAlerts(alertCount)}</span>
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Foot({ logoSrc, userLine }: { logoSrc: string; userLine: string }) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-primary pt-3">
      <img src={logoSrc} alt="Rezervate" width={143} height={22} className="h-[22px] w-auto self-start" />
      <p className="text-body">{userLine}</p>
    </div>
  );
}

/** Every staff screen: the navy menu on a computer, a menu button and a drawer on a phone. */
export function StaffFrame(props: StaffFrameProps) {
  const [open, setOpen] = useState(false);
  const { words, hotelName, logoSrc, userLine, alertCount, children } = props;
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a
        href="#content"
        className="sr-only z-20 rounded-md bg-surface text-link focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:p-3"
      >
        {words.skipToContent}
      </a>

      <aside className="on-navy hidden w-60 shrink-0 flex-col gap-3 bg-navy p-4 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <p className="flex min-h-11 shrink-0 items-center rounded-md bg-primary px-2 font-semibold">{hotelName}</p>
        <div className="min-h-0 grow overflow-y-auto">
          <MenuList {...props} />
        </div>
        <Foot logoSrc={logoSrc} userLine={userLine} />
      </aside>

      <header className="on-navy sticky top-0 z-10 flex items-center gap-2 bg-navy p-2 text-white lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={words.openMenu}
          aria-haspopup="dialog"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-primary"
        >
          <Icon name="menu" className="size-6" />
        </button>
        <p className="min-w-0 grow truncate font-semibold">{hotelName}</p>
        <a
          href={props.hrefFor('alerts')}
          className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-primary"
        >
          <Icon name="alerts" className="size-6" />
          <span className="sr-only">{words.items.alerts}</span>
          {alertCount > 0 && (
            <span className="absolute right-0 top-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-lime px-1 text-small font-semibold tabular-nums text-navy">
              <span aria-hidden="true">{alertCount}</span>
              <span className="sr-only">{words.openAlerts(alertCount)}</span>
            </span>
          )}
        </a>
      </header>

      <Layer
        open={open}
        onClose={() => setOpen(false)}
        closeText={words.close}
        title={hotelName}
        tone="navy"
        className="m-0 mr-auto h-dvh max-h-dvh w-72 max-w-[85vw]"
      >
        <MenuList {...props} onSelect={() => setOpen(false)} />
        <Foot logoSrc={logoSrc} userLine={userLine} />
      </Layer>

      <main id="content" className="min-w-0 grow p-4 lg:p-6">
        {children}
      </main>
    </div>
  );
}
