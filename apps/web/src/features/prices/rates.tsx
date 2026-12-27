'use client';

// Prices for dates (6.4): 3 views of the same prices.
import { can } from '@rezervate/domain';
import { messages, toLanguage } from '@rezervate/i18n';
import { Note, Tabs } from '@rezervate/ui';
import { useMe } from '../staff/staff-shell.tsx';
import { Grid } from './grid.tsx';
import { Seasons } from './seasons.tsx';
import { Weekdays } from './weekdays.tsx';

export function Rates() {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const text = words.prices;
  const mayChange = can(user.role, 'changeRooms');
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="text-title font-bold">{words.menuItems.rates}</h1>
      {!mayChange && <Note>{text.readOnly}</Note>}
      <Tabs
        label={words.menuItems.rates}
        tabs={[
          { key: 'calendar', title: text.tabs.calendar, content: <Grid mayChange={mayChange} /> },
          { key: 'seasons', title: text.tabs.seasons, content: <Seasons mayChange={mayChange} /> },
          { key: 'weekdays', title: text.tabs.weekdays, content: <Weekdays mayChange={mayChange} /> },
        ]}
      />
    </div>
  );
}
