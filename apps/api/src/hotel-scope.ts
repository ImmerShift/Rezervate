import { findAccountByHost, type Pool } from '@rezervate/db';
import { ERROR_CODES } from '@rezervate/shared';
import type { preHandlerAsyncHookHandler } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by requireHotel. Read it from here, never from the body, the query or a header of the request. */
    accountId?: number;
  }
}

/** Put this on each public route of a hotel. It finds the business from the web address (24.2.2). */
export function requireHotel(pool: Pool, baseDomain: string): preHandlerAsyncHookHandler {
  return async (request, reply) => {
    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });
    request.accountId = accountId;
  };
}
