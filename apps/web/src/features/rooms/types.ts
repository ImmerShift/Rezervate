// The answer of GET /admin/room-types, and how a form reads a number.

export interface Room {
  id: number;
  version: number;
  code: string;
  name: string;
  floor: string | null;
  floor_rate_idr: number | null;
  ceiling_rate_idr: number | null;
  bookable_online: boolean;
  is_active: boolean;
  /** The rooms inside, when this room is a whole unit. */
  part_ids: number[];
}

export interface RoomType {
  id: number;
  version: number;
  code: string;
  name: string;
  inventory_mode: 'pooled' | 'unique';
  short_description: string | null;
  description: string | null;
  before_you_book_notes: string | null;
  bedrooms: number;
  bathrooms: number;
  size_sqm: number | null;
  bed_setup: string | null;
  guests_included: number;
  max_guests: number;
  base_rate_idr: number;
  extra_guest_fee_idr: number;
  cleaning_fee_idr: number;
  default_min_nights: number;
  translations: {
    id?: { name?: string; short_description?: string; description?: string; before_you_book_notes?: string };
  };
  is_active: boolean;
  rooms: Room[];
}

export interface RoomList {
  hotel: { id: number; name: string };
  items: RoomType[];
}

/**
 * A number as the server wants it. Integer fields accept plain digits or thousands separators (1.100.000,
 * 1,100,000) and reject stray decimals like 10000.000 so a missing dot cannot cut a price by 1,000x.
 * Set `decimal: true` only for fields that allow fractions, such as bathrooms.
 */
export function numberOf(value: FormDataEntryValue | null, { decimal = false } = {}): number | string | null {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (decimal) {
    const normalized = text.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : text;
  }
  if (/^-?\d+$/.test(text)) return Number(text);
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(text)) return Number(text.replace(/[.,]/g, ''));
  return text;
}
