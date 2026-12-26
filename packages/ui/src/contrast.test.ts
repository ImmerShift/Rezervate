import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrastRatio, darkenToRead, textOn } from './contrast.ts';
import { DEFAULT_ACTION_COLOR, hotelLookVariables, LINK_BACKGROUNDS } from './theme.ts';

const hex = (value: number) => value.toString(16).padStart(2, '0');

/** 4,096 colors spread over the whole range, from black to white. */
function* colors() {
  for (let r = 0; r < 256; r += 17)
    for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) yield `#${hex(r)}${hex(g)}${hex(b)}`;
}

test('measures contrast like WCAG', () => {
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(contrastRatio('#ffffff', '#ffffff'), 1);
  assert.ok(contrastRatio('#c7ff00', '#ffffff') < 1.3, 'lime on white is not readable');
});

test('button text and links are readable on any hotel color', () => {
  let count = 0;
  for (const color of colors()) {
    count += 1;
    const look = hotelLookVariables({ color });
    assert.ok(contrastRatio(look['--color-on-action'], look['--color-action']) >= 4.5, `button text on ${color}`);
    for (const back of LINK_BACKGROUNDS) {
      assert.ok(contrastRatio(look['--color-link'], back) >= 4.5, `link from ${color} on ${back}`);
    }
  }
  assert.equal(count, 4096);
});

test('keeps a color that is already readable', () => {
  assert.equal(textOn(DEFAULT_ACTION_COLOR), '#ffffff');
  assert.equal(darkenToRead('#0c2475', LINK_BACKGROUNDS), '#0c2475');
  assert.equal(textOn('#c7ff00'), '#0c2475');
});

test('ignores a value that is not a color or a font name', () => {
  for (const color of ['red', '#fff', '#2a5adb; background: url(x)', 'url(https://example.com)', '']) {
    assert.equal(hotelLookVariables({ color })['--color-action'], DEFAULT_ACTION_COLOR, color);
  }
  for (const font of ['A";}body{display:none', 'url(x)', '']) {
    assert.equal(hotelLookVariables({ font })['--font-sans'], undefined, font);
  }
  assert.match(hotelLookVariables({ font: 'Lora' })['--font-sans'] ?? '', /^"Lora", /);
});
