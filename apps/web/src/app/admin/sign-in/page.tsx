import { messages } from '@rezervate/i18n';
import type { Metadata } from 'next';
import { SignIn } from '../../../features/staff/sign-in.tsx';

export const metadata: Metadata = { title: messages('en').staff.signInTitle };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <SignIn next={next} />;
}
