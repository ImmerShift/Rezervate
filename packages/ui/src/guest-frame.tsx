import type { CSSProperties, ReactNode } from 'react';
import { type HotelLook, hotelLookVariables } from './theme.ts';

interface GuestFrameProps {
  look: HotelLook;
  hotelName: string;
  /** Town and country, or a short line under the name. */
  hotelPlace: string;
  /** The hotel's own logo. Without a logo, the first letters of the name show. */
  logoSrc?: string | undefined;
  skipToContent: string;
  headerAction?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

/** Every guest page. It shows the hotel's brand and never the Rezervate name (3.1.2). */
export function GuestFrame(props: GuestFrameProps) {
  const { look, hotelName, hotelPlace, logoSrc, skipToContent, headerAction, footer, children } = props;
  return (
    <div style={hotelLookVariables(look) as CSSProperties} className="flex min-h-dvh flex-col font-sans text-large">
      <a href="#content" className="sr-only text-link focus:not-sr-only focus:p-3">
        {skipToContent}
      </a>
      <header className="border-b border-outline bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-36 flex-1 items-center gap-2">
            {logoSrc ? (
              <img src={logoSrc} alt="" className="size-10 rounded-md object-contain" />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-md bg-action font-bold text-on-action"
              >
                {initials(hotelName)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-bold">{hotelName}</p>
              <p className="truncate text-small text-muted">{hotelPlace}</p>
            </div>
          </div>
          {headerAction}
        </div>
      </header>
      <main id="content" className="mx-auto w-full max-w-6xl grow p-4">
        {children}
      </main>
      <footer className="border-t border-outline bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 p-4 text-small text-muted">{footer}</div>
      </footer>
    </div>
  );
}
