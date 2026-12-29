// The frame of each guest page: the look of the hotel, and links to its texts and contact (3.1.1, 3.1.2, 7.5.15).
import { TEXT_KINDS } from '@rezervate/domain';
import { fill, type Language, messages } from '@rezervate/i18n';
import { GuestFrame } from '@rezervate/ui';
import type { ReactNode } from 'react';
import type { GuestHotel } from './load-hotel.ts';

interface Props {
  hotel: GuestHotel;
  language: Language;
  /** Set when the address of the page names the hotel. */
  slug?: string | undefined;
  /** Shown on every guest page while payment keys are test/sandbox keys (7.4.5). */
  paymentTestMode?: boolean | undefined;
  headerAction?: ReactNode;
  children: ReactNode;
}

const link = 'flex min-h-11 items-center font-semibold text-link';

export function GuestPage({ hotel, language, slug, paymentTestMode, headerAction, children }: Props) {
  const words = messages(language);
  const text = words.guest;
  const query = slug ? `?hotel=${encodeURIComponent(slug)}` : '';
  const phone = hotel.whatsapp?.replace('+', '');
  return (
    <div lang={language}>
      <GuestFrame
        look={{ color: hotel.brand_color ?? undefined, font: hotel.font ?? undefined }}
        logoSrc={hotel.logo_url ?? undefined}
        hotelName={hotel.name}
        hotelPlace={hotel.address}
        skipToContent={words.frame.skipToContent}
        headerAction={headerAction}
        footer={
          <div className="flex w-full flex-col gap-2">
            <span>{fill(text.times, { arrival: hotel.check_in_time, departure: hotel.check_out_time })}</span>
            <nav className="flex flex-wrap gap-x-4">
              <a href={`/${query}`} className={link}>
                {text.bookingPage}
              </a>
              {TEXT_KINDS.map((kind) => (
                <a key={kind} href={`/${kind}${query}`} className={link}>
                  {text[kind]}
                </a>
              ))}
              {phone && (
                <a href={`https://wa.me/${phone}`} className={link}>
                  WhatsApp {hotel.whatsapp}
                </a>
              )}
              {hotel.email && (
                <a href={`mailto:${hotel.email}`} className={`${link} break-all`}>
                  {hotel.email}
                </a>
              )}
            </nav>
          </div>
        }
      >
        {paymentTestMode && (
          <div
            role="status"
            className="mx-auto mb-4 max-w-4xl rounded-lg border border-outline bg-waiting-soft px-4 py-2 text-small font-semibold text-ink"
          >
            {text.testBanner}
          </div>
        )}
        {children}
      </GuestFrame>
    </div>
  );
}
