import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../.claude/hooks/guard.mjs';

test('blocks force push', () => {
  assert.ok(check('Bash', { command: 'git push --force origin main' }));
  assert.ok(check('Bash', { command: 'git push -f' }));
});
test('allows normal commands', () => {
  assert.equal(check('Bash', { command: 'git push -u origin my-branch' }), null);
  assert.equal(check('Bash', { command: 'git push origin x && rm -f notes.txt' }), null);
  assert.equal(check('Bash', { command: 'rm -rf ./dist' }), null);
});
test('blocks deleting the home folder', () => {
  assert.ok(check('Bash', { command: 'rm -rf ~' }));
});
test('protects the handover documents', () => {
  assert.ok(check('Edit', { file_path: 'C:\\x\\Rezervate\\docs\\handover\\README.md', new_string: 'a' }));
});
test('blocks long dashes in new text', () => {
  assert.ok(check('Write', { file_path: '/r/docs/srs/a.md', content: 'a \u2014 b' }));
  assert.equal(check('Write', { file_path: '/r/docs/srs/a.md', content: 'a, b' }), null);
});
