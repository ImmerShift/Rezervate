import { encode } from 'uqr';

/** Turns text into one SVG path of dark squares, with a quiet white border around it. */
export function qrSvgData(value: string): { size: number; path: string } {
  const { size, data } = encode(value, { ecc: 'M', border: 2 });
  const parts: string[] = [];
  for (let y = 0; y < size; y++) {
    const row = data[y] as boolean[];
    for (let x = 0; x < size; x++) {
      if (row[x]) parts.push(`M${x} ${y}h1v1h-1z`);
    }
  }
  return { size, path: parts.join('') };
}
