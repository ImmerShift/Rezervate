import type { Metadata } from 'next';
import { GuestHome } from '../features/guest/home.tsx';
import { loadHotel } from '../features/guest/load-hotel.ts';

interface Props {
  searchParams: Promise<{ hotel?: string }>;
}

/** 3.1.2: guest booking pages show the hotel name in the tab title, never the Rezervate name. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const found = await loadHotel((await searchParams).hotel);
  return found ? { title: found.hotel.name } : {};
}

export default async function Page({ searchParams }: Props) {
  // A business with 2 or more hotels names the hotel here (request A01).
  return <GuestHome slug={(await searchParams).hotel} />;
}
