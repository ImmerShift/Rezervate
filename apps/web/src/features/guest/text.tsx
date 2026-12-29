// The booking terms, refund policy or privacy notice of a hotel.
import type { TextKind } from '@rezervate/domain';
import { messages } from '@rezervate/i18n';
import { notFound } from 'next/navigation';
import { loadHotel, loadText } from './load-hotel.ts';
import { GuestPage } from './page-frame.tsx';

export async function GuestText({ kind, slug }: { kind: TextKind; slug?: string | undefined }) {
  const found = await loadHotel(slug);
  const shown = found && (await loadText(kind, found.language, slug));
  if (!found || !shown) notFound();
  const { data, hotel, language } = found;
  return (
    <GuestPage hotel={hotel} language={language} slug={slug} paymentTestMode={data.payment_test_mode}>
      <article className="mx-auto flex max-w-xl flex-col gap-4 py-8">
        <h1 className="text-title font-bold">{messages(language).guest[kind]}</h1>
        {/* The text is plain text. React escapes it, and the line breaks of the owner stay. */}
        <p className="whitespace-pre-line break-words">{shown.body}</p>
      </article>
    </GuestPage>
  );
}
