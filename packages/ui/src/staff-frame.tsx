'use client';

import { type ElementType, type ReactNode, useState } from 'react';
import { Layer } from './dialog.tsx';
import { Icon } from './icon.tsx';
import { type MenuGroupKey, type MenuKey, STAFF_MENU } from './menu.ts';

export interface StaffFrameWords {
  skipToContent: string;
  menu: string;
  openMenu: string;
  close: string;
  signOut: string;
  openAlerts: (count: number) => string;
  groups: Record<MenuGroupKey, string>;
  items: Record<MenuKey, string>;
}

interface StaffFrameProps {
  words: StaffFrameWords;
  /** The page that is open. None for a page that is not in the menu. */
  current?: MenuKey | undefined;
  /** The page of the own account, under the name of the person. */
  account?: { href: string; label: string; on: boolean };
  hotelName: string;
  userLine: string;
  /** The picture of the person, next to the name. */
  avatar?: ReactNode;
  /** The approved logo file for dark backgrounds (27.6.8, 27.6.9, 27.6.10). */
  logoSrc: string;
  alertCount: number;
  hrefFor: (key: MenuKey) => string;
  /** The link part of the website, so a menu click does not load the whole page again. */
  linkAs?: ElementType;
  /** The role of the person decides what shows (26.1.2). The server examines each request too. */
  show?: (key: MenuKey) => boolean;
  onSignOut?: () => void;
  children: ReactNode;
}

type MenuListProps = Omit<StaffFrameProps, 'children'> & { onSelect?: () => void };

function MenuList({ words, current, alertCount, hrefFor, onSelect, linkAs: Link = 'a', show }: MenuListProps) {
  const groups = STAFF_MENU.map((group) => ({ ...group, items: group.items.filter((item) => show?.(item) ?? true) }));
  return (
    <nav aria-label={words.menu} className="flex flex-col gap-3">
      {groups
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <div key={group.key} className="flex flex-col gap-1">
            <p className="px-2 text-small font-semibold uppercase tracking-wider text-light-blue">
              {words.groups[group.key]}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const on = item === current;
                return (
                  <li key={item}>
                    <Link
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
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
    </nav>
  );
}

function Foot({ logoSrc, userLine, avatar, words, onSignOut, account, linkAs: Link = 'a', onSelect }: MenuListProps) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-primary pt-3">
      <img src={logoSrc} alt="Rezervate" width={143} height={22} className="h-[22px] w-auto self-start" />
      <p className="flex items-center gap-2 text-body">
        {avatar}
        {userLine}
      </p>
      {/* On 1 line, so the menu above keeps its height. */}
      <div className="flex flex-wrap items-center gap-2">
        {account && (
          <Link
            href={account.href}
            onClick={onSelect}
            aria-current={account.on ? 'page' : undefined}
            className={`flex min-h-10 items-center rounded-md px-2 text-body pointer-coarse:min-h-11 ${account.on ? 'bg-lime font-semibold text-navy' : 'underline hover:bg-primary'}`}
          >
            {account.label}
          </Link>
        )}
        {onSignOut && (
          <button
            type="button"
            onClick={() => {
              // The drawer closes first, so a message on the page can be seen.
              onSelect?.();
              onSignOut();
            }}
            className="min-h-10 rounded-md px-2 text-body underline hover:bg-primary pointer-coarse:min-h-11"
          >
            {words.signOut}
          </button>
        )}
      </div>
    </div>
  );
}

/** Every staff screen: the navy menu on a computer, a menu button and a drawer on a phone. */
export function StaffFrame(props: StaffFrameProps) {
  const [open, setOpen] = useState(false);
  const { words, hotelName, alertCount, children, linkAs: Link = 'a' } = props;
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
        <Foot {...props} />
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
        {(props.show?.('alerts') ?? true) && (
          <Link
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
          </Link>
        )}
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
        <Foot {...props} onSelect={() => setOpen(false)} />
      </Layer>

      <main id="content" className="min-w-0 grow p-4 lg:p-6">
        {children}
      </main>
    </div>
  );
}
