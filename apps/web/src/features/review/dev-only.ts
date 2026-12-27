import { notFound } from 'next/navigation';

/** The review pages show made-up data. A live server answers "not found". */
export function onlyInDevelopment(): void {
  if (process.env.NODE_ENV === 'production') notFound();
}
