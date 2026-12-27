import { messages } from '@rezervate/i18n';
import type { Metadata } from 'next';
import { ForgotPassword } from '../../../features/staff/forgot-password.tsx';

export const metadata: Metadata = { title: messages('en').staff.forgotTitle };

export default function Page() {
  return <ForgotPassword />;
}
