import { ERROR_CODES } from '@rezervate/shared';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyServerOptions } from 'fastify';
import * as z from 'zod';

const healthBody = z.object({ status: z.enum(['ok', 'down']), version: z.string() });

export interface ServerOptions {
  version: string;
  /** Each check fails when its part does not answer. */
  checks: readonly (() => Promise<unknown>)[];
  /** The health address must answer within 2 seconds (25.5.5). */
  checkTimeoutMs?: number;
  logger?: FastifyServerOptions['logger'];
}

function withTimeout(check: () => Promise<unknown>, ms: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No answer in ${ms} ms`)), ms);
    check()
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}

export function buildServer({
  version,
  checks,
  checkTimeoutMs = 1500,
  logger = false,
}: ServerOptions): FastifyInstance {
  const server = Fastify({ logger });

  // An error message can hold query values, such as guest data. The caller and the log never get it.
  server.setErrorHandler((error: FastifyError, request, reply) => {
    const status = error.statusCode && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
    const where = error.stack?.split('\n').filter((line) => line.trimStart().startsWith('at '));
    request.log.error({ errorName: error.name, errorCode: error.code, where }, 'request failed');
    return reply.code(status).send({ code: status === 500 ? ERROR_CODES.internal : ERROR_CODES.validationFailed });
  });

  // W01 GET /health. Anyone can call it, so it does not say which part is down.
  server.get('/health', async (request, reply) => {
    const results = await Promise.allSettled(checks.map((check) => withTimeout(check, checkTimeoutMs)));
    const failures = results.filter((result) => result.status === 'rejected');
    for (const failure of failures) request.log.error({ err: failure.reason }, 'health check failed');

    const status = failures.length === 0 ? 'ok' : 'down';
    return reply
      .code(status === 'ok' ? 200 : 503)
      .header('cache-control', 'no-store')
      .send(healthBody.parse({ status, version }));
  });

  return server;
}
