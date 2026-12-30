// Table shapes for queries. The SQL files in ../migrations make the tables.
import {
  bigint,
  boolean,
  char,
  time as clock,
  customType,
  date,
  inet,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const id = () => bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity();
const moment = (name: string) => timestamp(name, { withTimezone: true });
const time = (name: string) => moment(name).notNull().defaultNow();

export const accounts = pgTable('accounts', {
  id: id(),
  slug: varchar('slug', { length: 63 }).notNull(),
  name: varchar('name', { length: 160 }).notNull(),
  customDomain: varchar('custom_domain', { length: 255 }),
  timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Makassar'),
  currency: char('currency', { length: 3 }).notNull().default('IDR'),
  referencePrefix: varchar('reference_prefix', { length: 8 }).notNull().default('RZV'),
  // Text from the database, for example "10.00". The money code reads it as hundredths of 1 percent.
  taxPercent: numeric('tax_percent', { precision: 5, scale: 2 }).notNull().default('10.00'),
  serviceChargePercent: numeric('service_charge_percent', { precision: 5, scale: 2 }).notNull().default('10.00'),
  taxMode: varchar('tax_mode', { length: 16 }).notNull().default('added'),
  taxCompoundsOnService: boolean('tax_compounds_on_service').notNull().default(true),
  roundingStepIdr: integer('rounding_step_idr').notNull().default(1000),
  roundingMode: varchar('rounding_mode', { length: 16 }).notNull().default('nearest'),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  paymentProvider: varchar('payment_provider', { length: 24 }),
  rowVersion: integer('row_version').notNull().default(1),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const properties = pgTable('properties', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 160 }).notNull(),
  slug: varchar('slug', { length: 120 }).notNull(),
  propertyType: varchar('property_type', { length: 24 }).notNull().default('villa'),
  street: varchar('street', { length: 255 }),
  kabupaten: varchar('kabupaten', { length: 120 }),
  province: varchar('province', { length: 120 }).default('Bali'),
  postalCode: varchar('postal_code', { length: 16 }),
  countryCode: char('country_code', { length: 2 }).notNull().default('ID'),
  latitude: numeric('latitude', { precision: 10, scale: 7 }),
  longitude: numeric('longitude', { precision: 10, scale: 7 }),
  whatsappE164: varchar('whatsapp_e164', { length: 24 }),
  email: varchar('email', { length: 190 }),
  checkInTime: clock('check_in_time').notNull().default('15:00'),
  checkOutTime: clock('check_out_time').notNull().default('10:00'),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  onboardingCompletedAt: moment('onboarding_completed_at'),
  rowVersion: integer('row_version').notNull().default(1),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const users = pgTable('users', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  name: varchar('name', { length: 160 }).notNull(),
  email: varchar('email', { length: 190 }),
  phone: varchar('phone', { length: 16 }),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  title: varchar('title', { length: 80 }),
  passwordHash: text('password_hash'),
  role: varchar('role', { length: 24 }).notNull(),
  department: varchar('department', { length: 24 }),
  propertyScope: bigint('property_scope', { mode: 'number' }).array(),
  unitScope: bigint('unit_scope', { mode: 'number' }).array(),
  totpSecretEnc: text('totp_secret_enc'),
  totpEnabledAt: moment('totp_enabled_at'),
  totpLastCounter: bigint('totp_last_counter', { mode: 'number' }),
  email2faEnabledAt: moment('email_2fa_enabled_at'),
  emailVerifiedAt: moment('email_verified_at'),
  preferredLocale: varchar('preferred_locale', { length: 8 }).notNull().default('en'),
  passwordChangedAt: time('password_changed_at'),
  lastLoginAt: moment('last_login_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at').$onUpdate(() => new Date()),
});

const bytes = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

export const userPhotos = pgTable('user_photos', {
  userId: bigint('user_id', { mode: 'number' }).primaryKey(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  image: bytes('image').notNull(),
  updatedAt: time('updated_at'),
});

export const userSessions = pgTable('user_sessions', {
  id: varchar('id', { length: 64 }).primaryKey(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  passwordSig: varchar('password_sig', { length: 64 }).notNull(),
  twoFactorVerifiedAt: moment('two_factor_verified_at'),
  activePropertyId: bigint('active_property_id', { mode: 'number' }),
  ipAddress: inet('ip_address'),
  userAgent: text('user_agent'),
  expiresAt: moment('expires_at').notNull(),
  lastActiveAt: time('last_active_at'),
});

export const activityLogs = pgTable('activity_logs', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  actorUserId: bigint('actor_user_id', { mode: 'number' }),
  actorType: varchar('actor_type', { length: 24 }).notNull().default('staff'),
  action: varchar('action', { length: 80 }).notNull(),
  subjectType: varchar('subject_type', { length: 64 }).notNull(),
  subjectId: bigint('subject_id', { mode: 'number' }),
  metadata: jsonb('metadata_redacted').notNull().default({}),
  ipAddress: inet('ip_address'),
  createdAt: time('created_at'),
});

export const authTokens = pgTable('auth_verification_tokens', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  guardScope: varchar('guard_scope', { length: 16 }).notNull(),
  purpose: varchar('purpose', { length: 32 }).notNull(),
  target: varchar('target_identifier', { length: 190 }).notNull(),
  tokenHash: varchar('token_hash', { length: 128 }).notNull(),
  attempts: smallint('attempts').notNull().default(0),
  resendAvailableAt: moment('resend_available_at'),
  expiresAt: moment('expires_at').notNull(),
  consumedAt: moment('consumed_at'),
  createdAt: time('created_at'),
});

export const messageLogs = pgTable('message_logs', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  propertyId: bigint('property_id', { mode: 'number' }),
  reservationId: bigint('reservation_id', { mode: 'number' }),
  guestId: bigint('guest_id', { mode: 'number' }),
  channel: varchar('channel', { length: 24 }).notNull(),
  recipient: varchar('recipient', { length: 190 }).notNull(),
  locale: varchar('locale', { length: 8 }).notNull().default('en'),
  templateKey: varchar('template_key', { length: 64 }),
  isMarketing: boolean('is_marketing').notNull().default(false),
  respectQuietHours: boolean('respect_quiet_hours').notNull().default(false),
  subject: varchar('subject', { length: 255 }),
  body: text('body'),
  payload: jsonb('payload').$type<Record<string, unknown>>(),
  status: varchar('status', { length: 24 })
    .$type<'queued' | 'held' | 'sent' | 'delivered' | 'read' | 'failed'>()
    .notNull(),
  attempts: smallint('attempts').notNull().default(0),
  nextAttemptAt: moment('next_attempt_at'),
  sentAt: moment('sent_at'),
  deliveredAt: moment('delivered_at'),
  readAt: moment('read_at'),
  fallbackNote: varchar('fallback_note', { length: 255 }),
  providerMessageId: varchar('provider_message_id', { length: 160 }),
  errorMessage: text('error_message'),
  sendKey: varchar('send_key', { length: 160 }),
  createdAt: time('created_at'),
});

export const messageTemplates = pgTable('message_templates', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  scopeKey: varchar('scope_key', { length: 32 }).notNull().default('account'),
  eventKey: varchar('event_key', { length: 48 }).notNull(),
  channel: varchar('channel', { length: 16 }).$type<'email' | 'whatsapp'>().notNull(),
  locale: varchar('locale', { length: 8 }).$type<'en' | 'id'>().notNull().default('en'),
  subject: varchar('subject', { length: 200 }),
  bodyTemplate: text('body_template').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  sendTime: varchar('send_time', { length: 5 }),
  updatedAt: time('updated_at'),
});

export const whatsappTemplates = pgTable('whatsapp_templates', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  metaTemplateId: varchar('meta_template_id', { length: 128 }),
  name: varchar('name', { length: 128 }).notNull(),
  category: varchar('category', { length: 24 })
    .$type<'utility' | 'marketing' | 'authentication'>()
    .notNull()
    .default('utility'),
  language: varchar('language', { length: 16 }).notNull().default('en'),
  status: varchar('status', { length: 24 })
    .$type<'approved' | 'pending' | 'rejected' | 'paused'>()
    .notNull()
    .default('pending'),
  headerMediaType: varchar('header_media_type', { length: 16 })
    .$type<'none' | 'image' | 'video' | 'document'>()
    .notNull()
    .default('none'),
  componentsJson: jsonb('components_json').$type<Record<string, unknown>>().notNull().default({}),
  lastSyncedAt: moment('last_synced_at'),
  createdAt: time('created_at'),
});

export const messageProviderWebhooks = pgTable('message_provider_webhooks', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  provider: varchar('provider', { length: 24 }).$type<'email' | 'whatsapp'>().notNull(),
  webhookTokenHash: char('webhook_token_hash', { length: 64 }).notNull(),
  webhookTokenEnc: text('webhook_token_enc').notNull(),
  signingSecretEnc: text('signing_secret_enc').notNull(),
  updatedAt: time('updated_at'),
});

export const exchangeRates = pgTable('exchange_rates', {
  currency: char('currency', { length: 3 }).primaryKey(),
  idrPerUnit: numeric('idr_per_unit', { precision: 20, scale: 8 }).notNull(),
  fetchedAt: moment('fetched_at').notNull(),
});

export const brandLogos = pgTable('brand_logos', {
  accountId: bigint('account_id', { mode: 'number' }).primaryKey(),
  image: bytes('image').notNull(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
});

export const guestTexts = pgTable('guest_texts', {
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  propertyId: bigint('property_id', { mode: 'number' }).notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  version: integer('version').notNull(),
  body: varchar('body', { length: 20000 }).notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
});

export const termsAcceptances = pgTable('terms_acceptances', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  version: varchar('version', { length: 24 }).notNull(),
  acceptedBy: bigint('accepted_by', { mode: 'number' }).notNull(),
  acceptedAt: moment('accepted_at').notNull().defaultNow(),
  body: text('body').notNull(),
});

const hotelBusiness = {
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  propertyId: bigint('property_id', { mode: 'number' }).notNull(),
};
const rupiah = (name: string) => bigint(name, { mode: 'number' });
const night = (name: string) => date(name, { mode: 'string' });
/** The texts of a room type in other languages (6.2.12). */
export type RoomTexts = {
  id?: { name?: string; short_description?: string; description?: string; before_you_book_notes?: string };
};

export const unitTypes = pgTable('unit_types', {
  id: id(),
  ...hotelBusiness,
  code: varchar('code', { length: 16 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  inventoryMode: varchar('inventory_mode', { length: 16 }).notNull(),
  shortDescription: varchar('short_description', { length: 240 }),
  description: varchar('description', { length: 5000 }),
  beforeYouBookNotes: varchar('before_you_book_notes', { length: 1000 }),
  bedrooms: smallint('bedrooms').notNull(),
  bathrooms: numeric('bathrooms', { precision: 3, scale: 1 }).notNull(),
  sizeSqm: integer('size_sqm'),
  bedSetup: varchar('bed_setup', { length: 120 }),
  guestsIncluded: smallint('guests_included').notNull(),
  maxGuests: smallint('max_guests').notNull(),
  baseRateIdr: rupiah('base_rate_idr').notNull(),
  extraGuestFeeIdr: rupiah('extra_guest_fee_idr').notNull().default(0),
  cleaningFeeIdr: rupiah('cleaning_fee_idr').notNull().default(0),
  defaultMinNights: smallint('default_min_nights').notNull().default(1),
  translations: jsonb('translations').$type<RoomTexts>().notNull().default({}),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
  rowVersion: integer('row_version').notNull().default(1),
});

export const units = pgTable('units', {
  id: id(),
  ...hotelBusiness,
  unitTypeId: bigint('unit_type_id', { mode: 'number' }).notNull(),
  code: varchar('code', { length: 16 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  floor: varchar('floor', { length: 16 }),
  floorRateIdr: rupiah('floor_rate_idr'),
  ceilingRateIdr: rupiah('ceiling_rate_idr'),
  bookableOnline: boolean('bookable_online').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
  rowVersion: integer('row_version').notNull().default(1),
});

export const unitLinks = pgTable('unit_links', {
  ...hotelBusiness,
  wholeUnitId: bigint('whole_unit_id', { mode: 'number' }).notNull(),
  partUnitId: bigint('part_unit_id', { mode: 'number' }).notNull(),
});

export const blocks = pgTable('blocks', {
  id: id(),
  ...hotelBusiness,
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  blockType: varchar('block_type', { length: 24 }).notNull(),
  startDate: night('start_date').notNull(),
  endDate: night('end_date').notNull(),
  note: varchar('note', { length: 200 }),
  createdBy: bigint('created_by', { mode: 'number' }),
  releasedAt: moment('released_at'),
  createdAt: time('created_at'),
});

export const unitNights = pgTable('unit_nights', {
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  nightDate: night('night_date').notNull(),
  kind: varchar('kind', { length: 16 }).$type<'hold' | 'confirmed' | 'block'>().notNull(),
  blockId: bigint('block_id', { mode: 'number' }),
  linkedUnitId: bigint('linked_unit_id', { mode: 'number' }),
  holdKind: varchar('hold_kind', { length: 24 }).$type<'web' | 'whatsapp_link' | 'option'>(),
  reservationItemId: bigint('reservation_item_id', { mode: 'number' }),
  holdExpiresAt: moment('hold_expires_at'),
  createdAt: time('created_at'),
});

export const policies = pgTable('policies', {
  id: id(),
  ...hotelBusiness,
  code: varchar('code', { length: 24 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  preset: varchar('preset', { length: 24 }).notNull(),
  windows: jsonb('windows').$type<{ days_before: number; refund_percent: number }[]>().notNull(),
  refundBasis: varchar('refund_basis', { length: 24 }).notNull().default('percent_of_paid'),
  depositPercent: smallint('deposit_percent').notNull(),
  balanceDueDays: smallint('balance_due_days').notNull(),
  description: varchar('description', { length: 1000 }).notNull(),
  translations: jsonb('translations').$type<{ id?: { description?: string } }>().notNull().default({}),
  rowVersion: integer('row_version').notNull().default(1),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const ratePlans = pgTable('rate_plans', {
  id: id(),
  ...hotelBusiness,
  policyId: bigint('policy_id', { mode: 'number' }).notNull(),
  parentRatePlanId: bigint('parent_rate_plan_id', { mode: 'number' }),
  code: varchar('code', { length: 16 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  derivationType: varchar('derivation_type', { length: 16 }).notNull(),
  derivationValue: rupiah('derivation_value').notNull().default(0),
  minNights: smallint('min_nights').notNull().default(1),
  maxNights: smallint('max_nights'),
  advancePurchaseMinDays: smallint('advance_purchase_min_days'),
  bookingFrom: night('booking_from'),
  bookingUntil: night('booking_until'),
  stayFrom: night('stay_from'),
  stayUntil: night('stay_until'),
  mealsIncluded: varchar('meals_included', { length: 32 }).notNull().default('none'),
  translations: jsonb('translations').$type<{ id?: { name?: string } }>().notNull().default({}),
  isPublic: boolean('is_public').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  rowVersion: integer('row_version').notNull().default(1),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const unitRatePlans = pgTable('unit_rate_plans', {
  ...hotelBusiness,
  ratePlanId: bigint('rate_plan_id', { mode: 'number' }).notNull(),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
});

export const seasons = pgTable('seasons', {
  rowVersion: integer('row_version').notNull().default(1),
  id: id(),
  ...hotelBusiness,
  name: varchar('name', { length: 80 }).notNull(),
  startDate: night('start_date').notNull(),
  endDate: night('end_date').notNull(),
  priority: smallint('priority').notNull().default(10),
  createdAt: time('created_at'),
});

export const seasonRates = pgTable('season_rates', {
  ...hotelBusiness,
  seasonId: bigint('season_id', { mode: 'number' }).notNull(),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  nightlyRateIdr: rupiah('nightly_rate_idr').notNull(),
  minNights: smallint('min_nights'),
});

export const dateOverrides = pgTable('date_overrides', {
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  nightDate: night('night_date').notNull(),
  nightlyRateIdr: rupiah('nightly_rate_idr'),
  minNights: smallint('min_nights'),
  minStayThrough: smallint('min_stay_through'),
  maxNights: smallint('max_nights'),
  closedToArrival: boolean('closed_to_arrival').notNull().default(false),
  closedToDeparture: boolean('closed_to_departure').notNull().default(false),
  stopSell: boolean('stop_sell').notNull().default(false),
  note: varchar('note', { length: 200 }),
  updatedAt: time('updated_at'),
});

export const ratePlanDateOverrides = pgTable('rate_plan_date_overrides', {
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  ratePlanId: bigint('rate_plan_id', { mode: 'number' }).notNull(),
  nightDate: night('night_date').notNull(),
  nightlyRateIdr: rupiah('nightly_rate_idr'),
  minNights: smallint('min_nights'),
  minStayThrough: smallint('min_stay_through'),
  maxNights: smallint('max_nights'),
  closedToArrival: boolean('closed_to_arrival').notNull().default(false),
  closedToDeparture: boolean('closed_to_departure').notNull().default(false),
  stopSell: boolean('stop_sell').notNull().default(false),
  note: varchar('note', { length: 200 }),
  updatedAt: time('updated_at'),
});

export const weekdayRules = pgTable('weekday_rules', {
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  weekday: smallint('weekday').notNull(),
  adjustmentType: varchar('adjustment_type', { length: 16 }).$type<'none' | 'percent' | 'fixed_idr'>().notNull(),
  adjustmentValue: rupiah('adjustment_value').notNull(),
  arrivalAllowed: boolean('arrival_allowed').notNull(),
  updatedAt: time('updated_at'),
});

export const houseRules = pgTable('house_rules', {
  ...hotelBusiness,
  version: integer('version').notNull(),
  content: varchar('content', { length: 20000 }).notNull(),
  contentId: varchar('content_id', { length: 20000 }),
  createdAt: time('created_at'),
});

export const addons = pgTable('addons', {
  id: id(),
  ...hotelBusiness,
  name: varchar('name', { length: 120 }).notNull(),
  description: varchar('description', { length: 500 }),
  pricingMode: varchar('pricing_mode', { length: 16 }).notNull(),
  priceIdr: rupiah('price_idr').notNull(),
  maxQuantity: smallint('max_quantity').notNull().default(10),
  translations: jsonb('translations').$type<{ id?: { name?: string; description?: string } }>().notNull().default({}),
  isPublic: boolean('is_public').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  rowVersion: integer('row_version').notNull().default(1),
  createdAt: time('created_at'),
});

export const promoCodes = pgTable('promo_codes', {
  id: id(),
  ...hotelBusiness,
  code: varchar('code', { length: 40 }).notNull(),
  discountType: varchar('discount_type', { length: 16 }).notNull(),
  discountValue: rupiah('discount_value').notNull(),
  minNights: smallint('min_nights').notNull().default(1),
  validFrom: night('valid_from'),
  validUntil: night('valid_until'),
  stayFrom: night('stay_from'),
  stayUntil: night('stay_until'),
  maxUses: integer('max_uses'),
  usesCount: integer('uses_count').notNull().default(0),
  roomIds: bigint('room_ids', { mode: 'number' }).array().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  rowVersion: integer('row_version').notNull().default(1),
  createdAt: time('created_at'),
});

export const unitPhotos = pgTable('unit_photos', {
  id: id(),
  ...hotelBusiness,
  unitTypeId: bigint('unit_type_id', { mode: 'number' }),
  unitId: bigint('unit_id', { mode: 'number' }),
  position: smallint('position').notNull(),
  altText: varchar('alt_text', { length: 160 }).notNull(),
  originalKey: varchar('original_key', { length: 80 }).notNull(),
  key1600: varchar('key_1600', { length: 80 }).notNull(),
  key800: varchar('key_800', { length: 80 }).notNull(),
  key400: varchar('key_400', { length: 80 }).notNull(),
  createdAt: time('created_at'),
});

export const searchLogs = pgTable('search_logs', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  unitId: bigint('unit_id', { mode: 'number' }),
  checkIn: night('check_in').notNull(),
  checkOut: night('check_out').notNull(),
  nights: smallint('nights').notNull(),
  adults: smallint('adults').notNull(),
  children: smallint('children').notNull().default(0),
  result: varchar('result', { length: 24 }).$type<'available' | 'none_available'>().notNull(),
  locale: varchar('locale', { length: 8 }),
  displayCurrency: char('display_currency', { length: 3 }),
  createdAt: time('created_at'),
});

export const guests = pgTable('guests', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  fullName: varchar('full_name', { length: 160 }).notNull(),
  email: varchar('email', { length: 190 }),
  whatsappE164: varchar('whatsapp_e164', { length: 24 }),
  countryCode: char('country_code', { length: 2 }),
  preferredLocale: varchar('preferred_locale', { length: 8 }).notNull().default('en'),
  marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
  marketingOptedOutAt: moment('marketing_opted_out_at'),
  marketingStopTokenHash: char('marketing_stop_token_hash', { length: 64 }),
  marketingStopTokenEnc: text('marketing_stop_token_enc'),
  emailBouncedAt: moment('email_bounced_at'),
  emailBounceReason: varchar('email_bounce_reason', { length: 255 }),
  whatsappBouncedAt: moment('whatsapp_bounced_at'),
  status: varchar('status', { length: 24 }).$type<'none' | 'vip' | 'do_not_book'>().notNull().default('none'),
  notes: text('notes'),
  anonymizedAt: moment('anonymized_at'),
  mergedIntoId: bigint('merged_into_id', { mode: 'number' }),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const referenceNumbers = pgTable('reference_numbers', {
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  year: smallint('year').notNull(),
  lastSequence: integer('last_sequence').notNull().default(0),
});

export const reservations = pgTable('reservations', {
  id: id(),
  ...hotelBusiness,
  guestId: bigint('guest_id', { mode: 'number' }).notNull(),
  promoCodeId: bigint('promo_code_id', { mode: 'number' }),
  reference: varchar('reference', { length: 32 }).notNull(),
  source: varchar('source', { length: 24 }).notNull().default('website'),
  status: varchar('status', { length: 32 }).notNull(),
  paymentStatus: varchar('payment_status', { length: 24 }).notNull().default('unpaid'),
  holdKind: varchar('hold_kind', { length: 24 }).$type<'web' | 'whatsapp_link' | 'option'>(),
  holdExpiresAt: moment('hold_expires_at'),
  currency: char('currency', { length: 3 }).notNull().default('IDR'),
  displayCurrency: char('display_currency', { length: 3 }).notNull().default('IDR'),
  fxRateSnapshot: numeric('fx_rate_snapshot', { precision: 18, scale: 8 }),
  subtotalIdr: rupiah('subtotal_idr').notNull().default(0),
  discountIdr: rupiah('discount_idr').notNull().default(0),
  addonsIdr: rupiah('addons_idr').notNull().default(0),
  serviceChargeIdr: rupiah('service_charge_idr').notNull().default(0),
  taxIdr: rupiah('tax_idr').notNull().default(0),
  totalIdr: rupiah('total_idr').notNull().default(0),
  amountDueNowIdr: rupiah('amount_due_now_idr').notNull().default(0),
  priceSnapshot: jsonb('price_snapshot').$type<Record<string, unknown>>().notNull(),
  policySnapshot: jsonb('policy_snapshot').$type<Record<string, unknown>>().notNull(),
  originalRefundDeadlineAt: moment('original_refund_deadline_at'),
  arrivalTime: varchar('arrival_time', { length: 16 }),
  specialRequests: text('special_requests'),
  stayPortalTokenHash: varchar('stay_portal_token_hash', { length: 128 }),
  confirmedAt: moment('confirmed_at'),
  cancelledAt: moment('cancelled_at'),
  cancelReason: text('cancel_reason'),
  createdBy: bigint('created_by', { mode: 'number' }),
  linkVersion: smallint('link_version').notNull().default(1),
  sourceTags: jsonb('source_tags').$type<Record<string, string>>().notNull().default({}),
  rowVersion: integer('row_version').notNull().default(1),
  visitId: uuid('visit_id'),
  guestTextVersions: jsonb('guest_text_versions').$type<Record<string, string>>().notNull().default({}),
  paymentReminderSentAt: moment('payment_reminder_sent_at'),
  queuedAt: moment('queued_at'),
  expectedCheckoutTime: varchar('expected_checkout_time', { length: 16 }),
  folioState: varchar('folio_state', { length: 20 })
    .$type<'open' | 'open_post_stay' | 'closed'>()
    .notNull()
    .default('open'),
  allowPreStayCharges: boolean('allow_pre_stay_charges').notNull().default(false),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const reservationItems = pgTable('reservation_items', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  reservationId: bigint('reservation_id', { mode: 'number' }).notNull(),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  unitTypeId: bigint('unit_type_id', { mode: 'number' }),
  roomAssignedAt: moment('room_assigned_at'),
  roomLocked: boolean('room_locked').notNull().default(false),
  roomLockReason: varchar('room_lock_reason', { length: 200 }),
  ratePlanId: bigint('rate_plan_id', { mode: 'number' }),
  status: varchar('status', { length: 16 }).$type<'active' | 'released'>().notNull().default('active'),
  checkIn: night('check_in').notNull(),
  checkOut: night('check_out').notNull(),
  nights: smallint('nights').notNull(),
  adults: smallint('adults').notNull(),
  children: smallint('children').notNull().default(0),
  childAges: smallint('child_ages').array().notNull().default([]),
  accommodationIdr: rupiah('accommodation_idr').notNull().default(0),
  extraGuestIdr: rupiah('extra_guest_idr').notNull().default(0),
  cleaningIdr: rupiah('cleaning_idr').notNull().default(0),
  discountIdr: rupiah('discount_idr').notNull().default(0),
  nightlyBreakdown: jsonb('nightly_breakdown').$type<{ date: string; price_idr: number }[]>().notNull().default([]),
});

export const reservationItemNights = pgTable('reservation_item_nights', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  reservationItemId: bigint('reservation_item_id', { mode: 'number' }).notNull(),
  nightDate: night('night_date').notNull(),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  unitTypeId: bigint('unit_type_id', { mode: 'number' }),
  ratePlanId: bigint('rate_plan_id', { mode: 'number' }),
  adults: smallint('adults').notNull(),
  children: smallint('children').notNull().default(0),
  rateIdr: rupiah('rate_idr').notNull().default(0),
  extraGuestIdr: rupiah('extra_guest_idr').notNull().default(0),
  createdAt: time('created_at'),
});

export const reservationAddons = pgTable('reservation_addons', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  reservationId: bigint('reservation_id', { mode: 'number' }).notNull(),
  addonId: bigint('addon_id', { mode: 'number' }),
  nameSnapshot: varchar('name_snapshot', { length: 160 }).notNull(),
  pricingMode: varchar('pricing_mode', { length: 16 }).$type<'per_stay' | 'per_night' | 'per_guest'>().notNull(),
  unitPriceIdr: rupiah('unit_price_idr').notNull(),
  quantity: smallint('quantity').notNull(),
  totalIdr: rupiah('total_idr').notNull(),
});

export const paymentSchedules = pgTable('payment_schedules', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  reservationId: bigint('reservation_id', { mode: 'number' }).notNull(),
  sequence: smallint('sequence').notNull(),
  label: varchar('label', { length: 80 }).notNull(),
  amountIdr: rupiah('amount_idr').notNull(),
  dueDate: night('due_date').notNull(),
  status: varchar('status', { length: 24 })
    .$type<'pending' | 'paid' | 'cancelled' | 'waived'>()
    .notNull()
    .default('pending'),
  paidAt: moment('paid_at'),
  reminder3dSentAt: moment('reminder_3d_sent_at'),
  reminderDueSentAt: moment('reminder_due_sent_at'),
  overdueAlertSentAt: moment('overdue_alert_sent_at'),
});

export const idempotencyKeys = pgTable('idempotency_keys', {
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  endpoint: varchar('endpoint', { length: 32 }).notNull(),
  key: varchar('key', { length: 80 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  responseStatus: smallint('response_status'),
  responseBody: jsonb('response_body').$type<Record<string, unknown>>(),
  createdAt: time('created_at'),
});

export const consents = pgTable('consents', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  guestId: bigint('guest_id', { mode: 'number' }).notNull(),
  reservationId: bigint('reservation_id', { mode: 'number' }),
  propertyId: bigint('property_id', { mode: 'number' }),
  type: varchar('type', { length: 16 }).$type<'terms' | 'marketing' | 'house_rules' | 'whatsapp'>().notNull(),
  textVersion: varchar('text_version', { length: 40 }).notNull(),
  ipAddress: inet('ip_address'),
  source: varchar('source', { length: 16 }),
  recordedBy: bigint('recorded_by', { mode: 'number' }),
  createdAt: time('created_at'),
});

export const paymentGateways = pgTable('payment_gateways', {
  code: varchar('code', { length: 24 }).primaryKey(),
  name: varchar('name', { length: 60 }).notNull(),
  keyFields: text('key_fields').array().notNull(),
  isActive: boolean('is_active').notNull().default(true),
});

export const paymentGatewayKeys = pgTable('payment_gateway_keys', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  gatewayCode: varchar('gateway_code', { length: 24 }).notNull(),
  environment: varchar('environment', { length: 16 }).$type<'sandbox' | 'production'>().notNull().default('sandbox'),
  keysEnc: text('keys_enc').notNull(),
  keyHints: jsonb('key_hints').$type<Record<string, string>>().notNull().default({}),
  webhookSecretEnc: text('webhook_secret_enc').notNull(),
  webhookTokenHash: char('webhook_token_hash', { length: 64 }).notNull(),
  lastTestedAt: moment('last_tested_at'),
  lastTestOk: boolean('last_test_ok'),
  lastTestMessage: text('last_test_message'),
  lastTestEnvironment: varchar('last_test_environment', { length: 16 }).$type<'sandbox' | 'production'>(),
  updatedAt: time('updated_at'),
});

export const payments = pgTable('payments', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  reservationId: bigint('reservation_id', { mode: 'number' }).notNull(),
  paymentScheduleId: bigint('payment_schedule_id', { mode: 'number' }),
  coveredScheduleIds: bigint('covered_schedule_ids', { mode: 'number' }).array().notNull().default([]),
  invoiceNumber: varchar('invoice_number', { length: 64 }).notNull(),
  provider: varchar('provider', { length: 24 }).notNull(),
  method: varchar('method', { length: 32 }).notNull().default('online'),
  amountIdr: rupiah('amount_idr').notNull(),
  status: varchar('status', { length: 24 })
    .$type<'pending' | 'paid' | 'expired' | 'failed' | 'superseded'>()
    .notNull()
    .default('pending'),
  checkoutUrl: text('checkout_url'),
  expiresAt: moment('expires_at'),
  providerTxnId: varchar('provider_txn_id', { length: 128 }),
  rawWebhookPayload: jsonb('raw_webhook_payload').$type<Record<string, unknown>>(),
  paidAt: moment('paid_at'),
  recordedBy: bigint('recorded_by', { mode: 'number' }),
  statusChecksDone: smallint('status_checks_done').notNull().default(0),
  createdAt: time('created_at'),
});

export const chargeCategories = pgTable('charge_categories', {
  id: id(),
  ...hotelBusiness,
  code: varchar('code', { length: 24 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  taxProfile: varchar('tax_profile', { length: 24 })
    .$type<'pbjt_service' | 'ppn_vat' | 'exempt'>()
    .notNull()
    .default('pbjt_service'),
  defaultWindow: char('default_window', { length: 1 }).$type<'A' | 'B' | 'C'>().notNull().default('B'),
  isPaidOut: boolean('is_paid_out').notNull().default(false),
  allowedRoles: text('allowed_roles').array().notNull().default(['owner', 'manager', 'reservations', 'accountant']),
  maxAmountIdr: rupiah('max_amount_idr'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const folioLines = pgTable('folio_lines', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  reservationId: bigint('reservation_id', { mode: 'number' }).notNull(),
  folioWindow: char('folio_window', { length: 1 }).$type<'A' | 'B' | 'C'>().notNull().default('A'),
  businessDate: night('business_date').notNull(),
  ledgerType: varchar('ledger_type', { length: 16 }).$type<'deposit' | 'guest' | 'ar'>().notNull().default('guest'),
  earnedNightDate: night('earned_night_date'),
  chargeCategoryId: bigint('charge_category_id', { mode: 'number' }),
  lineType: varchar('line_type', { length: 24 })
    .$type<'charge' | 'service_charge' | 'tax' | 'discount' | 'payment' | 'refund' | 'adjustment' | 'paid_out'>()
    .notNull(),
  category: varchar('category', { length: 40 }).notNull(),
  description: varchar('description', { length: 255 }).notNull(),
  amountIdr: rupiah('amount_idr').notNull(),
  method: varchar('method', { length: 32 }),
  paymentId: bigint('payment_id', { mode: 'number' }),
  receiptNumber: varchar('receipt_number', { length: 32 }),
  reversesFolioLineId: bigint('reverses_folio_line_id', { mode: 'number' }),
  reason: varchar('reason', { length: 500 }),
  createdBy: bigint('created_by', { mode: 'number' }),
  createdAt: time('created_at'),
});

export const refunds = pgTable('refunds', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  reservationId: bigint('reservation_id', { mode: 'number' }).notNull(),
  paymentId: bigint('payment_id', { mode: 'number' }),
  policyTierApplied: varchar('policy_tier_applied', { length: 80 }),
  calculatedRefundableIdr: rupiah('calculated_refundable_idr').notNull().default(0),
  approvedAmountIdr: rupiah('approved_amount_idr'),
  method: varchar('method', { length: 32 }).notNull().default('bank_transfer'),
  status: varchar('status', { length: 24 })
    .$type<'pending' | 'approved' | 'processed' | 'rejected'>()
    .notNull()
    .default('pending'),
  reason: text('reason').notNull(),
  referenceNote: varchar('reference_note', { length: 190 }),
  approvedBy: bigint('approved_by', { mode: 'number' }),
  processedAt: moment('processed_at'),
  createdAt: time('created_at'),
});

export const bookingRequests = pgTable('booking_requests', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  reservationId: bigint('reservation_id', { mode: 'number' }).notNull(),
  type: varchar('type', { length: 16 }).$type<'cancel' | 'change'>().notNull(),
  message: varchar('message', { length: 1000 }).notNull(),
  status: varchar('status', { length: 16 }).$type<'open' | 'done' | 'declined'>().notNull().default('open'),
  requestedDate: night('requested_date').notNull(),
  reply: varchar('reply', { length: 1000 }),
  closedBy: bigint('closed_by', { mode: 'number' }),
  closedAt: moment('closed_at'),
  createdAt: time('created_at'),
});

export const guestUsers = pgTable('guest_users', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  fullName: varchar('full_name', { length: 160 }).notNull(),
  email: varchar('email', { length: 190 }).notNull(),
  passwordHash: text('password_hash'),
  googleSub: varchar('google_sub', { length: 128 }),
  whatsappE164: varchar('whatsapp_e164', { length: 24 }),
  emailVerifiedAt: moment('email_verified_at'),
  whatsappVerifiedAt: moment('whatsapp_verified_at'),
  preferredLocale: varchar('preferred_locale', { length: 8 }).notNull().default('en'),
  passwordChangedAt: time('password_changed_at'),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const guestSessions = pgTable('guest_sessions', {
  id: varchar('id', { length: 128 }).primaryKey(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  guestUserId: bigint('guest_user_id', { mode: 'number' }).notNull(),
  passwordSig: varchar('password_sig', { length: 64 }).notNull(),
  ipAddress: inet('ip_address'),
  userAgent: text('user_agent'),
  expiresAt: moment('expires_at').notNull(),
  lastActiveAt: time('last_active_at'),
});

export const receiptNumbers = pgTable('receipt_numbers', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  year: smallint('year').notNull(),
  lastSequence: integer('last_sequence').notNull().default(0),
});

export const staffAlerts = pgTable('staff_alerts', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  propertyId: bigint('property_id', { mode: 'number' }),
  reservationId: bigint('reservation_id', { mode: 'number' }),
  alertType: varchar('alert_type', { length: 40 }).notNull(),
  department: varchar('department', { length: 24 }),
  severity: varchar('severity', { length: 16 })
    .$type<'low' | 'medium' | 'high' | 'critical'>()
    .notNull()
    .default('high'),
  title: varchar('title', { length: 160 }).notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  status: varchar('status', { length: 16 }).$type<'open' | 'resolved'>().notNull().default('open'),
  createdAt: time('created_at'),
  resolvedAt: moment('resolved_at'),
  resolvedBy: bigint('resolved_by', { mode: 'number' }),
});

export const departmentNotificationRules = pgTable('department_notification_rules', {
  id: id(),
  ...hotelBusiness,
  department: varchar('department', { length: 24 }).notNull(),
  notifyRoles: text('notify_roles').array().notNull().default([]),
  extraEmails: text('extra_emails').array().notNull().default([]),
  whatsappE164: varchar('whatsapp_e164', { length: 24 }),
  quietHoursStart: clock('quiet_hours_start').notNull().default('22:00'),
  quietHoursEnd: clock('quiet_hours_end').notNull().default('07:00'),
  slaMinutesOverride: smallint('sla_minutes_override'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const departmentIssues = pgTable('department_issues', {
  id: id(),
  ...hotelBusiness,
  reservationId: bigint('reservation_id', { mode: 'number' }),
  unitId: bigint('unit_id', { mode: 'number' }),
  source: varchar('source', { length: 24 }).notNull(),
  sourceRef: varchar('source_ref', { length: 120 }),
  category: varchar('category', { length: 32 }).notNull(),
  department: varchar('department', { length: 24 }).notNull(),
  notifyDepartments: text('notify_departments').array().notNull().default([]),
  severity: varchar('severity', { length: 16 }).notNull().default('normal'),
  title: varchar('title', { length: 160 }).notNull(),
  summary: text('summary').notNull().default(''),
  status: varchar('status', { length: 20 }).notNull().default('open'),
  slaDueAt: moment('sla_due_at').notNull(),
  notifyAfterAt: moment('notify_after_at').notNull(),
  notifiedAt: moment('notified_at'),
  escalatedAt: moment('escalated_at'),
  acknowledgedBy: bigint('acknowledged_by', { mode: 'number' }),
  acknowledgedAt: moment('acknowledged_at'),
  resolvedBy: bigint('resolved_by', { mode: 'number' }),
  resolvedAt: moment('resolved_at'),
  createdBy: bigint('created_by', { mode: 'number' }),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const iotIntegrations = pgTable('iot_integrations', {
  id: id(),
  ...hotelBusiness,
  provider: varchar('provider', { length: 24 }).notNull(),
  credentialsEnc: text('credentials_enc').notNull(),
  keyHints: jsonb('key_hints').$type<Record<string, string>>().notNull().default({}),
  webhookSecretEnc: text('webhook_secret_enc').notNull(),
  webhookTokenHash: char('webhook_token_hash', { length: 64 }).notNull(),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  lastHeartbeatAt: moment('last_heartbeat_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const iotUnitDevices = pgTable('iot_unit_devices', {
  id: id(),
  ...hotelBusiness,
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  integrationId: bigint('integration_id', { mode: 'number' }).notNull(),
  deviceKind: varchar('device_kind', { length: 24 }).notNull(),
  externalDeviceId: varchar('external_device_id', { length: 120 }).notNull(),
  label: varchar('label', { length: 120 }).notNull(),
  offlineFallbackPinEnc: text('offline_fallback_pin_enc'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const iotCommands = pgTable('iot_commands', {
  id: id(),
  ...hotelBusiness,
  reservationId: bigint('reservation_id', { mode: 'number' }),
  unitId: bigint('unit_id', { mode: 'number' }).notNull(),
  deviceId: bigint('device_id', { mode: 'number' }).notNull(),
  integrationId: bigint('integration_id', { mode: 'number' }).notNull(),
  commandType: varchar('command_type', { length: 24 }).notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull(),
  payloadRedacted: jsonb('payload_redacted').$type<Record<string, unknown>>().notNull().default({}),
  status: varchar('status', { length: 16 }).notNull().default('pending'),
  attempts: smallint('attempts').notNull().default(0),
  nextAttemptAt: time('next_attempt_at'),
  externalRef: varchar('external_ref', { length: 160 }),
  lastError: varchar('last_error', { length: 240 }),
  createdBy: bigint('created_by', { mode: 'number' }),
  createdAt: time('created_at'),
  completedAt: moment('completed_at'),
  updatedAt: time('updated_at'),
});
