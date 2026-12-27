// Checks an uploaded photo and makes its smaller copies (6.3).
import { ERROR_CODES } from '@rezervate/shared';
import sharp from 'sharp';

export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
const LEAST_WIDTH = 1600;
/** A small file can hold a very large picture. A 60 megapixel camera photo still passes. */
const MOST_PIXELS = 65_000_000;
const WIDTHS = [1600, 800, 400] as const;

/** The content decides the type, not the name of the file (6.3.8). Other types never reach the decoder. */
const isPhotoType = (file: Buffer) =>
  file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
  file.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
  (file.toString('latin1', 0, 4) === 'RIFF' && file.toString('latin1', 8, 12) === 'WEBP');

// 1 picture at a time in this process: each can need hundreds of MB of memory.
let queue: Promise<unknown> = Promise.resolve();

/** The 3 WebP copies, or the error code of the file. The copies hold no file data such as a place. */
export function photoCopies(file: Buffer): Promise<{ copies: Buffer[] } | { code: string }> {
  const made = queue.then(() => copiesOf(file));
  queue = made.catch(() => {});
  return made;
}

async function copiesOf(file: Buffer): Promise<{ copies: Buffer[] } | { code: string }> {
  if (file.length > PHOTO_MAX_BYTES) return { code: ERROR_CODES.fileTooLarge };
  if (!isPhotoType(file)) return { code: ERROR_CODES.fileTypeNotAllowed };
  const image = sharp(file, { limitInputPixels: MOST_PIXELS });
  try {
    const { width = 0, height = 0, orientation = 1 } = await image.metadata();
    // Orientations 5 to 8 turn the picture by a quarter.
    if ((orientation >= 5 ? height : width) < LEAST_WIDTH) return { code: ERROR_CODES.imageTooSmall };
    const copies = await Promise.all(
      WIDTHS.map((size) =>
        image.clone().autoOrient().resize({ width: size, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(),
      ),
    );
    return { copies };
  } catch {
    // A damaged file, or a picture with too many pixels.
    return { code: ERROR_CODES.fileTypeNotAllowed };
  }
}
