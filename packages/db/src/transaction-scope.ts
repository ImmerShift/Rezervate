import { AsyncLocalStorage } from 'node:async_hooks';

const open = new AsyncLocalStorage<true>();

export function inTransaction<T>(work: () => Promise<T>): Promise<T> {
  if (open.getStore()) throw new Error('A transaction is already open. Pass it on, do not open a second one.');
  return open.run(true, work);
}

/** Call this before each call to another company (25.1.3). */
export function assertNoOpenTransaction(what: string): void {
  if (open.getStore()) {
    throw new Error(`${what} was called while a database transaction is open (requirement 25.1.3).`);
  }
}

// The standard fetch is guarded too, so a direct call or a library cannot skip the check.
const standardFetch = globalThis.fetch;
globalThis.fetch = async (...args: Parameters<typeof standardFetch>) => {
  assertNoOpenTransaction('fetch');
  return standardFetch(...args);
};
