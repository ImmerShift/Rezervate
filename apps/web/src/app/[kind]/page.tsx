import { TEXT_KINDS, type TextKind } from '@rezervate/domain';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadHotel } from '../../features/guest/load-hotel.ts';
import { GuestText } from '../../features/guest/text.tsx';

interface Props {
  params: Promise<{ kind: string }>;
  searchParams: Promise<{ hotel?: string }>;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const found = await loadHotel((await searchParams).hotel);
  return found ? { title: found.hotel.name } : {};
}

/** /terms, /refund and /privacy (7.5.15). Each other name is not a page. */
export default async function Page({ params, searchParams }: Props) {
  const { kind } = await params;
  if (!(TEXT_KINDS as readonly string[]).includes(kind)) notFound();
  return <GuestText kind={kind as TextKind} slug={(await searchParams).hotel} />;
}
