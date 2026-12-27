import { toLanguage } from '@rezervate/i18n';
import { onlyInDevelopment } from '../../../features/review/dev-only.ts';
import { StaffPreview } from '../../../features/review/staff-preview.tsx';

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  onlyInDevelopment();
  const { lang } = await searchParams;
  return <StaffPreview language={toLanguage(lang)} />;
}
