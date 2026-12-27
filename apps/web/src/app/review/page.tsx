import { toLanguage } from '@rezervate/i18n';
import { onlyInDevelopment } from '../../features/review/dev-only.ts';
import { PartsPage } from '../../features/review/parts-page.tsx';

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  onlyInDevelopment();
  const { lang } = await searchParams;
  return <PartsPage language={toLanguage(lang)} />;
}
