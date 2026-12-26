// Fails when a tracked or new text file has a long dash. Original handover files are skipped.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter((f) => f && !f.startsWith('docs/handover/') && f !== 'pnpm-lock.yaml')
  .filter((f) => /\.(md|ts|tsx|js|mjs|json|ya?ml|css|html)$/.test(f) && existsSync(f));

const bad = [];
for (const file of files) {
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (/[\u2013\u2014]/.test(line)) bad.push(`${file}:${i + 1}`);
    });
}
if (bad.length) {
  console.error(`Long dash found:\n${bad.join('\n')}`);
  process.exit(1);
}
console.log(`Text check passed for ${files.length} files.`);
