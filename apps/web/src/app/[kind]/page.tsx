import { TEXT_KINDS, type TextKind } from '@rezervate/domain';
import { notFound } from 'next/navigation';
import { GuestText } from '../../features/guest/text.tsx';

interface Props {
  params: Promise<{ kind: string }>;
  searchParams: Promise<{ hotel?: string }>;
}

/** /terms, /refund and /privacy (7.5.15). Each other name is not a page. */
export default async function Page({ params, searchParams }: Props) {
  const { kind } = await params;
  if (!(TEXT_KINDS as readonly string[]).includes(kind)) notFound();
  return <GuestText kind={kind as TextKind} slug={(await searchParams).hotel} />;
}
