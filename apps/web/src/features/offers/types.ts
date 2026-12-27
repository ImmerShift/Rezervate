// The answers of GET /admin/vouchers and GET /admin/extras.
export interface Listed<T> {
  hotel: { id: number };
  items: T[];
}

export interface Voucher {
  id: number;
  version: number;
  uses_count: number;
  code: string;
  discount_type: 'percent' | 'fixed_idr';
  discount_value: number;
  min_nights: number;
  valid_from: string | null;
  valid_until: string | null;
  stay_from: string | null;
  stay_until: string | null;
  max_uses: number | null;
  room_ids: number[];
  is_active: boolean;
}

export interface Extra {
  id: number;
  version: number;
  name: string;
  description: string | null;
  pricing_mode: 'per_stay' | 'per_night' | 'per_guest';
  price_idr: number;
  max_quantity: number;
  is_public: boolean;
  is_active: boolean;
  translations: { id?: { name?: string; description?: string } };
}
