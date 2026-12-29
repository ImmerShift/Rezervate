import * as z from 'zod';

/** A setting that is missing or wrong stops the program. The message names it and never shows a value. */
export class SettingsError extends Error {
  readonly names: readonly string[];

  constructor(problems: readonly { name: string; problem: 'is missing' | 'is wrong' }[]) {
    const list = problems.map(({ name, problem }) => `  ${name} ${problem}`).join('\n');
    super(`The program cannot start. Set these values in the file .env (see .env.example):\n${list}`);
    this.name = 'SettingsError';
    this.names = problems.map(({ name }) => name);
  }
}

export function readSettings<S extends z.ZodRawShape>(
  shape: S,
  env: Record<string, string | undefined> = process.env,
): z.infer<z.ZodObject<S>> {
  // An empty value in .env means "not set".
  const given = Object.fromEntries(Object.keys(shape).map((name) => [name, env[name] || undefined]));
  const result = z.object(shape).safeParse(given);
  if (result.success) return result.data;

  const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
  throw new SettingsError(
    names.map((name) => ({ name, problem: given[name] === undefined ? 'is missing' : 'is wrong' })),
  );
}

export const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });
export const redisUrl = z.url({ protocol: /^rediss?$/ });
export const port = z.coerce.number().int().min(1).max(65535);
export const requiredText = z.string().min(1);
export const optionalText = z.string().optional();
