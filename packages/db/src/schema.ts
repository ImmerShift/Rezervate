// Table shapes for queries. The SQL files in ../migrations make the tables.
import {
  bigint,
  boolean,
  char,
  time as clock,
  customType,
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
