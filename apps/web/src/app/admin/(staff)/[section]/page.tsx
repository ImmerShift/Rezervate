import { notFound } from 'next/navigation';
import { pageAt } from '../../../../features/staff/menu-pages.ts';
import { Section } from '../../../../features/staff/section.tsx';

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const page = pageAt((await params).section);
  if (!page) notFound();
  return <Section page={page} />;
}
