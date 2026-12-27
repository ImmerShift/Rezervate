// Readable text on any hotel color. The limit is 4.5 to 1 (WCAG 2.2 AA for normal text).

export const MIN_CONTRAST = 4.5;

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value);
}

function channels(color: string): [number, number, number] {
  return [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16)) as [number, number, number];
}

function toHex(values: number[]): string {
  return `#${values.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
}

function luminance(color: string): number {
  const [r, g, b] = channels(color).map((value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** White, navy or black text: the first one that is readable on the color. One of them always is. */
export function textOn(color: string): '#ffffff' | '#0c2475' | '#000000' {
  if (contrastRatio(color, '#ffffff') >= MIN_CONTRAST) return '#ffffff';
  if (contrastRatio(color, '#0c2475') >= MIN_CONTRAST) return '#0c2475';
  return '#000000';
}

/** The color, made darker step by step until it is readable as text on every background. */
export function darkenToRead(color: string, backgrounds: readonly string[]): string {
  const readable = (candidate: string) => backgrounds.every((back) => contrastRatio(candidate, back) >= MIN_CONTRAST);
  const start = channels(color);
  for (let step = 0; step < 100; step += 2) {
    const candidate = toHex(start.map((value) => (value * (100 - step)) / 100));
    if (readable(candidate)) return candidate;
  }
  return '#000000';
}
