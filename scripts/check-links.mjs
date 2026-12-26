// Fails when a document points to a file that does not exist. Original handover files are skipped.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter((f) => f.endsWith('.md') && !f.startsWith('docs/handover/') && existsSync(f));

const bad = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  // Markdown links, relative to the file that holds them.
  for (const [, target] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    if (!/^[a-z]+:/i.test(target) && !existsSync(join(dirname(file), target))) bad.push(`${file}: ${target}`);
  }
  // Paths under docs/ in code marks, relative to the repository. Result files of tests do not exist yet.
  for (const [, target] of text.matchAll(/`(docs\/[\w./-]+)`/g)) {
    if (!target.startsWith('docs/build/checks/') && !existsSync(target)) bad.push(`${file}: ${target}`);
  }
}
if (bad.length) {
  console.error(`Missing files:\n${bad.join('\n')}`);
  process.exit(1);
}
console.log(`Link check passed for ${files.length} documents.`);
