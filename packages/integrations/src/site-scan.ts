// Reads the colors, fonts and logo of a hotel website, to suggest a look. It changes nothing: the owner
// examines the suggestion and saves it. No AI, the same website gives the same answer.
import { GUEST_FONTS, type GuestFont, isLogoPng, LOGO_MAX_BYTES } from '@rezervate/domain';
import { type Page, safeGet, UnsafeAddressError } from './safe-fetch.ts';

export interface SiteLook {
  /** At most 6 colors as #rrggbb. The first is the suggestion. */
  colors: string[];
  /** The font names of the website, the main one first. */
  fonts: string[];
  /** The nearest of the 5 fonts, or null. */
  font: GuestFont | null;
  logo: Buffer | null;
}

export type ScanFault = 'unreadable' | 'parked' | 'blocked';
export class SiteScanError extends Error {
  readonly fault: ScanFault;
  constructor(fault: ScanFault) {
    super(`The website scan failed: ${fault}`);
    this.fault = fault;
  }
}

export type Get = (address: URL, maxBytes: number, signal: AbortSignal) => Promise<Page>;

/** The whole scan ends before the screen stops waiting (10 seconds). */
const SCAN_MS = 8000;
const MAX_HTML = 3_000_000;
const MAX_CSS = 1_500_000;
const MAX_SHEETS = 60;
const MAX_ALL_CSS = 4_000_000;
/** A real website stays far below this. It limits the memory that 1 scan can take. */
const MAX_DECLARATIONS = 200_000;
const MAX_LOGO_TRIES = 5;

const PARKED =
  /parked (free|domain)|parkingpage|domain (is )?(parked|for sale)|buy this domain|domain (name )?has expired|domain registration expired|expired-banner|sedoparking|parkingcrew|lander\.parity|hugedomains/i;

// The colors that a website builder or a plugin has before the owner chooses. They are no brand.
const BUILDER_COLORS = new Set(
  [
    // Elementor, Astra and Bootstrap.
    '#6ec1e4 #54595f #7a7a7a #61ce70 #046bd2 #045cb4 #007bff #0d6efd #337ab7',
    // The WordPress presets.
    '#cf2e2e #ff6900 #fcb900 #7bdcb5 #00d084 #8ed1fc #0693e3 #9b51e0 #f78da7 #abb8c3',
    // The WordPress admin screens and the WhatsApp button.
    '#007cba #006ba1 #005a87 #25d366',
    // The buttons of social networks.
    '#1877f2 #3b5998 #0077b5 #0e76a8 #1da1f2 #e1306c #bd081c #ff0000',
  ].flatMap((line) => line.split(' ')),
);

/** "#abc", "#aabbcc" or "rgb(1,2,3)" as #rrggbb. Null for other text and for a color that is mostly clear. */
export function hexColor(value: string): string | null {
  const text = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})(?![0-9a-z])/.exec(text)?.[1];
  if (hex) {
    if (hex.length === 8 && Number.parseInt(hex.slice(6), 16) < 128) return null;
    return `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex.slice(0, 6)}`;
  }
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+%?))?/.exec(text);
  if (!rgb) return null;
  const alpha = rgb[4]?.endsWith('%') ? Number.parseFloat(rgb[4]) / 100 : Number(rgb[4] ?? 1);
  if (alpha < 0.5) return null;
  return `#${[1, 2, 3].map((at) => Math.min(255, Number(rgb[at])).toString(16).padStart(2, '0')).join('')}`;
}

/** Saturation and lightness, each from 0 to 1. */
function tone(color: string): { saturation: number; lightness: number } {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const lightness = (most + least) / 2;
  const range = most - least;
  return { lightness, saturation: range === 0 ? 0 : range / (1 - Math.abs(2 * lightness - 1)) };
}

interface Declaration {
  selector: string;
  name: string;
  value: string;
}

// This file reads pages that strangers control, on the 1 thread that serves every business. So each step
// passes over the text 1 time. A pattern that starts again at each position can stop the server for minutes.
function withoutComments(css: string): string {
  const kept: string[] = [];
  let from = 0;
  for (let open = css.indexOf('/*'); open >= 0; open = css.indexOf('/*', from)) {
    kept.push(css.slice(from, open));
    const close = css.indexOf('*/', open + 2);
    from = close < 0 ? css.length : close + 2;
  }
  return kept.join('') + css.slice(from);
}

function declarations(css: string): Declaration[] {
  const found: Declaration[] = [];
  // Each piece ends where a rule ends. Its last "{" opens the rule, and the one before ends the selector.
  for (const piece of withoutComments(css).split('}').slice(0, -1)) {
    const brace = piece.lastIndexOf('{');
    if (brace < 0) continue;
    const before = piece.slice(0, brace);
    const selector = before
      .slice(before.lastIndexOf('{') + 1)
      .trim()
      .toLowerCase();
    for (const line of piece.slice(brace + 1).split(';')) {
      const colon = line.indexOf(':');
      if (colon < 1) continue;
      const name = line.slice(0, colon).trim().toLowerCase();
      const value = line
        .slice(colon + 1)
        .replace(/!important/i, '')
        .trim();
      found.push({ selector, name, value });
      if (found.length >= MAX_DECLARATIONS) return found;
    }
  }
  return found;
}

const BUTTON = /button|btn|cta\b|submit/;
const TEXT_PARTS = /(^|[\s,>])(h[1-6]|a|nav)([\s,.:>[#]|$)|menu|heading|title/;

/** The weight of a named color. The colors that the owner set in a website builder count the most. */
function variableWeight(name: string): number {
  if (name.startsWith('--wp-') || /text|background|white|black|gray|grey|border/.test(name)) return 0;
  const global = /^--e-global-color-(primary|accent|secondary)$/.exec(name)?.[1];
  if (global) return { primary: 100, accent: 90, secondary: 70 }[global as 'primary'];
  // A name of a plugin or of 1 part of a theme, such as "--slider-accent", is not the brand.
  if (/^--(color-)?(brand|primary|accent|theme-color)|^--enfold-main-color-primary$/.test(name)) return 40;
  if (/^--ast-global-color-[01]$/.test(name)) return 30;
  return /^--e-global-color-[0-9a-f]{7}$/.test(name) ? 20 : 0;
}

export function findColors(css: string | readonly Declaration[], themeColor?: string): string[] {
  const all = typeof css === 'string' ? declarations(css) : css;
  const variables = new Map(all.filter((d) => d.name.startsWith('--')).map((d) => [d.name, d.value]));
  const resolve = (value: string) => {
    const name = /^var\(\s*(--[\w-]+)/.exec(value)?.[1];
    return name ? (variables.get(name) ?? '') : value;
  };
  const named = new Map<string, number>();
  const used = new Map<string, number>();
  const add = (map: Map<string, number>, color: string | null, weight: number) => {
    if (color && weight && !BUILDER_COLORS.has(color)) map.set(color, (map.get(color) ?? 0) + weight);
  };

  for (const [name, value] of variables) add(named, hexColor(resolve(value)), variableWeight(name));
  add(named, hexColor(themeColor ?? ''), 50);

  for (const { selector, name, value } of all) {
    if (!/^(background(-color)?|color|border(-[a-z]+)?-color)$/.test(name)) continue;
    const color = hexColor(resolve(value));
    const background = name.startsWith('background');
    const weight = BUTTON.test(selector) ? (background ? 20 : 1) : TEXT_PARTS.test(selector) ? 2 : background ? 1 : 0.5;
    add(used, color, weight);
  }

  const score = new Map<string, number>();
  for (const [color, weight] of named) {
    const { saturation, lightness } = tone(color);
    if (saturation >= 0.1 && lightness <= 0.92) score.set(color, weight);
  }
  for (const [color, weight] of used) {
    const { saturation, lightness } = tone(color);
    // A color that many rules use is not more of a brand than a color that the owner named.
    const counts = score.has(color) || (saturation >= 0.2 && lightness >= 0.1 && lightness <= 0.85);
    if (counts) score.set(color, (score.get(color) ?? 0) + Math.min(weight, 60));
  }
  return [...score.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([color]) => color);
}

// Fonts of the system and picture fonts are no brand.
const NOT_A_FONT =
  /^(inherit|initial|unset|serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|-apple-system|blinkmacsystemfont|segoe ui|arial|helvetica( neue)?|times( new roman)?|courier( new)?|verdana|tahoma|var\(.*)$|icon|awesome|dashicons|entypo|glyph|star|woocommerce|emoji|symbol|videojs|vjs|slick|swiper/i;

const NEAREST: Record<string, GuestFont> = {
  ...Object.fromEntries(GUEST_FONTS.map((font) => [font.toLowerCase(), font])),
  ...Object.fromEntries(
    ['montserrat', 'figtree', 'raleway', 'jost', 'urbanist', 'nunito', 'quicksand', 'outfit', 'plus jakarta sans'].map(
      (font) => [font, 'Poppins' as const],
    ),
  ),
  ...Object.fromEntries(['roboto', 'work sans', 'dm sans', 'manrope'].map((font) => [font, 'Inter' as const])),
  ...Object.fromEntries(
    ['source sans pro', 'lato', 'open sans', 'noto sans', 'pt sans'].map((font) => [font, 'Source Sans 3' as const]),
  ),
  ...Object.fromEntries(
    ['cormorant', 'cormorant garamond', 'libre baskerville', 'marcellus', 'cinzel', 'prata', 'bodoni moda'].map(
      (font) => [font, 'Playfair Display' as const],
    ),
  ),
  ...Object.fromEntries(
    ['merriweather', 'crimson text', 'eb garamond', 'pt serif', 'noto serif', 'droid serif', 'georgia'].map((font) => [
      font,
      'Lora' as const,
    ]),
  ),
};

const firstFamily = (value: string) => (value.split(',')[0] as string).replace(/["']/g, '').trim();

export function findFonts(
  css: string | readonly Declaration[],
  links: readonly string[],
): { fonts: string[]; font: GuestFont | null } {
  const score = new Map<string, { name: string; weight: number }>();
  const add = (name: string, weight: number) => {
    if (!name || name.length > 40 || NOT_A_FONT.test(name)) return;
    const key = name.toLowerCase();
    score.set(key, { name, weight: (score.get(key)?.weight ?? 0) + weight });
  };
  for (const { selector, name, value } of typeof css === 'string' ? declarations(css) : css) {
    const global = /^--e-global-typography-(primary|text|secondary)-font-family$/.exec(name)?.[1];
    if (global) add(firstFamily(value), { primary: 100, text: 80, secondary: 40 }[global as 'primary']);
    else if (name === 'font-family') {
      const weight = /(^|[\s,])(html|body)([\s,.:]|$)/.test(selector) ? 50 : /(^|[\s,])h[1-3]/.test(selector) ? 30 : 1;
      add(firstFamily(value), weight);
    }
  }
  for (const link of links) {
    const address = URL.parse(link);
    if (address?.hostname !== 'fonts.googleapis.com') continue;
    for (const family of address.searchParams.getAll('family').flatMap((value) => value.split('|'))) {
      add((family.split(':')[0] as string).trim(), 10);
    }
  }
  const fonts = [...score.values()].sort((a, b) => b.weight - a.weight).map(({ name }) => name);
  return { fonts: fonts.slice(0, 4), font: NEAREST[fonts[0]?.toLowerCase() ?? ''] ?? null };
}

/** The values of the attributes of each tag with this name. */
function tags(html: string, name: string): Record<string, string>[] {
  // "<" ends a tag too, and a name starts only where no name character stands before it: see above.
  return [...html.matchAll(new RegExp(`<${name}\\b([^<>]*)>`, 'gi'))].map((match) =>
    Object.fromEntries(
      [...(match[1] as string).matchAll(/(?<![\w:-])([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map(
        (part) => [
          (part[1] as string).toLowerCase(),
          (part[2] ?? part[3] ?? part[4] ?? '').replace(/&#0?38;|&amp;/g, '&'),
        ],
      ),
    ),
  );
}

/** The text of each style element. */
function styleBlocks(html: string): string[] {
  return html
    .split(/<style\b/i)
    .slice(1)
    .map((part) => {
      const open = part.indexOf('>');
      const close = part.search(/<\/style>/i);
      return open >= 0 && close > open ? part.slice(open + 1, close) : '';
    });
}

const sameSite = (a: URL, b: URL) => a.hostname.replace(/^www\./, '') === b.hostname.replace(/^www\./, '');

export async function scanWebsite(typed: string, get: Get = safeGet): Promise<SiteLook> {
  const signal = AbortSignal.timeout(SCAN_MS);
  const start = URL.parse(/^https?:\/\//i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`);
  if (!start) throw new SiteScanError('unreadable');

  let page: Page;
  try {
    page = await get(start, MAX_HTML, signal);
  } catch (error) {
    throw new SiteScanError(error instanceof UnsafeAddressError ? 'blocked' : 'unreadable');
  }
  if (page.status !== 200 || !page.type.includes('html')) throw new SiteScanError('unreadable');
  const html = page.body.toString('utf8');
  // A parked page of a domain seller is not the website of the hotel.
  if (html.length < 60_000 && PARKED.test(html)) throw new SiteScanError('parked');

  const links = tags(html, 'link');
  const inline = styleBlocks(html);
  const sheets = links
    .filter((link) => link.rel?.toLowerCase().includes('stylesheet') && link.href)
    .map((link) => URL.parse(link.href as string, page.url))
    // Only the files of the website itself. Files of other services hold their colors, not the brand.
    .filter((address): address is URL => address !== null && sameSite(address, page.url))
    .slice(0, MAX_SHEETS);
  const texts: string[] = new Array(sheets.length).fill('');
  let next = 0;
  let bytes = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < sheets.length && bytes < MAX_ALL_CSS) {
        const at = next++;
        try {
          const sheet = await get(sheets[at] as URL, MAX_CSS, signal);
          if (sheet.status !== 200) continue;
          bytes += sheet.body.length;
          texts[at] = sheet.body.toString('utf8');
        } catch {
          // 1 file that does not load leaves the others.
        }
      }
    }),
  );
  const css = [...inline, ...texts].join('\n').slice(0, MAX_ALL_CSS);

  const theme = tags(html, 'meta').find((meta) => meta.name?.toLowerCase() === 'theme-color')?.content;
  const parsed = declarations(css);
  const colors = findColors(parsed, theme);
  const fonts = findFonts(
    parsed,
    links.map((link) => link.href).filter((href): href is string => Boolean(href)),
  );

  let logo: Buffer | null = null;
  const pictures = tags(html, 'img')
    .map((img) => ({ words: `${img.class} ${img.alt} ${img.src} ${img['data-src']}`, src: img['data-src'] || img.src }))
    .filter(
      ({ words }) => /logo/i.test(words) && !/footer|preload|favicon|tripadvisor|partner|payment|award/i.test(words),
    );
  const sources = [...new Set(pictures.map((picture) => picture.src).filter(Boolean))];
  for (const src of sources.slice(0, MAX_LOGO_TRIES)) {
    const address = URL.parse(src as string, page.url);
    if (!address || !/\.png($|\?)/i.test(address.pathname + address.search)) continue;
    try {
      const picture = await get(address, LOGO_MAX_BYTES, signal);
      if (picture.status === 200 && isLogoPng(picture.body)) {
        logo = picture.body;
        break;
      }
    } catch {
      // Without a logo the owner uploads one.
    }
  }

  if (!colors.length && !fonts.fonts.length && !logo) throw new SiteScanError('unreadable');
  return { colors, ...fonts, logo };
}
