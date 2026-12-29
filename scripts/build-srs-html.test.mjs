import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildRevisionVHtml } from './build-srs-html.mjs';

test('builds standalone shareable Revision V SRS HTML with Sections 35 to 37 and embedded test maps', () => {
  const { outPath, bytes } = buildRevisionVHtml();
  assert.ok(bytes > 3_800_000, 'Expected full standalone HTML including Revision U baseline');

  const html = readFileSync(outPath, 'utf8');
  assert.ok(html.includes('<title>Rezervate Hotels SRS (Revision V)</title>'));
  assert.ok(html.includes('<td>V (Full Shareable Edition - Sections 1 to 37 + Appendix A)</td>'));

  for (const marker of [
    'href="#s-v-0"',
    'href="#s-35"',
    'href="#s-36"',
    'href="#s-37"',
    'id="r-35-1-1"',
    'id="r-36-1-1"',
    'id="r-37-1-1"',
    'BNQ-01',
    'BNQ-20',
    'DMG-01',
    'DMG-24',
    'IOT-01',
    'IOT-16',
    'id="s-app-a"',
  ]) {
    assert.ok(html.includes(marker), `Missing expected Revision V marker: ${marker}`);
  }

  assert.equal(/href="[^"]*\.md"/.test(html), false, 'Standalone HTML must not contain broken relative .md links');
  assert.equal(/[\u2013\u2014]/.test(html), false, 'Standalone HTML must not contain long dashes');
});
