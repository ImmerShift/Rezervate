// The picture of a person, or the first letters of the name when there is no picture.
// The name is always next to it, so a screen reader does not need to hear it twice.

const SIZES = { small: 'size-8 text-small', medium: 'size-10 text-body', large: 'size-24 text-title' };

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase())
    .join('');

export function Avatar({
  name,
  src,
  size = 'medium',
}: {
  name: string;
  src?: string | null;
  size?: keyof typeof SIZES;
}) {
  const shape = `shrink-0 rounded-full ${SIZES[size]}`;
  return src ? (
    <img src={src} alt="" className={`${shape} object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${shape} flex items-center justify-center bg-light-blue font-bold text-navy`}>
      {initials(name)}
    </span>
  );
}
