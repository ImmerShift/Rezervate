// Gets an outside skill collection at the commit that sources.json names.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const sources = JSON.parse(readFileSync(new URL('./sources.json', import.meta.url), 'utf8'));
export const cacheDir = join(homedir(), '.cache', 'rezervate-skills');

function git(dir, ...args) {
  const env = { ...process.env, GIT_LFS_SKIP_SMUDGE: '1' };
  return execFileSync('git', args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
}

export function fetchAt(dir, { repo, commit }) {
  if (!existsSync(join(dir, '.git'))) {
    mkdirSync(dir, { recursive: true });
    git(dir, 'init', '-q');
    git(dir, 'remote', 'add', 'origin', repo);
  }
  let head = '';
  try {
    head = git(dir, 'rev-parse', 'HEAD');
  } catch {
    // A new folder has no commit yet.
  }
  if (head !== commit) {
    git(dir, 'fetch', '-q', '--depth', '1', 'origin', commit);
    git(dir, 'checkout', '-q', '--detach', commit);
  }
  return dir;
}
