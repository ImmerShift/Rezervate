'use client';

// The first screen after sign in: the first menu page that the role may open, or My account.
import { STAFF_MENU } from '@rezervate/ui';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { hrefFor, mayOpen } from './menu-pages.ts';
import { useMe } from './staff-shell.tsx';

export function Start() {
  const { user } = useMe();
  const router = useRouter();
  useEffect(() => {
    const first = STAFF_MENU.flatMap((group) => group.items).find((key) => mayOpen(user.role, key));
    // A role with no pages yet starts at the own account.
    router.replace(first ? hrefFor(first) : '/admin/account');
  }, [user.role, router]);
  return null;
}
