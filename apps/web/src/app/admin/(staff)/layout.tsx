import type { ReactNode } from 'react';
import { StaffShell } from '../../../features/staff/staff-shell.tsx';

export default function Layout({ children }: { children: ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
