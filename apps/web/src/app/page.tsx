import { en } from '@rezervate/i18n';

// A plain start page until the first real screens exist.
export default function StartPage() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-2 p-6">
      <h1 className="text-title font-bold">{en.appName}</h1>
      <p className="text-muted">{en.startPageStatus}</p>
    </main>
  );
}
