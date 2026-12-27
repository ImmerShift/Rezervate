import type { ReactNode } from 'react';

interface CardProps {
  title?: string;
  /** 2 directly under the page title, 3 inside a section that has its own title. */
  level?: 2 | 3;
  action?: ReactNode;
  children: ReactNode;
}

export function Card({ title, level = 2, action, children }: CardProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-outline bg-surface p-4">
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading className="text-large font-bold">{title}</Heading>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** A short note inside a page. It is not a status. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-md bg-info-soft p-3 text-body text-muted">{children}</p>;
}
