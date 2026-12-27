import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from './icon.tsx';
import type { IconName } from './icons/paths.ts';

export type ButtonKind = 'main' | 'second' | 'danger';

const KINDS: Record<ButtonKind, string> = {
  main: 'bg-action text-on-action border-link hover:brightness-95 active:brightness-90',
  second: 'bg-surface text-link border-outline hover:bg-info-soft active:bg-info-soft',
  danger: 'bg-error text-white border-error hover:brightness-95 active:brightness-90',
};

export const buttonClass = (kind: ButtonKind) =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 text-body sm:px-4 font-semibold transition-[filter,background-color] duration-120 ease-out disabled:cursor-not-allowed disabled:opacity-60 ${KINDS[kind]}`;

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  kind?: ButtonKind;
  icon?: IconName;
  /** While a save runs, the button shows this text and does not send a second time (34.4.2). */
  busy?: boolean;
  busyText?: string;
  children: ReactNode;
}

export function Button({ kind = 'second', icon, busy = false, busyText, children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} disabled={busy || rest.disabled} aria-busy={busy} className={buttonClass(kind)}>
      {busy ? (
        <Icon name="busy" className="size-4.5 animate-spin" />
      ) : (
        icon && <Icon name={icon} className="size-4.5" />
      )}
      {busy && busyText ? busyText : children}
    </button>
  );
}
