import { en } from '@rezervate/i18n';
import Link from 'next/link';

// A wrong address says so and links to the start page.
export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-start gap-3 p-6">
      <h1 className="text-title font-bold">{en.staff.notFound}</h1>
      <Link href="/" className="inline-flex min-h-11 items-center text-link underline">
        {en.staff.toStart}
      </Link>
    </main>
  );
}
