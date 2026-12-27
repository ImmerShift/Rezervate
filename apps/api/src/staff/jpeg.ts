// Examines a picture that a browser sends. The website makes a small JPEG, but any program can call the server.

const MAX_BYTES = 100_000;
/** A small file can claim a very large picture, which then fills the memory of each screen that shows it. */
const MAX_SIDE = 512;

export function isSmallJpeg(bytes: Buffer): boolean {
  if (bytes.length < 4 || bytes.length > MAX_BYTES || bytes.readUInt16BE(0) !== 0xffd8) return false;
  if (bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return false;
  // Walks the parts of the file until the one that holds the size.
  for (let at = 2; at + 9 <= bytes.length; ) {
    const marker = bytes.readUInt16BE(at);
    if (marker >> 8 !== 0xff) return false;
    const kind = marker & 0xff;
    if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) {
      const [height, width] = [bytes.readUInt16BE(at + 5), bytes.readUInt16BE(at + 7)];
      return height > 0 && height <= MAX_SIDE && width > 0 && width <= MAX_SIDE;
    }
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  return false;
}
