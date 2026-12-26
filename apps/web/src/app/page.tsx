import { en } from '@rezervate/i18n';

// A plain page until A.4 adds the look from the Stitch design.
export default function StartPage() {
  return (
    <main>
      <h1>{en.appName}</h1>
      <p>{en.startPageStatus}</p>
    </main>
  );
}
