import { toLanguage } from '@rezervate/i18n';
import { StopMarketingPage } from '../../../../features/guest/stop-marketing-page.tsx';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const { lang } = await searchParams;
  return <StopMarketingPage token={token} language={toLanguage(lang)} />;
}
