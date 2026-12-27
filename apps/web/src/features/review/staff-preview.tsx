'use client';

import { fill, type Language, messages } from '@rezervate/i18n';
import { Button, StaffFrame, Tabs, TextField } from '@rezervate/ui';
import { BookingTable } from './booking-table.tsx';
import { HOTEL } from './sample.ts';

export function StaffPreview({ language }: { language: Language }) {
  const all = messages(language);
  const words = all.review;
  return (
    <div lang={language}>
      <StaffFrame
        words={{
          ...all.frame,
          openAlerts: (count) => fill(all.frame.openAlerts, { count }),
          groups: all.menuGroups,
          items: all.menuItems,
        }}
        current="bookings"
        hotelName={HOTEL.name}
        userLine={words.owner}
        logoSrc="/brand/rezervate-horizontal.svg"
        alertCount={2}
        hrefFor={(key) => `#${key}`}
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-title font-bold">{words.bookings}</h1>
              <p className="text-muted">{fill(words.bookingsFor, { hotel: HOTEL.name })}</p>
            </div>
            <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
              <div className="min-w-0 grow sm:w-72 sm:grow-0">
                <TextField label={words.searchBooking} placeholder={words.searchBooking} type="search" hideLabel />
              </div>
              <Button kind="main" icon="add">
                {words.addButton}
              </Button>
            </div>
          </div>
          <Tabs
            label={words.bookings}
            tabs={[
              { key: 'all', title: `${words.all} (5)`, content: <BookingTable words={words} /> },
              { key: 'arrivals', title: `${words.arrivals} (0)`, content: <p>{words.emptyText}</p> },
            ]}
          />
        </div>
      </StaffFrame>
    </div>
  );
}
