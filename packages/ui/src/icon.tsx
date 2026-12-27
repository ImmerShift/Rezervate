import { ICON_PATHS, type IconName } from './icons/paths.ts';

/** An icon is decoration. The text beside it, or the label of its button, carries the meaning. */
export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
