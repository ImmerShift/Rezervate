'use client';

// A menu page that a later build file fills.
import { messages, toLanguage } from '@rezervate/i18n';
import { Empty, type MenuKey, STAFF_MENU } from '@rezervate/ui';
import { mayOpen } from './menu-pages.ts';
import { useMe } from './staff-shell.tsx';

export function Section({ page }: { page: MenuKey }) {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const allowed = mayOpen(user.role, page);
  const none = !STAFF_MENU.some((group) => group.items.some((key) => mayOpen(user.role, key)));
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-title font-bold">{words.menuItems[page]}</h1>
      <Empty message={none ? words.staff.noPages : allowed ? words.staff.notBuilt : words.staff.noAccess} />
    </div>
  );
}
