import { messages } from '@rezervate/i18n';
import type { Metadata } from 'next';
import { SetPassword } from '../../../features/staff/set-password.tsx';

export const metadata: Metadata = { title: messages('en').staff.setTitle };

export default function Page() {
  return <SetPassword />;
}
