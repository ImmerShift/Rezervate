// A change that a route refuses inside its transaction. The route sends it after the transaction ends.
import { ERROR_CODES } from '@rezervate/shared';
import type { FastifyReply } from 'fastify';
import { isDuplicate } from '../hotel/shared.ts';

export interface Refusal {
  status: number;
  /** `details` names the fields or the first date that is in use. */
  body: { code: string; details?: { fields?: string[]; date?: string } };
}

export const refuse = (status: number, code: string, details?: Refusal['body']['details']): Refusal => ({
  status,
  body: { code, ...(details ? { details } : {}) },
});
export const notFound = () => refuse(404, ERROR_CODES.notFound);
export const versionConflict = () => refuse(409, ERROR_CODES.versionConflict);

/** The only unique rule that a person can break with these forms is the code (6.2.5). */
export const codeTaken = (error: unknown): Refusal => {
  if (!isDuplicate(error)) throw error;
  return refuse(409, ERROR_CODES.codeInUse, { fields: ['code'] });
};

export const send = (reply: FastifyReply, result: object, made = 200) =>
  'status' in result
    ? reply.code((result as Refusal).status).send((result as Refusal).body)
    : reply.code(made).send(result);
