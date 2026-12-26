// When a screen shows that it waits (34.4.1 and 34.4.3).

/** Data that arrives sooner than this shows no wait sign. */
export const WAIT_SIGN_AFTER_MS = 300;
/** After this time without an answer, the screen says so and offers "Try again". */
export const NO_ANSWER_AFTER_MS = 10_000;

export type WaitPhase = 'quiet' | 'waiting' | 'no-answer';

export function waitPhase(elapsedMs: number): WaitPhase {
  if (elapsedMs >= NO_ANSWER_AFTER_MS) return 'no-answer';
  return elapsedMs > WAIT_SIGN_AFTER_MS ? 'waiting' : 'quiet';
}
