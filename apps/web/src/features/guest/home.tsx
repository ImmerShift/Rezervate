// The first page of a hotel. The booking search comes with build file 07.
import { en, messages } from '@rezervate/i18n';
import { loadHotel } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';

export async function GuestHome({ slug }: { slug?: string | undefined }) {
  const found = await loadHotel(slug);
  if (!found) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-2 p-6">
        <h1 className="text-title font-bold">{en.appName}</h1>
        <p className="text-muted">{en.startPageStatus}</p>
      </main>
    );
  }
  const { hotel, language } = found;
  const text = messages(language).guest;
  const phone = hotel.whatsapp?.replace('+', '');
  return (
    <GuestPage hotel={hotel} language={language} slug={slug}>
      <div className="mx-auto flex max-w-xl flex-col gap-4 py-8">
        <h1 className="text-title font-bold">{hotel.takes_bookings ? text.open : text.closed}</h1>
        {(phone || hotel.email) && (
          <section className="flex flex-col gap-2 rounded-lg border border-outline bg-surface p-4">
            <h2 className="text-large font-bold">{text.contactUs}</h2>
            {phone && (
              <a href={`https://wa.me/${phone}`} className="flex min-h-11 items-center font-semibold text-link">
                WhatsApp {hotel.whatsapp}
              </a>
            )}
            {hotel.email && (
              <a
                href={`mailto:${hotel.email}`}
                className="flex min-h-11 items-center break-all font-semibold text-link"
              >
                {hotel.email}
              </a>
            )}
          </section>
        )}
      </div>
    </GuestPage>
  );
}
