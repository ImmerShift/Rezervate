import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { getTableColumns, getTableName, sql } from 'drizzle-orm';
import { assertSafeDatabaseUser, canPassRowRules } from './pool.ts';
import {
  accounts,
  activityLogs,
  addons,
  authTokens,
  blocks,
  bookingRequests,
  brandLogos,
  chargeCategories,
  consents,
  dateOverrides,
  departmentIssues,
  departmentNotificationRules,
  exchangeRates,
  folioLines,
  guestSessions,
  guests,
  guestTexts,
  guestUsers,
  houseRules,
  idempotencyKeys,
  iotCommands,
  iotIntegrations,
  iotUnitDevices,
  messageLogs,
  messageProviderWebhooks,
  messageTemplates,
  paymentGatewayKeys,
  paymentGateways,
  paymentSchedules,
  payments,
  policies,
  promoCodes,
  properties,
  ratePlanDateOverrides,
  ratePlans,
  receiptNumbers,
  referenceNumbers,
  refunds,
  reservationAddons,
  reservationItemNights,
  reservationItems,
  reservations,
  searchLogs,
  seasonRates,
  seasons,
  staffAlerts,
  termsAcceptances,
  unitLinks,
  unitNights,
  unitPhotos,
  unitRatePlans,
  units,
  unitTypes,
  userSessions,
  users,
  weekdayRules,
  whatsappTemplates,
} from './schema.ts';
import { findAccountByHost, parseHost, withAccount } from './tenant.ts';
import { createTestDatabase } from './testing.ts';

// Tables that hold no hotel data. Add a table here only with the reason.
const NOT_HOTEL_DATA = new Map([
  ['schema_migrations', 'the record of database changes'],
  ['exchange_rates', 'public market rates, the same for each business'],
  ['payment_gateways', 'catalog of supported payment gateways, shared across businesses'],
]);

// For each table with hotel data: a change with a fixed value, and a new row for a given business.
// A new table needs an entry here, or the test fails (24.2.4).
const ATTACKS: Record<string, { change: string; add: (business: number) => string }> = {
  accounts: {
    change: "name = 'changed'",
    add: (business) => `INSERT INTO accounts (id, slug, name) VALUES (${business + 1000}, 'new', 'New')`,
  },
  properties: {
    change: "name = 'changed'",
    add: (business) => `INSERT INTO properties (account_id, code, name, slug) VALUES (${business}, 'X', 'X', 'x')`,
  },
  users: {
    change: "name = 'changed'",
    add: (business) =>
      `INSERT INTO users (account_id, name, email, role) VALUES (${business}, 'X', 'x@example.test', 'owner')`,
  },
  brand_logos: {
    change: 'updated_at = NOW()',
    add: (business) => `INSERT INTO brand_logos (account_id, image) VALUES (${business}, '\\x00')`,
  },
  guest_texts: {
    change: "body = 'changed'",
    add: (business) =>
      `INSERT INTO guest_texts (account_id, property_id, kind, version, body) VALUES (${business}, 1, 'terms', 9, 'x')`,
  },
  terms_acceptances: {
    change: "version = 'changed'",
    add: (business) =>
      `INSERT INTO terms_acceptances (account_id, version, accepted_by, body) VALUES (${business}, 'x', 1000, 'x')`,
  },
  unit_types: {
    change: "name = 'changed'",
    add: (business) =>
      `INSERT INTO unit_types (account_id, property_id, code, name, inventory_mode, bedrooms, bathrooms,
         guests_included, max_guests, base_rate_idr)
       VALUES (${business}, 1, 'XX', 'X', 'pooled', 1, 1, 1, 1, 10000)`,
  },
  units: {
    change: "name = 'changed'",
    add: (business) =>
      `INSERT INTO units (account_id, property_id, unit_type_id, code, name) VALUES (${business}, 1, 1, 'XX', 'X')`,
  },
  unit_links: {
    change: 'whole_unit_id = whole_unit_id',
    add: (business) =>
      `INSERT INTO unit_links (account_id, property_id, whole_unit_id, part_unit_id) VALUES (${business}, 1, 1, 99)`,
  },
  blocks: {
    change: "note = 'changed'",
    add: (business) =>
      `INSERT INTO blocks (account_id, property_id, unit_id, block_type, start_date, end_date)
       VALUES (${business}, 1, 1, 'closed', '2031-01-01', '2031-01-02')`,
  },
  unit_nights: {
    change: 'created_at = NOW()',
    add: (business) =>
      `INSERT INTO unit_nights (account_id, unit_id, night_date, kind) VALUES (${business}, 1, '2031-01-01', 'hold')`,
  },
  policies: {
    change: "name = 'changed'",
    add: (business) =>
      `INSERT INTO policies (account_id, property_id, code, name, preset, windows, deposit_percent, balance_due_days, description)
       VALUES (${business}, 1, 'X', 'X', 'custom', '[]', 0, 0, 'x')`,
  },
  rate_plans: {
    change: "name = 'changed'",
    add: (business) =>
      `INSERT INTO rate_plans (account_id, property_id, policy_id, code, name, derivation_type)
       VALUES (${business}, 1, 1, 'XX', 'X', 'none')`,
  },
  unit_rate_plans: {
    change: 'unit_id = unit_id',
    add: (business) =>
      `INSERT INTO unit_rate_plans (account_id, property_id, rate_plan_id, unit_id) VALUES (${business}, 1, 1, 99)`,
  },
  seasons: {
    change: "name = 'changed'",
    add: (business) =>
      `INSERT INTO seasons (account_id, property_id, name, start_date, end_date)
       VALUES (${business}, 1, 'X', '2031-01-01', '2031-01-02')`,
  },
  season_rates: {
    change: 'min_nights = 1',
    add: (business) =>
      `INSERT INTO season_rates (account_id, property_id, season_id, unit_id, nightly_rate_idr) VALUES (${business}, 1, 1, 99, 0)`,
  },
  date_overrides: {
    change: "note = 'changed'",
    add: (business) =>
      `INSERT INTO date_overrides (account_id, unit_id, night_date) VALUES (${business}, 1, '2031-01-01')`,
  },
  rate_plan_date_overrides: {
    change: "note = 'changed'",
    add: (business) =>
      `INSERT INTO rate_plan_date_overrides (account_id, unit_id, rate_plan_id, night_date)
       VALUES (${business}, 1, 1, '2031-01-01')`,
  },
  weekday_rules: {
    change: 'arrival_allowed = false',
    add: (business) =>
      `INSERT INTO weekday_rules (account_id, unit_id, weekday, adjustment_type, adjustment_value, arrival_allowed)
       VALUES (${business}, 1, 2, 'none', 0, true)`,
  },
  house_rules: {
    change: "content = 'changed'",
    add: (business) =>
      `INSERT INTO house_rules (account_id, property_id, version, content) VALUES (${business}, 1, 9, 'x')`,
  },
  addons: {
    change: "name = 'changed'",
    add: (business) =>
      `INSERT INTO addons (account_id, property_id, name, pricing_mode, price_idr) VALUES (${business}, 1, 'x', 'per_stay', 0)`,
  },
  promo_codes: {
    change: 'is_active = false',
    add: (business) =>
      `INSERT INTO promo_codes (account_id, property_id, code, discount_type, discount_value)
       VALUES (${business}, 1, 'XXX', 'percent', 1)`,
  },
  unit_photos: {
    change: "alt_text = 'changed'",
    add: (business) =>
      `INSERT INTO unit_photos (account_id, property_id, unit_id, position, alt_text, original_key, key_1600, key_800, key_400)
       VALUES (${business}, 1, 1, 1, 'xxx', 'x', 'x', 'x', 'x')`,
  },
  user_sessions: {
    change: "user_agent = 'changed'",
    add: (business) =>
      `INSERT INTO user_sessions (id, account_id, user_id, password_sig, expires_at)
       VALUES ('x', ${business}, 1, 'x', NOW())`,
  },
  user_photos: {
    change: 'updated_at = NOW()',
    add: (business) => `INSERT INTO user_photos (user_id, account_id, image) VALUES (1000, ${business}, '\\x00')`,
  },
  auth_verification_tokens: {
    change: 'attempts = 1',
    add: (business) =>
      `INSERT INTO auth_verification_tokens (account_id, guard_scope, purpose, target_identifier, token_hash, expires_at)
       VALUES (${business}, 'staff', 'email_2fa', 'x', 'x', NOW())`,
  },
  message_logs: {
    change: "status = 'sent'",
    add: (business) =>
      `INSERT INTO message_logs (account_id, channel, recipient, status) VALUES (${business}, 'email', 'x', 'sent')`,
  },
  message_templates: {
    change: "body_template = 'changed'",
    add: (business) =>
      `INSERT INTO message_templates (account_id, scope_key, event_key, channel, locale, body_template)
       VALUES (${business}, 'account', 'M03', 'email', 'en', 'x')`,
  },
  whatsapp_templates: {
    change: "status = 'approved'",
    add: (business) =>
      `INSERT INTO whatsapp_templates (account_id, name, category, language, status)
       VALUES (${business}, 'M03', 'utility', 'en', 'pending')`,
  },
  message_provider_webhooks: {
    change: 'updated_at = NOW()',
    add: (business) =>
      `INSERT INTO message_provider_webhooks (account_id, provider, webhook_token_hash, webhook_token_enc, signing_secret_enc)
       VALUES (${business}, 'whatsapp', '${'c'.repeat(64)}', 'x', 'x')`,
  },
  activity_logs: {
    change: "action = 'changed'",
    add: (business) => `INSERT INTO activity_logs (account_id, action, subject_type) VALUES (${business}, 'x', 'x')`,
  },
  search_logs: {
    change: "result = 'none_available'",
    add: (business) =>
      `INSERT INTO search_logs (account_id, check_in, check_out, nights, adults, children, result)
       VALUES (${business}, '2030-01-01', '2030-01-03', 2, 2, 0, 'available')`,
  },
  guests: {
    change: "full_name = 'changed'",
    add: (business) => `INSERT INTO guests (account_id, full_name) VALUES (${business}, 'X')`,
  },
  reference_numbers: {
    change: 'last_sequence = last_sequence + 1',
    add: (business) => `INSERT INTO reference_numbers (account_id, year, last_sequence) VALUES (${business}, 2031, 1)`,
  },
  reservations: {
    change: "cancel_reason = 'changed'",
    add: (business) =>
      `INSERT INTO reservations (account_id, property_id, guest_id, reference, status, price_snapshot, policy_snapshot)
       VALUES (${business}, 1, 1, 'X-2031-00001', 'confirmed', '{}'::jsonb, '{}'::jsonb)`,
  },
  reservation_items: {
    change: 'adults = 2',
    add: (business) =>
      `INSERT INTO reservation_items (account_id, reservation_id, unit_id, check_in, check_out, nights, adults)
       VALUES (${business}, 1, 1, '2031-01-01', '2031-01-02', 1, 1)`,
  },
  reservation_item_nights: {
    change: 'adults = 2',
    add: (business) =>
      `INSERT INTO reservation_item_nights (account_id, reservation_item_id, night_date, unit_id, adults)
       VALUES (${business}, 1, '2031-01-01', 1, 1)`,
  },
  reservation_addons: {
    change: "name_snapshot = 'changed'",
    add: (business) =>
      `INSERT INTO reservation_addons (account_id, reservation_id, name_snapshot, pricing_mode, unit_price_idr, quantity, total_idr)
       VALUES (${business}, 1, 'X', 'per_stay', 1000, 1, 1000)`,
  },
  payment_schedules: {
    change: "label = 'changed'",
    add: (business) =>
      `INSERT INTO payment_schedules (account_id, reservation_id, sequence, label, amount_idr, due_date)
       VALUES (${business}, 1, 2, 'X', 1000, '2031-01-01')`,
  },
  idempotency_keys: {
    change: 'response_status = 200',
    add: (business) =>
      `INSERT INTO idempotency_keys (account_id, endpoint, key, request_hash)
       VALUES (${business}, 'A05', 'other-key', '0000000000000000000000000000000000000000000000000000000000000000')`,
  },
  consents: {
    change: "text_version = 'changed'",
    add: (business) =>
      `INSERT INTO consents (account_id, guest_id, type, text_version) VALUES (${business}, 1, 'terms', 'v1')`,
  },
  payment_gateway_keys: {
    change: "environment = 'production'",
    add: (business) =>
      `INSERT INTO payment_gateway_keys (account_id, gateway_code, keys_enc, webhook_secret_enc, webhook_token_hash)
       VALUES (${business}, 'midtrans', 'x', 'x', '${'a'.repeat(64)}')`,
  },
  payments: {
    change: "status = 'expired'",
    add: (business) =>
      `INSERT INTO payments (account_id, reservation_id, invoice_number, provider, amount_idr)
       VALUES (${business}, 1, 'X-INV-1', 'xendit', 10000)`,
  },
  charge_categories: {
    change: "name = 'changed'",
    add: (business) =>
      `INSERT INTO charge_categories (account_id, property_id, code, name) VALUES (${business}, 1, 'SPA', 'Spa')`,
  },
  folio_lines: {
    change: "description = 'changed'",
    add: (business) =>
      `INSERT INTO folio_lines (account_id, reservation_id, business_date, line_type, category, description, amount_idr)
       VALUES (${business}, 1, '2031-01-01', 'charge', 'room', 'X', 10000)`,
  },
  refunds: {
    change: "reason = 'changed'",
    add: (business) =>
      `INSERT INTO refunds (account_id, reservation_id, calculated_refundable_idr, reason)
       VALUES (${business}, 1, 10000, 'X')`,
  },
  booking_requests: {
    change: "message = 'changed'",
    add: (business) =>
      `INSERT INTO booking_requests (account_id, reservation_id, type, message, requested_date)
       VALUES (${business}, 1, 'change', 'Need extra bed', '2031-01-01')`,
  },
  guest_users: {
    change: "full_name = 'changed'",
    add: (business) =>
      `INSERT INTO guest_users (account_id, full_name, email) VALUES (${business}, 'X', 'gu-new@example.test')`,
  },
  guest_sessions: {
    change: "user_agent = 'changed'",
    add: (business) =>
      `INSERT INTO guest_sessions (id, account_id, guest_user_id, password_sig, expires_at)
       VALUES ('gs-x', ${business}, 1, 'x', NOW())`,
  },
  receipt_numbers: {
    change: 'last_sequence = last_sequence + 1',
    add: (business) => `INSERT INTO receipt_numbers (account_id, year, last_sequence) VALUES (${business}, 2031, 1)`,
  },
  staff_alerts: {
    change: "title = 'changed'",
    add: (business) => `INSERT INTO staff_alerts (account_id, alert_type, title) VALUES (${business}, 'test', 'X')`,
  },
  department_notification_rules: {
    change: 'is_active = false',
    add: (business) =>
      `INSERT INTO department_notification_rules (account_id, property_id, department)
       VALUES (${business}, 1, 'maintenance')`,
  },
  department_issues: {
    change: "title = 'changed'",
    add: (business) =>
      `INSERT INTO department_issues (account_id, property_id, source, category, department, title, sla_due_at, notify_after_at)
       VALUES (${business}, 1, 'ai_concierge', 'general', 'front_desk', 'X', NOW(), NOW())`,
  },
  iot_integrations: {
    change: 'is_active = false',
    add: (business) =>
      `INSERT INTO iot_integrations (account_id, property_id, provider, credentials_enc, webhook_secret_enc, webhook_token_hash)
       VALUES (${business}, 1, 'tuya', 'x', 'x', '${'b'.repeat(64)}')`,
  },
  iot_unit_devices: {
    change: "label = 'changed'",
    add: (business) =>
      `INSERT INTO iot_unit_devices (account_id, property_id, unit_id, integration_id, device_kind, external_device_id, label)
       VALUES (${business}, 1, 1, 1, 'thermostat_ac', 'ac-2', 'AC 2')`,
  },
  iot_commands: {
    change: "status = 'succeeded'",
    add: (business) =>
      `INSERT INTO iot_commands (account_id, property_id, unit_id, device_id, integration_id, command_type, idempotency_key)
       VALUES (${business}, 1, 1, 1, 1, 'set_energy_mode', 'other-iot-cmd')`,
  },
};

// Other rows point to these rows, so a test delete removes those in the same statement. The row rules show
// only the own rows of them: a delete that reached a row of a different hotel would still fail.
const BOOKINGS = [
  'unit_nights',
  'iot_commands',
  'department_issues',
  'staff_alerts',
  'booking_requests',
  'refunds',
  'folio_lines',
  'payments',
  'consents',
  'payment_schedules',
  'reservation_addons',
  'reservation_item_nights',
  'reservation_items',
  'reservations',
];
const PLANS = [
  'reservation_item_nights',
  'reservation_items',
  'rate_plan_date_overrides',
  'unit_rate_plans',
  'rate_plans',
];
const ROOMS = [
  'unit_nights',
  'iot_commands',
  'iot_unit_devices',
  'department_issues',
  'reservation_item_nights',
  'reservation_items',
  'blocks',
  'unit_links',
  'rate_plan_date_overrides',
  'unit_rate_plans',
  'season_rates',
  'date_overrides',
  'weekday_rules',
  'unit_photos',
  'search_logs',
];
const POINTED_AT: Record<string, string[]> = {
  properties: [
    ...BOOKINGS,
    'iot_unit_devices',
    'iot_integrations',
    'department_notification_rules',
    'charge_categories',
    'guest_texts',
    'units',
    'unit_types',
    'rate_plan_date_overrides',
    'rate_plans',
    'policies',
    'seasons',
    'house_rules',
    'addons',
    'promo_codes',
    ...ROOMS,
  ],
  users: [...BOOKINGS, 'terms_acceptances'],
  guests: BOOKINGS,
  reservations: [
    'unit_nights',
    'iot_commands',
    'department_issues',
    'staff_alerts',
    'booking_requests',
    'refunds',
    'folio_lines',
    'payments',
    'consents',
    'payment_schedules',
    'reservation_addons',
    'reservation_item_nights',
    'reservation_items',
  ],
  iot_integrations: ['iot_commands', 'iot_unit_devices'],
  iot_unit_devices: ['iot_commands'],
  payment_schedules: ['refunds', 'folio_lines', 'payments'],
  payments: ['refunds', 'folio_lines'],
  charge_categories: ['folio_lines'],
  reservation_items: ['unit_nights', 'reservation_item_nights'],
  addons: ['reservation_addons'],
  promo_codes: BOOKINGS,
  unit_types: ['reservation_item_nights', 'reservation_items', 'units', ...ROOMS],
  units: ROOMS,
  blocks: ['unit_nights'],
  policies: PLANS,
  rate_plans: ['reservation_item_nights', 'reservation_items', 'rate_plan_date_overrides', 'unit_rate_plans'],
  seasons: ['season_rates'],
};
const deleteFrom = (table: string) => {
  const first = [...new Set(POINTED_AT[table] ?? [])].map((other) => `gone_${other} AS (DELETE FROM ${other})`);
  return `${first.length ? `WITH ${first.join(', ')} ` : ''}DELETE FROM ${table}`;
};

const ownerColumn = (table: string) => (table === 'accounts' ? 'id' : 'account_id');

describe('separation of hotels', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let a: { accountId: number; propertyId: number };
  let b: { accountId: number; propertyId: number };
  let tables: string[];

  before(async () => {
    database = await createTestDatabase();
    a = await database.addBusiness('hotel-a');
    b = await database.addBusiness('hotel-b', 'book.hotel-b.example');
    const found = await database.migrator.query<{ name: string }>(
      `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`,
    );
    tables = found.rows.map((row) => row.name).filter((name) => !NOT_HOTEL_DATA.has(name));
  });
  after(() => database.drop());

  /**
   * Runs 1 statement with the given business, and always undoes it. `owner` runs it as the table owner:
   * the owner has each right and the row rules are forced on it, so this tests the rules without the rights.
   */
  async function as(accountId: number | null, statement: string, who: 'program' | 'owner' = 'program') {
    const client = await (who === 'program' ? database.pool : database.migrator).connect();
    try {
      await client.query('BEGIN');
      if (accountId !== null) {
        await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(accountId)]);
      }
      return await client.query(statement);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  }

  /** The number of rows that changed, or 0 when the database refuses the statement. */
  async function changedRows(...run: Parameters<typeof as>): Promise<number> {
    try {
      return (await as(...run)).rowCount ?? 0;
    } catch (error) {
      // 42501: no right to do this, or the new row breaks the row rule.
      assert.equal((error as { code?: string }).code, '42501', (error as Error).message);
      return 0;
    }
  }

  test('24.2.1 each table with hotel data has account_id, forced row level security and a policy', async () => {
    const { rows } = await database.migrator.query(`
      SELECT c.relname AS name, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced,
             EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid) AS policy,
             EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'account_id') AS owned
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'm', 'f')`);
    const broken = rows
      .filter((row) => !NOT_HOTEL_DATA.has(row.name))
      .filter((row) => !(row.enabled && row.forced && row.policy && (row.owned || row.name === 'accounts')))
      .map((row) => row.name);
    assert.deepEqual(broken, []);
  });

  test('24.2.1 a reference between tables with hotel data includes account_id', async () => {
    const { rows } = await database.migrator.query(`
      SELECT con.conname AS name FROM pg_constraint con
      WHERE con.contype = 'f' AND con.confrelid <> 'accounts'::regclass
        AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = con.confrelid AND a.attname = 'account_id')
        AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = con.conrelid
                        AND a.attname = 'account_id' AND a.attnum = ANY (con.conkey))`);
    assert.deepEqual(rows, []);
  });

  test('24.2.1 the program user cannot pass the row rules', async () => {
    await assertSafeDatabaseUser(database.pool);
    await assert.rejects(assertSafeDatabaseUser(database.migrator), /can pass the row rules/);

    const superuser = await database.migrator.query('SELECT rolname FROM pg_roles WHERE rolsuper LIMIT 1');
    assert.equal(await canPassRowRules(database.pool, superuser.rows[0].rolname), true, 'superuser');
    assert.equal(await canPassRowRules(database.pool, 'rezervate_test_bypass'), true, 'BYPASSRLS');
    assert.equal(await canPassRowRules(database.pool, 'rezervate_test_member'), true, 'member of such a role');
    assert.equal(await canPassRowRules(database.pool, 'rezervate_app'), false);

    const { rows } = await database.migrator.query(`
      SELECT table_name, privilege_type FROM information_schema.role_table_grants
      WHERE grantee IN ('rezervate_app', 'PUBLIC') AND table_schema = 'public'
        AND privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')`);
    assert.deepEqual(rows, [], 'TRUNCATE and other rights pass the row rules');

    // A view or a function that runs with the rights of its owner would be a way around the rules.
    const bypass = await database.migrator.query(`
      SELECT c.relname AS name FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'v'
        AND NOT coalesce(c.reloptions @> ARRAY['security_invoker=true'], false)
      UNION ALL
      SELECT p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef`);
    assert.deepEqual(bypass.rows, []);
  });

  test('24.2.4 hotel A cannot read, change, delete or add rows of hotel B in any table', async () => {
    assert.deepEqual(tables, Object.keys(ATTACKS).sort(), 'add the new table to ATTACKS');

    for (const table of tables) {
      const attack = ATTACKS[table] as (typeof ATTACKS)[string];
      const owner = ownerColumn(table);
      const ofB = `${owner} = ${b.accountId}`;
      assert.ok((await as(b.accountId, `SELECT 1 FROM ${table} WHERE ${ofB}`)).rowCount, `${table}: B needs a row`);
      const mine = (await as(a.accountId, `SELECT 1 FROM ${table}`)).rowCount ?? 0;

      for (const who of ['program', 'owner'] as const) {
        const at = `${table} as ${who}`;
        assert.equal((await as(a.accountId, `SELECT 1 FROM ${table} WHERE ${ofB}`, who)).rowCount, 0, `${at}: read`);
        // No WHERE and a fixed value: the database then uses only the rule for this kind of change.
        const changed = await changedRows(a.accountId, `UPDATE ${table} SET ${attack.change}`, who);
        assert.ok(changed <= mine, `${at}: change reached ${changed} rows`);
        const deleted = await changedRows(a.accountId, deleteFrom(table), who);
        assert.ok(deleted <= mine, `${at}: delete reached ${deleted} rows`);
        // Hotel A tries to give its own rows to hotel B.
        const move = `UPDATE ${table} SET ${owner} = ${b.accountId}`;
        assert.equal(await changedRows(a.accountId, move, who), 0, `${at}: move`);
        await assert.rejects(as(a.accountId, attack.add(b.accountId), who), { code: '42501' }, `${at}: add`);
      }
    }
  });

  test('24.2.3 a query without a hotel returns no rows and writes nothing', async () => {
    for (const table of tables) {
      const attack = ATTACKS[table] as (typeof ATTACKS)[string];
      for (const who of ['program', 'owner'] as const) {
        const at = `${table} as ${who}`;
        assert.equal((await as(null, `SELECT 1 FROM ${table}`, who)).rowCount, 0, `${at}: read`);
        assert.equal(await changedRows(null, `UPDATE ${table} SET ${attack.change}`, who), 0, `${at}: change`);
        assert.equal(await changedRows(null, deleteFrom(table), who), 0, `${at}: delete`);
        await assert.rejects(as(null, attack.add(a.accountId), who), { code: '42501' }, `${at}: add`);
      }
    }
  });

  test('24.2.3 the business of one request does not stay on the database connection', async () => {
    const one = new (database.pool.constructor as typeof import('pg').Pool)({ ...database.pool.options, max: 1 });
    try {
      const inside = await withAccount(one, a.accountId, (tx) => tx.select().from(properties));
      assert.deepEqual(
        inside.map((row) => row.accountId),
        [a.accountId],
      );
      assert.equal((await one.query('SELECT 1 FROM properties')).rowCount, 0);
    } finally {
      await one.end();
    }
  });

  test('a query after the end of its transaction is refused', async () => {
    let kept: Parameters<Parameters<typeof withAccount>[2]>[0] | undefined;
    await withAccount(database.pool, a.accountId, async (tx) => {
      kept = tx;
    });
    await assert.rejects(
      async () => kept?.select().from(properties),
      (error: Error) => String(error.cause ?? error).includes('transaction ended'),
    );
  });

  test('a failed transaction leaves no change behind', async () => {
    await assert.rejects(
      withAccount(database.pool, a.accountId, async (tx) => {
        await tx.insert(properties).values({ accountId: a.accountId, code: 'H9', name: 'Nine', slug: 'nine' });
        throw new Error('stop');
      }),
      /stop/,
    );
    const hotels = await withAccount(database.pool, a.accountId, (tx) => tx.select().from(properties));
    assert.equal(hotels.length, 1);
  });

  test('a lost database connection fails that request only, and the program keeps running', async () => {
    const request = withAccount(database.pool, a.accountId, async (tx) => {
      // The database closes this connection while no query runs, as in a restart.
      const { rows } = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
      await database.pool.query('SELECT pg_terminate_backend($1)', [rows[0]?.pid]);
      await new Promise((resolve) => setTimeout(resolve, 200));
      await tx.execute(sql`select 1`);
    });
    await assert.rejects(request);
    assert.equal(await withAccount(database.pool, a.accountId, async () => 'next'), 'next');
  });

  test('withAccount refuses a missing business number', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      assert.throws(() => withAccount(database.pool, bad, async () => 0), /business number/);
    }
  });

  test('24.2.2 the web address decides the hotel', async () => {
    const find = (host: string) => findAccountByHost(database.pool, host, 'rezervate.test');
    assert.equal(await find('hotel-a.rezervate.test'), a.accountId);
    assert.equal(await find('HOTEL-B.rezervate.test.'), b.accountId);
    assert.equal(await find('book.hotel-b.example'), b.accountId);
    assert.equal(await find('unknown.rezervate.test'), null);
    assert.equal(await find('rezervate.test'), null);
    assert.equal(await find('x.hotel-a.rezervate.test'), null);
  });

  test('24.2.2 an address under our domain never matches a custom domain', () => {
    assert.deepEqual(parseHost('hotel-a.rezervate.test', 'rezervate.test'), { slug: 'hotel-a' });
    assert.equal(parseHost('admin.rezervate.test', 'rezervate.test'), null);
    assert.equal(parseHost("a' or '1'='1", 'rezervate.test'), null);
  });

  test('a search by web address shows only the 1 business of that address', async () => {
    const client = await database.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.lookup_slug', 'hotel-a', true)`);
      assert.deepEqual((await client.query('SELECT slug FROM accounts')).rows, [{ slug: 'hotel-a' }]);
      assert.equal((await client.query('SELECT 1 FROM properties')).rowCount, 0);
      // Without a chosen business, the row rules let no change through.
      assert.equal((await client.query("UPDATE accounts SET name = 'x'")).rowCount, 0);
      // Last, because a refused statement ends the work of this transaction.
      await assert.rejects(client.query("UPDATE accounts SET slug = 'x'"), { code: '42501' });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  test('the table shapes in the code match the database', async () => {
    for (const table of [
      accounts,
      properties,
      users,
      userSessions,
      activityLogs,
      authTokens,
      messageLogs,
      messageTemplates,
      whatsappTemplates,
      messageProviderWebhooks,
      exchangeRates,
      brandLogos,
      guestTexts,
      termsAcceptances,
      unitTypes,
      units,
      unitLinks,
      blocks,
      unitNights,
      unitPhotos,
      policies,
      ratePlans,
      unitRatePlans,
      seasons,
      seasonRates,
      dateOverrides,
      ratePlanDateOverrides,
      weekdayRules,
      houseRules,
      addons,
      promoCodes,
      searchLogs,
      guests,
      referenceNumbers,
      reservations,
      reservationItems,
      reservationItemNights,
      reservationAddons,
      paymentSchedules,
      idempotencyKeys,
      consents,
      paymentGateways,
      paymentGatewayKeys,
      payments,
      chargeCategories,
      folioLines,
      refunds,
      bookingRequests,
      guestUsers,
      guestSessions,
      receiptNumbers,
      staffAlerts,
      departmentNotificationRules,
      departmentIssues,
      iotIntegrations,
      iotUnitDevices,
      iotCommands,
    ]) {
      const inCode = Object.values(getTableColumns(table)).map((column) => column.name);
      const { rows } = await database.migrator.query<{ name: string }>(
        'SELECT column_name AS name FROM information_schema.columns WHERE table_name = $1',
        [getTableName(table)],
      );
      assert.deepEqual(inCode.sort(), rows.map((row) => row.name).sort(), getTableName(table));
    }
  });
});
