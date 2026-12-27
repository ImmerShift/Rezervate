'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { Button } from './button.tsx';
import { Icon } from './icon.tsx';
import { NO_ANSWER_AFTER_MS, WAIT_SIGN_AFTER_MS, type WaitPhase } from './wait.ts';

export interface StateWords {
  loading: string;
  noAnswer: string;
  failed: string;
  tryAgain: string;
}

function useWaitPhase(): WaitPhase {
  const [phase, setPhase] = useState<WaitPhase>('quiet');
  useEffect(() => {
    const waiting = setTimeout(() => setPhase('waiting'), WAIT_SIGN_AFTER_MS);
    const noAnswer = setTimeout(() => setPhase('no-answer'), NO_ANSWER_AFTER_MS);
    return () => {
      clearTimeout(waiting);
      clearTimeout(noAnswer);
    };
  }, []);
  return phase;
}

function Box({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-outline bg-surface p-6 text-center">
      {children}
    </div>
  );
}

interface LoadingProps {
  words: StateWords;
  onRetry: () => void;
}

/** The wait sign in the place of the data (34.4.1), and "Try again" after 10 seconds (34.4.3). */
export function Loading({ words, onRetry }: LoadingProps) {
  const [attempt, setAttempt] = useState(0);
  // A new key starts the 2 timers again, so "Try again" shows the wait sign, not the old message.
  const retry = () => {
    setAttempt(attempt + 1);
    onRetry();
  };
  return <Wait key={attempt} words={words} onRetry={retry} />;
}

function Wait({ words, onRetry }: LoadingProps) {
  const phase = useWaitPhase();
  if (phase === 'no-answer') return <Failed message={words.noAnswer} words={words} onRetry={onRetry} />;
  return (
    <div role="status" className="min-h-32">
      {phase === 'waiting' && (
        <Box>
          <Icon name="busy" className="size-6 animate-spin text-link" />
          <p className="text-muted">{words.loading}</p>
        </Box>
      )}
    </div>
  );
}

/** A failed load shows a message and "Try again". It never shows old amounts (34.4.4). */
export function Failed({ message, words, onRetry }: { message?: string; words: StateWords; onRetry: () => void }) {
  return (
    <Box>
      <p role="alert" className="flex items-center gap-2 font-semibold text-error">
        <Icon name="error" />
        {message ?? words.failed}
      </p>
      <Button onClick={onRetry}>{words.tryAgain}</Button>
    </Box>
  );
}

/** A list without rows says that it has none, and shows the next action (34.4.5). */
export function Empty({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <Box>
      <p className="text-muted">{message}</p>
      {action}
    </Box>
  );
}
