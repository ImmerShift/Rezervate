// The look of the guest pages of a business (7.5.1 to 7.5.3).

export const GUEST_FONTS = ['Inter', 'Lora', 'Poppins', 'Source Sans 3', 'Playfair Display'] as const;
export type GuestFont = (typeof GUEST_FONTS)[number];

export const LOGO_MAX_BYTES = 1024 * 1024;
const LOGO_MAX_SIDE = 4000;
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * True for a PNG picture of a normal size. A small file can name a huge picture that stops a phone, so the
 * width and height count too.
 */
export function isLogoPng(bytes: Uint8Array): boolean {
  if (bytes.length < 33 || bytes.length > LOGO_MAX_BYTES || PNG_START.some((value, at) => bytes[at] !== value)) {
    return false;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The first part of a PNG is IHDR, with the width and the height.
  if (view.getUint32(12) !== 0x49484452) return false;
  const [width, height] = [view.getUint32(16), view.getUint32(20)];
  return width > 0 && width <= LOGO_MAX_SIDE && height > 0 && height <= LOGO_MAX_SIDE;
}
