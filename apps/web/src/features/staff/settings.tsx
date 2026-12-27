'use client';

// The settings of the business and its hotels (7.2 to 7.5).
import { can } from '@rezervate/domain';
import { messages, toLanguage } from '@rezervate/i18n';
import { Tabs } from '@rezervate/ui';
import { HotelTab } from './hotel-tab.tsx';
import { LookTab } from './look-tab.tsx';
import { MoneyTab } from './money-tab.tsx';
import { useMe } from './staff-shell.tsx';

export function Settings({ start }: { start?: string | undefined }) {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const title = <h1 className="text-title font-bold">{words.menuItems.settings}</h1>;
  if (!can(user.role, 'seeSetup')) {
    return (
      <div className="flex flex-col gap-4">
        {title}
        <p className="text-muted">{words.staff.noAccess}</p>
      </div>
    );
  }
  const tabs = [{ key: 'hotel', title: words.settings.hotel, content: <HotelTab /> }];
  // Only an owner sees and changes the money and the look.
  if (can(user.role, 'manageStaff')) {
    tabs.push(
      { key: 'money', title: words.settings.money, content: <MoneyTab /> },
      { key: 'look', title: words.settings.look, content: <LookTab /> },
    );
  }
  return (
    <div className="flex max-w-2xl min-w-0 flex-col gap-4">
      {title}
      <Tabs
        label={words.settings.sections}
        tabs={tabs}
        start={tabs.some(({ key }) => key === start) ? start : undefined}
      />
    </div>
  );
}
