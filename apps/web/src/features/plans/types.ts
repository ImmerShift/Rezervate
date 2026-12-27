// The answers of GET /admin/rate-plans and GET /admin/policies.
import type { RefundStep } from '@rezervate/domain';

export interface Plan {
  id: number;
  version: number;
  code: string;
  name: string;
  policy_id: number;
  derivation_type: 'none' | 'percent' | 'fixed_idr';
  derivation_value: number;
  min_nights: number;
  max_nights: number | null;
  advance_purchase_min_days: number | null;
  booking_from: string | null;
  booking_until: string | null;
  stay_from: string | null;
  stay_until: string | null;
  meals_included: 'none' | 'breakfast' | 'half_board' | 'full_board';
  is_public: boolean;
  is_active: boolean;
  translations: { id?: { name?: string } };
  room_ids: number[];
}

export interface CancelRule {
  id: number;
  version: number;
  code: string;
  name: string;
  preset: 'flexible' | 'moderate' | 'strict' | 'non_refundable' | 'custom';
  windows: RefundStep[];
  refund_basis: 'percent_of_paid' | 'percent_of_total';
  deposit_percent: number;
  balance_due_days: number;
  description: string;
  translations: { id?: { description?: string } };
}

export interface Rules {
  hotel: { id: number };
  items: CancelRule[];
}
