// Reads the website of a hotel and suggests a look. It saves nothing. Not yet in the SRS.
import type { Pool } from '@rezervate/db';
import { SiteScanError, type scanWebsite } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { requireStaff } from '../staff/require-staff.ts';
import { takeTry } from '../staff/try-limit.ts';

const body = z.object({ url: z.string().trim().min(4).max(300) });
const answer = z.object({
  colors: z.array(z.string()),
  fonts: z.array(z.string()),
  font: z.string().nullable(),
  /** The PNG file as base64. */
  logo: z.string().nullable(),
});

const CODES = {
  unreadable: ERROR_CODES.siteUnreadable,
  parked: ERROR_CODES.siteParked,
  blocked: ERROR_CODES.siteBlocked,
};

interface Deps {
  pool: Pool;
  redis: Redis;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
  scan: typeof scanWebsite;
}

export function scanRoutes(server: FastifyInstance, { pool, redis, hotel, now, scan }: Deps) {
  const owner = [hotel, requireStaff(pool, 'manageStaff', now)];

  server.post('/admin/look/scan', { preHandler: owner }, async (request, reply) => {
    const { url } = body.parse(request.body);
    // Each scan makes this server call other servers, so a business gets 5 in 15 minutes.
    if (!(await takeTry(redis, `scan:${request.accountId}`))) {
      return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });
    }
    try {
      const look = await scan(url);
      return answer.parse({ ...look, logo: look.logo?.toString('base64') ?? null });
    } catch (error) {
      if (!(error instanceof SiteScanError)) throw error;
      return reply.code(422).send({ code: CODES[error.fault] });
    }
  });
}
