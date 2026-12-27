'use client';

import { type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, useId } from 'react';
import { Icon } from './icon.tsx';

interface FieldParts {
  label: string;
  hint?: string | undefined;
  /** Says how to fix the value. It shows under the field. */
  error?: string | undefined;
  /** For a search box. The label stays for screen readers. */
  hideLabel?: boolean | undefined;
}

const control = (error?: string) =>
  `min-h-11 w-full rounded-md border bg-surface px-3 text-body text-ink pointer-coarse:text-large placeholder:text-muted ${error ? 'border-error' : 'border-muted'}`;

function Frame({ id, label, hint, error, hideLabel, children }: FieldParts & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-small font-semibold'}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-note`} className="text-small text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-note`} className="flex items-start gap-1 text-small font-semibold text-error">
          <Icon name="error" className="size-4" />
          {error}
        </p>
      )}
    </div>
  );
}

const describe = (id: string, { hint, error }: FieldParts) => ({
  'aria-describedby': hint || error ? `${id}-note` : undefined,
  'aria-invalid': error ? true : undefined,
});

export function TextField({
  label,
  hint,
  error,
  hideLabel,
  ...rest
}: FieldParts & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Frame id={id} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <input {...rest} id={id} {...describe(id, { label, hint, error })} className={control(error)} />
    </Frame>
  );
}

export function SelectField({
  label,
  hint,
  error,
  children,
  ...rest
}: FieldParts & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Frame id={id} label={label} hint={hint} error={error}>
      <select {...rest} id={id} {...describe(id, { label, hint, error })} className={control(error)}>
        {children}
      </select>
    </Frame>
  );
}
