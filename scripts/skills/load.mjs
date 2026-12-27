// Downloads one outside skill on first use and prints the path of its SKILL.md.
// Usage: node scripts/skills/load.mjs <source in sources.json> <skill folder>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { cacheDir, fetchAt, sources } from './fetch.mjs';

// gstack skills call their tools by this fixed path, so gstack must live here.
function installGstack() {
  const dir = join(homedir(), '.claude', 'skills', 'gstack');
  const pin = join(dir, '.rezervate-pin');
  const { commit } = sources.gstack;

  // A gstack that the person installed is left as it is.
  if (existsSync(dir) && !existsSync(pin)) return dir;
  if (existsSync(pin) && readFileSync(pin, 'utf8') === commit) return dir;

  mkdirSync(dir, { recursive: true });
  writeFileSync(pin, 'installing');
  fetchAt(dir, sources.gstack);

  const run = (args) =>
    execFileSync('bash', args, { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'] });
  // No hooks, no browser download, no auto update.
  run([
    './setup', '--pack', 'full', '--no-team', '--no-destructive-guard',
    '--no-timeline-stop-hook', '--no-harness-auto', '--no-plan-tune-hooks', '--no-browser', '-q',
  ]);
  for (const [key, value] of [['telemetry', 'off'], ['update_check', 'false'], ['auto_upgrade', 'false']]) {
    run(['bin/gstack-config', 'set', key, value]);
  }
  // Mark the first-run questions as answered, so a new cloud session does not ask them again.
  const state = join(homedir(), '.gstack');
  mkdirSync(state, { recursive: true });
  for (const name of [
    '.telemetry-prompted', '.proactive-prompted', '.completeness-intro-seen',
    '.feature-prompted-model-overlay', '.activated', '.first-loop-tip-shown',
  ]) {
    writeFileSync(join(state, name), '', { flag: 'a' });
  }
  writeFileSync(pin, commit);
  return dir;
}

const [source, folder] = process.argv.slice(2);
if (!sources[source] || !folder || folder.split('/').includes('..')) {
  console.error(`Usage: node scripts/skills/load.mjs <${Object.keys(sources).join('|')}> <skill folder>`);
  process.exit(1);
}

const root = source === 'gstack' ? installGstack() : fetchAt(join(cacheDir, source), sources[source]);
const file = join(root, folder, 'SKILL.md');
if (!existsSync(file)) {
  console.error(`Skill file not found: ${file}`);
  process.exit(1);
}
console.log(file);
// Some skills name files from their plugin folder. Say where that folder is.
if (readFileSync(file, 'utf8').includes('CLAUDE_PLUGIN_ROOT')) {
  let dir = join(root, folder);
  while (dir !== root && !existsSync(join(dir, '.claude-plugin')) && !existsSync(join(dir, 'plugin.json'))) dir = dirname(dir);
  console.log(`In this skill, CLAUDE_PLUGIN_ROOT is ${dir}`);
}
const chromium = '/opt/pw-browsers/chromium';
if (source === 'gstack' && existsSync(chromium)) {
  console.log(`For browser commands, set GSTACK_CHROMIUM_PATH=${chromium}`);
}
