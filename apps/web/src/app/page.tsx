import { GuestHome } from '../features/guest/home.tsx';

export default async function Page({ searchParams }: { searchParams: Promise<{ hotel?: string }> }) {
  // A business with 2 or more hotels names the hotel here (request A01).
  return <GuestHome slug={(await searchParams).hotel} />;
}
