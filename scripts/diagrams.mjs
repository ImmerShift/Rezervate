// Draws docs/diagrams/src/*.json with Archify (github.com/tt-a1i/archify, Apache-2.0).
// Makes a page for each diagram in docs/diagrams/out/ (not in git) and an image in docs/diagrams/.
// Needs git and Chrome or Edge. The first run downloads Archify into .tools/ (not in git).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = 'https://github.com/tt-a1i/archify.git';
const VERSION = '61a8366a3cb50b2c6c69a0b9570adce324bcce15'; // Archify 3.4.0. Read the changes before you move it.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tool = join(root, '.tools', 'archify');
const folder = join(root, 'docs', 'diagrams');
const out = join(folder, 'out');
const env = { ...process.env, ARCHIFY_UPDATE_CHECK_DISABLED: '1' };

const git = (...args) =>
  execFileSync('git', ['-C', tool, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
let current = '';
if (existsSync(join(tool, '.git'))) current = git('rev-parse', 'HEAD');
if (current !== VERSION) {
  console.log('Downloading Archify...');
  rmSync(tool, { recursive: true, force: true });
  mkdirSync(tool, { recursive: true });
  git('init', '-q');
  git('fetch', '-q', '--depth', '1', REPOSITORY, VERSION);
  git('checkout', '-q', 'FETCH_HEAD');
}

const archify = (script, ...args) =>
  execFileSync(process.execPath, [join(tool, 'archify', 'bin', script), ...args], { env, encoding: 'utf8' });
// The text check of this repository refuses long dashes. Archify has them in its own code and labels.
const plain = (file) => writeFileSync(file, readFileSync(file, 'utf8').replace(/[\u2013\u2014]/g, '-'));

mkdirSync(out, { recursive: true });
for (const file of readdirSync(join(folder, 'src'))
  .filter((f) => f.endsWith('.json'))
  .sort()) {
  const name = file.slice(0, -'.json'.length);
  const source = join(folder, 'src', file);
  const page = join(out, `${name}.html`);
  const image = join(folder, `${name}.svg`);
  rmSync(page, { force: true });
  rmSync(image, { force: true });
  try {
    archify(
      'archify.mjs',
      'finalize',
      JSON.parse(readFileSync(source, 'utf8')).diagram_type,
      source,
      page,
      '--json',
      '--out-dir',
      join(out, 'checks', name, String(Date.now())),
    );
    archify('export-svg.mjs', page, image, 'light');
  } catch (error) {
    console.error(`${name} failed:\n${error.stdout || ''}${error.stderr || error.message}`);
    process.exit(1);
  }
  plain(page);
  plain(image);
  console.log(`Drew ${name}.`);
}
