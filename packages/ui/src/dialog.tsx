'use client';

import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Icon } from './icon.tsx';

interface LayerProps {
  open: boolean;
  onClose: () => void;
  closeText: string;
  title: string;
  children: ReactNode;
}

/**
 * The browser's own dialog element keeps the keyboard inside the layer, closes it with Esc
 * and returns the keyboard to the button that opened it.
 */
export function Layer({
  open,
  onClose,
  closeText,
  title,
  children,
  className,
  tone = 'light',
}: LayerProps & { className: string; tone?: 'light' | 'navy' }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const navy = tone === 'navy';
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // Esc asks the screen, so a changed form can ask first.
      onCancel={(event) => {
        // A closed file window of a field inside also sends "cancel".
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      className={`shadow-floating ${navy ? 'on-navy bg-navy text-white' : 'bg-surface text-ink'} ${className}`}
    >
      <div className="flex max-h-full flex-col gap-4 overflow-y-auto p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-section font-bold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeText}
            className={`inline-flex size-11 items-center justify-center rounded-md ${navy ? 'hover:bg-primary' : 'hover:bg-info-soft'}`}
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** A small question or form in the middle of the screen. */
export function Dialog(props: LayerProps) {
  return <Layer {...props} className="m-auto max-h-[90dvh] w-[min(28rem,calc(100%-2rem))] rounded-lg" />;
}

/** Details beside the page. On a phone it covers the screen. */
export function SidePanel(props: LayerProps) {
  return <Layer {...props} className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-md" />;
}
