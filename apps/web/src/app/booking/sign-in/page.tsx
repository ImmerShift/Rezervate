import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuestSignInPage } from '../../../features/guest/guest-sign-in-page.tsx';
import { loadHotel } from '../../../features/guest/load-hotel.ts';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const one = (params: Record<string, string | string[] | undefined>, key: string) => {
  const value = params[key];
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const found = await loadHotel(one(params, 'hotel') || undefined);
  return {
    ...(found ? { title: found.hotel.name } : {}),
    robots: { index: false, follow: false },
  };
}

export default async function Page({ searchParams }: Props) {
  const params = await searchParams;
  const slug = one(params, 'hotel') || undefined;
  const found = await loadHotel(slug);
  if (!found) notFound();
  return <GuestSignInPage data={found.data} initialLanguage={found.language} slug={slug} />;
}
