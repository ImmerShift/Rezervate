// Stops risky actions before Claude Code runs them. Exit code 2 blocks the action.
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';

const LONG_DASH = /[\u2013\u2014]/;

export function check(toolName, input = {}) {
  if (toolName === 'Bash' || toolName === 'PowerShell') {
    // Look at one command at a time, so a later command cannot confuse the match.
    for (const part of String(input.command ?? '').split(/&&|\|\||[;\n|]/)) {
      if (/\bgit\s+push\b/.test(part) && /\s(--force|-f)(\s|$)/.test(part)) {
        return 'Force push is blocked. It can delete the work of other people.';
      }
      if (/\brm\s+-[a-z]*(rf|fr)[a-z]*\s+["']?(\/|~|\$HOME|[A-Za-z]:[\\/]?)["']?(\s|$)/.test(part)) {
        return 'Deleting a whole drive or home folder is blocked.';
      }
    }
  }
  if (toolName === 'Edit' || toolName === 'Write') {
    const path = String(input.file_path ?? '').replaceAll('\\', '/');
    if (path.includes('/docs/handover/')) {
      return 'docs/handover/ holds the original documents. Write changes in docs/product/ or docs/srs/.';
    }
    if (LONG_DASH.test(String(input.content ?? input.new_string ?? ''))) {
      return 'The text has a long dash. Use a full stop, a comma or a hyphen.';
    }
  }
  return null;
}

const isMain = process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    process.stderr.write('Blocked: the hook could not read its input.\n');
    process.exit(2);
  }
  const reason = check(event.tool_name, event.tool_input);
  if (reason) {
    process.stderr.write(`Blocked: ${reason}\n`);
    process.exit(2);
  }
}
