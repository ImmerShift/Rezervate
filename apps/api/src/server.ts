import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createLocalFileStore } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyRequest,
  type FastifyServerOptions,
} from 'fastify';
import * as z from 'zod';
import { publicRoutes } from './hotel/public-routes.ts';
import { type StaffOptions, staffRoutes } from './staff/routes.ts';

const healthBody = z.object({ status: z.enum(['ok', 'down']), version: z.string() });

/** 4.1.8 (T-71): Strips private booking tokens from URLs before they ever touch logs. */
export function redactBookingTokensInUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) return rawUrl;
  return rawUrl
    .replace(/(\/public\/bookings\/)([^/?#]+)/gi, '$1[REDACTED]')
    .replace(/([?&]token=)([^&#]+)/gi, '$1[REDACTED]');
}

function buildSafeLogger(logger: FastifyServerOptions['logger']): FastifyServerOptions['logger'] {
  if (!logger) return false;
  const reqSerializer = (request: FastifyRequest) => ({
    method: request.method,
    url: redactBookingTokensInUrl(request.url),
    hostname: request.hostname,
    remoteAddress: request.ip,
  });
  if (logger === true) return { serializers: { req: reqSerializer } };
  if (typeof logger === 'object') {
    const existing = (logger as { serializers?: Record<string, unknown> }).serializers ?? {};
    return { ...logger, serializers: { ...existing, req: reqSerializer } } as FastifyServerOptions['logger'];
  }
  return logger;
}

export interface ServerOptions {
  version: string;
  /** Each check fails when its part does not answer. */
  checks: readonly (() => Promise<unknown>)[];
  /** The health address must answer within 2 seconds (25.5.5). */
  checkTimeoutMs?: number;
  logger?: FastifyServerOptions['logger'];
  /** The staff requests. A test of the health address leaves them out. */
  staff?: StaffOptions;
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
  staff,
}: ServerOptions): FastifyInstance {
  // The website runs on the same computer and passes on the address that the person typed.
  const server = Fastify({ logger: buildSafeLogger(logger), trustProxy: 'loopback', genReqId: () => randomUUID() });

  // An error message can hold query values, such as guest data. The caller and the log never get it.
  server.setErrorHandler((error: FastifyError, request, reply) => {
    const given = error.name === 'ZodError' ? 400 : error.statusCode;
    const status = given && given >= 400 && given < 500 ? given : 500;
    const where = error.stack?.split('\n').filter((line) => line.trimStart().startsWith('at '));
    request.log.error({ errorName: error.name, errorCode: error.code, where }, 'request failed');
    // A system fault shows its request number, so the team can find it in the log.
    if (status === 500) return reply.code(500).send({ code: ERROR_CODES.internal, request_id: request.id });
    return reply.code(status).send({ code: ERROR_CODES.validationFailed });
  });

  if (staff) {
    const shared = {
      ...staff,
      now: staff.now ?? (() => new Date()),
      files: staff.files ?? createLocalFileStore(path.join(tmpdir(), 'rezervate-test-files')),
    };
    server.register(staffRoutes, shared);
    server.register(async (guests) => publicRoutes(guests, shared));
  }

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
