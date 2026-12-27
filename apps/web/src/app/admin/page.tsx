import { redirect } from 'next/navigation';

// Alerts is the first screen after sign in (assumption, see docs/decisions).
export default function Page() {
  redirect('/admin/alerts');
}
