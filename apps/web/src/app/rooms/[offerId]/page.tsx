import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadHotel } from '../../../features/guest/load-hotel.ts';
import { GuestRoomDetail } from '../../../features/guest/room-detail.tsx';

interface Props {
  params: Promise<{ offerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const slugOf = (params: Record<string, string | string[] | undefined>) => {
  const value = params.hotel;
  return Array.isArray(value) ? value[0] : value;
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const found = await loadHotel(slugOf(await searchParams));
  return found ? { title: found.hotel.name } : {};
}

export default async function Page({ params, searchParams }: Props) {
  const [{ offerId }, query] = await Promise.all([params, searchParams]);
  let decodedOfferId: string;
  try {
    decodedOfferId = decodeURIComponent(offerId);
  } catch {
    notFound();
  }
  if (!/^(type|room):[1-9]\d*$/.test(decodedOfferId)) notFound();
  const slug = slugOf(query);
  const found = await loadHotel(slug);
  if (!found?.hotel.takes_bookings) notFound();
  return (
    <GuestRoomDetail
      offerId={decodedOfferId}
      data={found.data}
      initialLanguage={found.language}
      params={query}
      slug={slug}
    />
  );
}
