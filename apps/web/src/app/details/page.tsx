import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuestDetailsPage } from '../../features/guest/details-page.tsx';
import { loadHotel } from '../../features/guest/load-hotel.ts';

interface Props {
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

export default async function Page({ searchParams }: Props) {
  const params = await searchParams;
  const slug = slugOf(params);
  const found = await loadHotel(slug);
  if (!found?.hotel.takes_bookings) notFound();
  return <GuestDetailsPage data={found.data} initialLanguage={found.language} params={params} slug={slug} />;
}
