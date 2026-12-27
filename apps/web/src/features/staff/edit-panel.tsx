'use client';

// The side panel of a form. It asks before it closes over typed changes (6.1.6).
import { messages, toLanguage } from '@rezervate/i18n';
import { Button, Dialog, SidePanel } from '@rezervate/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { useMe } from './staff-shell.tsx';

export function EditPanel({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const words = messages(toLanguage(useMe().user.locale));
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  // A new or a closed form starts clean. A save closes the panel.
  if (!open && dirty) setDirty(false);

  // The browser asks when the person closes or reloads the page.
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty]);

  function leave() {
    setAsking(false);
    setDirty(false);
    onClose();
  }

  return (
    <>
      <SidePanel
        open={open}
        onClose={() => (dirty ? setAsking(true) : leave())}
        closeText={words.frame.close}
        title={title}
      >
        {open && (
          // A button that changes the form, such as "Add step", has `data-changes`. A key press clicks it too.
          // biome-ignore lint/a11y/useKeyWithClickEvents: the buttons inside take the keys
          // biome-ignore lint/a11y/noStaticElementInteractions: it only listens to its children
          <div
            onChange={() => setDirty(true)}
            onClick={(event) => (event.target as Element).closest('[data-changes]') && setDirty(true)}
          >
            {children}
          </div>
        )}
      </SidePanel>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        closeText={words.frame.close}
        title={words.rooms.leaveTitle}
      >
        <p>{words.rooms.leaveText}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setAsking(false)}>{words.rooms.stay}</Button>
          <Button kind="danger" onClick={leave}>
            {words.rooms.leave}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
