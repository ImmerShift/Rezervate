// The first page of a hotel: guest search when live (3.1), or hotel contact when closed (7.1.8).
import { en, messages } from '@rezervate/i18n';
import { loadHotel } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';
import { GuestSearchPage } from './search-page.tsx';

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
  const { data, hotel, language } = found;
  if (hotel.takes_bookings) {
    return <GuestSearchPage data={data} initialLanguage={language} slug={slug} />;
  }
  const text = messages(language).guest;
  const phone = hotel.whatsapp?.replace('+', '');
  return (
    <GuestPage hotel={hotel} language={language} slug={slug} paymentTestMode={data.payment_test_mode}>
      <div className="mx-auto flex max-w-xl flex-col gap-4 py-8">
        <h1 className="text-title font-bold">{text.closed}</h1>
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
