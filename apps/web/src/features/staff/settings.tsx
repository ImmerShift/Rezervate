'use client';

// The settings of the business and its hotels (7.2 to 7.5).
import { can } from '@rezervate/domain';
import { messages, toLanguage } from '@rezervate/i18n';
import { Tabs } from '@rezervate/ui';
import { DataTab } from './data-tab.tsx';
import { HotelTab } from './hotel-tab.tsx';
import { LookTab } from './look-tab.tsx';
import { MessagesTab } from './messages-tab.tsx';
import { MoneyTab } from './money-tab.tsx';
import { PaymentTab } from './payment-tab.tsx';
import { useMe } from './staff-shell.tsx';
import { WebTab } from './web-tab.tsx';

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
  const tabs = [
    { key: 'hotel', title: words.settings.hotel, content: <HotelTab /> },
    { key: 'messages', title: words.settings.messages, content: <MessagesTab /> },
  ];
  // Only an owner sees and changes the money, the look, the web address and the guest data.
  if (can(user.role, 'manageStaff')) {
    tabs.push(
      { key: 'money', title: words.settings.money, content: <MoneyTab /> },
      { key: 'payment', title: words.settings.payment, content: <PaymentTab /> },
      { key: 'look', title: words.settings.look, content: <LookTab /> },
      { key: 'web', title: words.settings.web, content: <WebTab /> },
      { key: 'data', title: words.settings.data, content: <DataTab /> },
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
