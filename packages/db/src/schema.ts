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
  channel: varchar('channel', { length: 24 }).notNull(),
  recipient: varchar('recipient', { length: 190 }).notNull(),
  templateKey: varchar('template_key', { length: 64 }),
  status: varchar('status', { length: 24 }).notNull(),
  providerMessageId: varchar('provider_message_id', { length: 160 }),
  errorMessage: text('error_message'),
  createdAt: time('created_at'),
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
