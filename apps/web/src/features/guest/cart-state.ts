// Client-side cart and guest details state persisted per hotel (3.3.1 to 3.3.15).
import { BOOKING_MAX_ROOMS } from '@rezervate/domain';

export interface CartRoomEntry {
  /** Client-local identifier so duplicate pooled rooms can be removed individually (3.3.5). */
  id: string;
  offer_id: string;
  rate_plan_id: number;
  policy_id: number;
  room_name: string;
  rate_name: string;
}

export interface CartExtraEntry {
  addon_id: number;
  quantity: number;
}

export interface GuestDetailsDraft {
  full_name: string;
  email: string;
  phone: string;
  country_code: string;
  arrival_time: string;
  special_requests: string;
  marketing_opt_in: boolean;
  whatsapp_opt_in: boolean;
}

export interface GuestCartState {
  rooms: CartRoomEntry[];
  extras: CartExtraEntry[];
  details: GuestDetailsDraft;
  payFull: boolean;
}

export const cartStorageKey = (slug?: string) => `rzv:guest:cart:${slug || 'default'}`;

export const emptyDetails = (): GuestDetailsDraft => ({
  full_name: '',
  email: '',
  phone: '',
  country_code: '',
  arrival_time: '',
  special_requests: '',
  marketing_opt_in: false,
  whatsapp_opt_in: false,
});

export const emptyCart = (): GuestCartState => ({
  rooms: [],
  extras: [],
  details: emptyDetails(),
  payFull: false,
});

/** Safe localStorage read for private browsing and embedded webviews. */
export function loadStoredCart(slug?: string): GuestCartState {
  try {
    return parseCartState(window.localStorage.getItem(cartStorageKey(slug)));
  } catch {
    return emptyCart();
  }
}

/** Safe localStorage write for private browsing and embedded webviews. */
export function saveStoredCart(slug: string | undefined, state: GuestCartState): void {
  try {
    window.localStorage.setItem(cartStorageKey(slug), JSON.stringify(state));
  } catch {
    // Keep cart in memory if storage is blocked or full.
  }
}

/** Sanitizes persisted cart JSON. Consent checkboxes always reset to false when not explicitly stored true. */
export function parseCartState(raw: string | null): GuestCartState {
  if (!raw) return emptyCart();
  try {
    const parsed = JSON.parse(raw) as Partial<GuestCartState>;
    const rooms = Array.isArray(parsed.rooms)
      ? parsed.rooms
          .filter(
            (r): r is CartRoomEntry =>
              Boolean(r) &&
              typeof r.id === 'string' &&
              typeof r.offer_id === 'string' &&
              typeof r.rate_plan_id === 'number' &&
              typeof r.policy_id === 'number' &&
              typeof r.room_name === 'string' &&
              typeof r.rate_name === 'string',
          )
          .slice(0, BOOKING_MAX_ROOMS)
      : [];
    const extras = Array.isArray(parsed.extras)
      ? parsed.extras.filter(
          (e): e is CartExtraEntry =>
            Boolean(e) &&
            typeof e.addon_id === 'number' &&
            Number.isInteger(e.quantity) &&
            e.quantity >= 1 &&
            e.quantity <= 99,
        )
      : [];
    const d = parsed.details;
    const details: GuestDetailsDraft = {
      full_name: typeof d?.full_name === 'string' ? d.full_name.slice(0, 160) : '',
      email: typeof d?.email === 'string' ? d.email.slice(0, 190) : '',
      phone: typeof d?.phone === 'string' ? d.phone.slice(0, 40) : '',
      country_code: typeof d?.country_code === 'string' ? d.country_code.slice(0, 2).toUpperCase() : '',
      arrival_time: typeof d?.arrival_time === 'string' ? d.arrival_time.slice(0, 5) : '',
      special_requests: typeof d?.special_requests === 'string' ? d.special_requests.slice(0, 1000) : '',
      marketing_opt_in: d?.marketing_opt_in === true,
      whatsapp_opt_in: d?.whatsapp_opt_in === true,
    };
    return { rooms, extras, details, payFull: parsed.payFull === true };
  } catch {
    return emptyCart();
  }
}

export type AddRoomResult =
  { ok: true; state: GuestCartState } | { ok: false; reason: 'MAX_ROOMS' | 'POLICY_MISMATCH' };

/**
 * Adds a room + rate plan to the cart, enforcing the 9-room limit (3.3.3, T-16)
 * and the single cancellation policy rule (3.3.4, T-17).
 */
export function addRoomToCart(
  state: GuestCartState,
  room: Omit<CartRoomEntry, 'id'>,
  nextId: string,
  maxRooms = BOOKING_MAX_ROOMS,
): AddRoomResult {
  if (state.rooms.length >= maxRooms) return { ok: false, reason: 'MAX_ROOMS' };
  const existingPolicy = state.rooms[0]?.policy_id;
  if (existingPolicy !== undefined && existingPolicy !== room.policy_id) {
    return { ok: false, reason: 'POLICY_MISMATCH' };
  }
  return {
    ok: true,
    state: { ...state, rooms: [...state.rooms, { ...room, id: nextId }] },
  };
}

/** Removes one room entry by client ID (3.3.5, T-16). */
export function removeRoomFromCart(state: GuestCartState, entryId: string): GuestCartState {
  return { ...state, rooms: state.rooms.filter((item) => item.id !== entryId) };
}

/** Sets an extra quantity (0 removes it from the list, 3.3.6). */
export function setExtraQuantity(
  state: GuestCartState,
  addonId: number,
  quantity: number,
  maxQuantity: number,
): GuestCartState {
  const clamped = Math.max(0, Math.min(maxQuantity, Math.floor(quantity)));
  const rest = state.extras.filter((item) => item.addon_id !== addonId);
  return {
    ...state,
    extras: clamped > 0 ? [...rest, { addon_id: addonId, quantity: clamped }] : rest,
  };
}

const REGION_CALLING_CODE: Record<string, string> = {
  ID: '+62',
  AU: '+61',
  SG: '+65',
  MY: '+60',
  GB: '+44',
  US: '+1',
  CA: '+1',
  NZ: '+64',
  JP: '+81',
  KR: '+82',
  DE: '+49',
  FR: '+33',
  NL: '+31',
  IN: '+91',
  TH: '+66',
  PH: '+63',
  VN: '+84',
};

/** Derives a default WhatsApp calling-code prefix from the browser locale (3.3.11). */
export function defaultDialPrefix(locale: string | undefined): string {
  if (!locale) return '+62 ';
  const parts = locale.replace('_', '-').split('-');
  const region =
    parts.length > 1 ? parts[parts.length - 1]?.toUpperCase() : parts[0]?.toUpperCase() === 'ID' ? 'ID' : '';
  const code = (region && REGION_CALLING_CODE[region]) || '+62';
  return `${code} `;
}
