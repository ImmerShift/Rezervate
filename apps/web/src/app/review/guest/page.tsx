import { toLanguage } from '@rezervate/i18n';
import { onlyInDevelopment } from '../../../features/review/dev-only.ts';
import { GuestPreview } from '../../../features/review/guest-preview.tsx';

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string; color?: string }> }) {
  onlyInDevelopment();
  const { lang, color } = await searchParams;
  return <GuestPreview language={toLanguage(lang)} startColor={color ? `#${color}` : undefined} />;
}
