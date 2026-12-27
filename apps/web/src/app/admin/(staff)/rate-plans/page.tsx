import { RatePlans } from '../../../../features/plans/rate-plans.tsx';

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  return <RatePlans start={(await searchParams).tab} />;
}
