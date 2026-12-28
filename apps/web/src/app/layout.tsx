import { en } from '@rezervate/i18n';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { ScrollbarAutoHide } from './scrollbar.tsx';

export const metadata: Metadata = { title: en.appName };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ScrollbarAutoHide />
        {children}
      </body>
    </html>
  );
}
