// The frame of each page before a person is inside: the logo and 1 card.
import { Card } from '@rezervate/ui';
import type { ReactNode } from 'react';

export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-navy p-4">
      {/* The approved logo file is for a dark background. */}
      {/* biome-ignore lint/performance/noImgElement: a small SVG needs no resize. */}
      <img src="/brand/rezervate-horizontal.svg" alt="Rezervate" width={182} height={28} />
      <div className="w-full max-w-sm">
        <Card>{children}</Card>
      </div>
    </main>
  );
}
