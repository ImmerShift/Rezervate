import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Page, UnsafeAddressError } from './safe-fetch.ts';
import { findColors, findFonts, type Get, hexColor, type SiteScanError, scanWebsite } from './site-scan.ts';

test('a color in each way of writing', () => {
  assert.equal(hexColor('#ABC'), '#aabbcc');
  assert.equal(hexColor('#111F05 '), '#111f05');
  assert.equal(hexColor('#111f05ff'), '#111f05');
  assert.equal(hexColor('#111f0500'), null);
  assert.equal(hexColor('rgb(180, 126, 53)'), '#b47e35');
  assert.equal(hexColor('rgba(0,0,0,0.2)'), null);
  assert.equal(hexColor('red'), null);
});

test('the named colors of the website builder win, and the builder presets do not count', () => {
  const css = `:root{--wp--preset--color--vivid-red:#cf2e2e;--ast-global-color-0:#046bd2}
    .kit{--e-global-color-primary:#111F05;--e-global-color-accent:#BD9035;--e-global-color-text:#333333}
    .x{color:#cf2e2e}.button{background-color:#046bd2}.a{background:#2b333f}.b{color:#2b333f}`;
  assert.deepEqual(findColors(css).slice(0, 2), ['#111f05', '#bd9035']);
  assert.ok(!findColors(css).includes('#046bd2'));
});

test('the button color wins over a color that only text uses, and grays do not count', () => {
  const css = `p{color:#333333}.page{background:#ffffff}.avia-button{background-color:#8b7249}
    h2{color:#182064}.box{color:#999999}`;
  assert.deepEqual(findColors(css), ['#8b7249', '#182064']);
});

test('a "call to action" link counts as a button, and a plugin color is no named brand color', () => {
  const css = `:root{--modula-lightbox-chrome-accent:#8b8cf6;--enfold-socket-color-primary:#9dafcb}
    h2{color:#9e8255}.link-inline.cta{background-color:#B47E35}.link-inline.cta:hover{background-color:#B47E35}`;
  assert.equal(findColors(css)[0], '#b47e35');
});

test('the fonts of the website, and the nearest of the 5', () => {
  const css = `body{font-family:"Montserrat",sans-serif}i{font-family:FontAwesome}h1{font-family:Figtree}`;
  const found = findFonts(css, ['https://fonts.googleapis.com/css2?family=Figtree:wght@300&family=Crimson+Text']);
  assert.deepEqual(found, { fonts: ['Montserrat', 'Figtree', 'Crimson Text'], font: 'Poppins' });
  assert.deepEqual(findFonts('', []), { fonts: [], font: null });
});

const PNG = Buffer.alloc(40);
PNG.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
PNG.write('IHDR', 12);
PNG.writeUInt32BE(10, 16);
PNG.writeUInt32BE(10, 20);

/** A website from a list of files. An address that is not in the list answers 404. */
function site(files: Record<string, string | Buffer>): { get: Get; asked: string[] } {
  const asked: string[] = [];
  const get: Get = async (url) => {
    asked.push(url.href);
    const body = files[url.href];
    const type = url.pathname === '/' ? 'text/html' : 'text/css';
    return { status: body === undefined ? 404 : 200, type, body: Buffer.from(body ?? ''), url } as Page;
  };
  return { get, asked };
}

test('a scan reads the page, its own style files and the logo, and no file of another service', async () => {
  const { get, asked } = site({
    'https://hotel.example/': `<link rel="stylesheet" href="/style.css?a=1&#038;b=2">
      <link rel="stylesheet" href="https://cdn.other.example/lib.css">
      <img class="preloading-logo" src="/favicon-logo.png"><img alt="Hotel logo" data-src="/logo.png" src="data:x">`,
    'https://hotel.example/style.css?a=1&b=2': '.btn{background:#b47e35}body{font-family:Lora}',
    'https://hotel.example/logo.png': PNG,
  });
  const look = await scanWebsite('hotel.example', get);
  assert.deepEqual(look.colors, ['#b47e35']);
  assert.equal(look.font, 'Lora');
  assert.deepEqual(look.logo, PNG);
  assert.ok(!asked.some((address) => address.includes('other.example') || address.includes('favicon')));

  // An empty data-src attribute must still fall back to src.
  const emptyDataSrc = site({
    'https://hotel.example/':
      '<style>.btn{background:#b47e35}</style><img alt="Hotel logo" data-src="" src="/logo.png">',
    'https://hotel.example/logo.png': PNG,
  });
  assert.deepEqual((await scanWebsite('hotel.example', emptyDataSrc.get)).logo, PNG);
});

test('a parked page, an empty page and a private address each say why', async () => {
  const fault = async (get: Get, address = 'https://hotel.example/') => {
    try {
      await scanWebsite(address, get);
    } catch (error) {
      return (error as SiteScanError).fault;
    }
  };
  const parked = site({ 'https://hotel.example/': '<div id="expired-banner">Domain registration expired</div>' });
  assert.equal(await fault(parked.get), 'parked');
  assert.equal(await fault(site({ 'https://hotel.example/': '<p>Hello</p>' }).get), 'unreadable');
  assert.equal(await fault(site({}).get), 'unreadable');
  assert.equal(
    await fault(async () => {
      throw new UnsafeAddressError('no');
    }),
    'blocked',
  );
});

test('a hostile page or style file does not hold the server', async () => {
  const long = (piece: string) => piece.repeat(Math.ceil(1_000_000 / piece.length));
  const pages = [
    long('a'),
    long('<link '),
    long('<style>'),
    `<img ${long('a')}>`,
    `<img ${long('a =')}>`,
    '<link rel="stylesheet" href="/a.css">',
  ];
  const sheets = [long('a'), long('/*'), long('a{'), long('}'), long('a{b:c}')];
  const started = performance.now();
  for (const [n, html] of pages.entries()) {
    const { get } = site({
      'https://h.example/': `${html}<style>h1{color:#8b7249}</style>`,
      'https://h.example/a.css': sheets[0] as string,
    });
    await scanWebsite('h.example', get).catch(() => assert.ok(n >= 0));
  }
  for (const css of sheets) findColors(css);
  // The patterns that start again at each position need minutes here.
  assert.ok(performance.now() - started < 8000);
});
