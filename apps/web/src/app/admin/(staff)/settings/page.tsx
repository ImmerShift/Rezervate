import { Settings } from '../../../../features/staff/settings.tsx';

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  return <Settings start={(await searchParams).tab} />;
}
