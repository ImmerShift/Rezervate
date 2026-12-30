// For tests only: a new, empty database with all changes applied, removed at the end.
import { randomBytes } from 'node:crypto';
import { databaseUrl, readSettings } from '@rezervate/shared';
import pg from 'pg';
import { migrate } from './migrate.ts';
import { createPool } from './pool.ts';

export async function createTestDatabase() {
  const settings = readSettings({ DATABASE_URL: databaseUrl, DATABASE_MIGRATION_URL: databaseUrl });
  const name = `rezervate_test_${randomBytes(6).toString('hex')}`;
  const onDatabase = (url: string) => Object.assign(new URL(url), { pathname: `/${name}` }).toString();

  const run = async (statement: string) => {
    const client = new pg.Client({ connectionString: settings.DATABASE_MIGRATION_URL });
    await client.connect();
    try {
      await client.query(statement);
    } finally {
      await client.end();
    }
  };

  await run(`CREATE DATABASE ${name}`);
  await migrate(onDatabase(settings.DATABASE_MIGRATION_URL));

  const pool = createPool(onDatabase(settings.DATABASE_URL));
  const migrator = createPool(onDatabase(settings.DATABASE_MIGRATION_URL));

  /** Adds 1 invented business with 1 hotel and 1 owner without a password. The row rules also apply here, so the number is set first. */
  async function addBusiness(
    slug: string,
    customDomain: string | null = null,
    options: { withSampleBooking?: boolean } = {},
  ) {
    const withSampleBooking = options.withSampleBooking ?? true;
    const client = await migrator.connect();
    try {
      await client.query('BEGIN');
      const next = await client.query<{ id: string }>(`SELECT nextval(pg_get_serial_sequence('accounts', 'id')) AS id`);
      const accountId = Number(next.rows[0]?.id);
      await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(accountId)]);
      await client.query('INSERT INTO accounts (id, slug, name, custom_domain) VALUES ($1, $2, $3, $4)', [
        accountId,
        slug,
        `Example ${slug}`,
        customDomain,
      ]);
      const hotel = await client.query<{ id: string }>(
        'INSERT INTO properties (account_id, code, name, slug) VALUES ($1, $2, $3, $4) RETURNING id',
        [accountId, 'H1', `Hotel ${slug}`, 'main'],
      );
      const owner = await client.query<{ id: string }>(
        'INSERT INTO users (account_id, name, email, role) VALUES ($1, $2, $3, $4) RETURNING id',
        [accountId, 'Example owner', `owner@${slug}.example.test`, 'owner'],
      );
      await client.query(
        `INSERT INTO user_sessions (id, account_id, user_id, password_sig, expires_at)
         VALUES ($1, $2, $3, 'none', NOW())`,
        [`example-${slug}`, accountId, owner.rows[0]?.id],
      );
      await client.query(`INSERT INTO user_photos (user_id, account_id, image) VALUES ($1, $2, '\\x00')`, [
        owner.rows[0]?.id,
        accountId,
      ]);
      await client.query(`INSERT INTO brand_logos (account_id, image) VALUES ($1, '\\x00')`, [accountId]);
      await client.query(
        `INSERT INTO guest_texts (account_id, property_id, kind, version, body) VALUES ($1, $2, 'terms', 1, '')`,
        [accountId, hotel.rows[0]?.id],
      );
      await client.query(
        "INSERT INTO terms_acceptances (account_id, version, accepted_by, body) VALUES ($1, $2, $3, 'x')",
        [accountId, 'example', owner.rows[0]?.id],
      );
      // 1 villa with 2 rooms inside, and closed dates on the villa. So each table of the rooms has a row.
      const type = await client.query<{ id: string }>(
        `INSERT INTO unit_types (account_id, property_id, code, name, inventory_mode, bedrooms, bathrooms,
           guests_included, max_guests, base_rate_idr)
         VALUES ($1, $2, 'EXAMPLE', 'Example villa', 'pooled', 1, 1, 2, 2, 1000000) RETURNING id`,
        [accountId, hotel.rows[0]?.id],
      );
      const rooms = await client.query<{ id: string }>(
        `INSERT INTO units (account_id, property_id, unit_type_id, code, name)
         VALUES ($1, $2, $3, 'V', 'Villa'), ($1, $2, $3, 'V1', 'Room 1') RETURNING id`,
        [accountId, hotel.rows[0]?.id, type.rows[0]?.id],
      );
      const [whole, part] = rooms.rows.map((row) => row.id);
      await client.query(
        'INSERT INTO unit_links (account_id, property_id, whole_unit_id, part_unit_id) VALUES ($1, $2, $3, $4)',
        [accountId, hotel.rows[0]?.id, whole, part],
      );
      const block = await client.query<{ id: string }>(
        `INSERT INTO blocks (account_id, property_id, unit_id, block_type, start_date, end_date)
         VALUES ($1, $2, $3, 'closed', '2030-01-01', '2030-01-02') RETURNING id`,
        [accountId, hotel.rows[0]?.id, whole],
      );
      await client.query(
        `INSERT INTO unit_nights (account_id, unit_id, night_date, kind, block_id)
         VALUES ($1, $2, '2030-01-01', 'block', $3)`,
        [accountId, whole, block.rows[0]?.id],
      );
      await client.query(
        `INSERT INTO unit_photos (account_id, property_id, unit_id, position, alt_text, original_key, key_1600,
           key_800, key_400) VALUES ($1, $2, $3, 0, 'Example', 'x', 'x', 'x', 'x')`,
        [accountId, hotel.rows[0]?.id, whole],
      );
      // 1 row in each table of the prices.
      const here = [accountId, hotel.rows[0]?.id];
      const policy = await client.query<{ id: string }>(
        `INSERT INTO policies (account_id, property_id, code, name, preset, windows, deposit_percent,
           balance_due_days, description)
         VALUES ($1, $2, 'EXAMPLE', 'Example', 'custom', '[]', 0, 0, 'Example rule') RETURNING id`,
        here,
      );
      const plan = await client.query<{ id: string }>(
        `INSERT INTO rate_plans (account_id, property_id, policy_id, code, name, derivation_type)
         VALUES ($1, $2, $3, 'EXAMPLE', 'Example', 'none') RETURNING id`,
        [...here, policy.rows[0]?.id],
      );
      await client.query(
        'INSERT INTO unit_rate_plans (account_id, property_id, rate_plan_id, unit_id) VALUES ($1, $2, $3, $4)',
        [...here, plan.rows[0]?.id, whole],
      );
      const season = await client.query<{ id: string }>(
        `INSERT INTO seasons (account_id, property_id, name, start_date, end_date)
         VALUES ($1, $2, 'Example', '2030-01-01', '2030-01-31') RETURNING id`,
        here,
      );
      await client.query(
        `INSERT INTO season_rates (account_id, property_id, season_id, unit_id, nightly_rate_idr)
         VALUES ($1, $2, $3, $4, 0)`,
        [...here, season.rows[0]?.id, whole],
      );
      await client.query("INSERT INTO date_overrides (account_id, unit_id, night_date) VALUES ($1, $2, '2030-01-01')", [
        accountId,
        whole,
      ]);
      await client.query(
        `INSERT INTO rate_plan_date_overrides (account_id, unit_id, rate_plan_id, night_date)
         VALUES ($1, $2, $3, '2030-01-01')`,
        [accountId, whole, plan.rows[0]?.id],
      );
      await client.query(
        `INSERT INTO weekday_rules (account_id, unit_id, weekday, adjustment_type, adjustment_value, arrival_allowed)
         VALUES ($1, $2, 1, 'none', 0, true)`,
        [accountId, whole],
      );
      await client.query(
        "INSERT INTO house_rules (account_id, property_id, version, content) VALUES ($1, $2, 1, 'Example rules')",
        here,
      );
      await client.query(
        `INSERT INTO addons (account_id, property_id, name, pricing_mode, price_idr)
         VALUES ($1, $2, 'Example', 'per_stay', 0)`,
        here,
      );
      await client.query(
        `INSERT INTO promo_codes (account_id, property_id, code, discount_type, discount_value)
         VALUES ($1, $2, 'EXAMPLE', 'percent', 1)`,
        here,
      );
      await client.query('INSERT INTO activity_logs (account_id, action, subject_type) VALUES ($1, $2, $3)', [
        accountId,
        'example.added',
        'user',
      ]);
      await client.query(
        `INSERT INTO auth_verification_tokens (account_id, guard_scope, purpose, target_identifier, token_hash, expires_at)
         VALUES ($1, 'staff', 'email_2fa', 'example', 'none', NOW())`,
        [accountId],
      );
      await client.query(
        `INSERT INTO message_logs (account_id, channel, recipient, status) VALUES ($1, 'email', $2, 'sent')`,
        [accountId, `owner@${slug}.example.test`],
      );
      await client.query(
        `INSERT INTO message_templates (account_id, scope_key, event_key, channel, locale, subject, body_template)
         VALUES ($1, 'account', 'M01', 'email', 'en', 'Booking confirmed: {booking_number}', 'Your booking {booking_number} is confirmed.')`,
        [accountId],
      );
      await client.query(
        `INSERT INTO whatsapp_templates (account_id, name, category, language, status)
         VALUES ($1, 'M01', 'utility', 'en', 'pending')`,
        [accountId],
      );
      await client.query(
        `INSERT INTO message_provider_webhooks (account_id, provider, webhook_token_hash, webhook_token_enc, signing_secret_enc)
         VALUES ($1, 'email', $2, 'v1:placeholder', 'v1:placeholder')`,
        [accountId, `msgwh-${slug}`.padEnd(64, '0').slice(0, 64)],
      );
      await client.query(
        `INSERT INTO search_logs (account_id, check_in, check_out, nights, adults, children, result, locale, display_currency)
         VALUES ($1, '2030-01-01', '2030-01-03', 2, 2, 0, 'available', 'en', 'IDR')`,
        [accountId],
      );
      const guest = await client.query<{ id: string }>(
        `INSERT INTO guests (account_id, full_name, email, whatsapp_e164)
         VALUES ($1, 'Example guest', $2, '+6281234567890') RETURNING id`,
        [accountId, `guest@${slug}.example.test`],
      );
      await client.query(`INSERT INTO reference_numbers (account_id, year, last_sequence) VALUES ($1, 2030, 1)`, [
        accountId,
      ]);
      await client.query(
        `INSERT INTO charge_categories (account_id, property_id, code, name)
         VALUES ($1, $2, 'MINIBAR', 'Minibar')`,
        here,
      );
      await client.query(
        `INSERT INTO payment_gateway_keys (account_id, gateway_code, environment, keys_enc, webhook_secret_enc, webhook_token_hash)
         VALUES ($1, 'xendit', 'sandbox', 'v1:placeholder', 'v1:placeholder', $2)`,
        [accountId, `hash-${slug}`.padEnd(64, '0').slice(0, 64)],
      );
      await client.query(`INSERT INTO receipt_numbers (account_id, year, last_sequence) VALUES ($1, 2030, 1)`, [
        accountId,
      ]);
      await client.query(
        `INSERT INTO department_notification_rules (account_id, property_id, department, notify_roles)
         VALUES ($1, $2, 'housekeeping', ARRAY['housekeeping', 'manager'])`,
        [accountId, hotel.rows[0]?.id],
      );
      const iotInt = await client.query<{ id: string }>(
        `INSERT INTO iot_integrations (account_id, property_id, provider, credentials_enc, webhook_secret_enc, webhook_token_hash)
         VALUES ($1, $2, 'ttlock', 'v1:placeholder', 'v1:placeholder', $3) RETURNING id`,
        [accountId, hotel.rows[0]?.id, `iot-${slug}`.padEnd(64, '0').slice(0, 64)],
      );
      const iotDev = await client.query<{ id: string }>(
        `INSERT INTO iot_unit_devices (account_id, property_id, unit_id, integration_id, device_kind, external_device_id, label)
         VALUES ($1, $2, $3, $4, 'smart_lock', 'lock-v1', 'Villa 1 Main Lock') RETURNING id`,
        [accountId, hotel.rows[0]?.id, whole, iotInt.rows[0]?.id],
      );
      await client.query(
        `INSERT INTO idempotency_keys (account_id, endpoint, key, request_hash)
         VALUES ($1, 'A05', 'example-key', '0000000000000000000000000000000000000000000000000000000000000000')`,
        [accountId],
      );
      const guestUser = await client.query<{ id: string }>(
        `INSERT INTO guest_users (account_id, full_name, email, email_verified_at)
         VALUES ($1, 'Example guest user', $2, NOW()) RETURNING id`,
        [accountId, `guest-user@${slug}.example.test`],
      );
      await client.query(
        `INSERT INTO guest_sessions (id, account_id, guest_user_id, password_sig, expires_at)
         VALUES ($1, $2, $3, 'none', NOW() + INTERVAL '30 days')`,
        [`guest-sess-${slug}`, accountId, guestUser.rows[0]?.id],
      );
      if (withSampleBooking) {
        const resv = await client.query<{ id: string }>(
          `INSERT INTO reservations (account_id, property_id, guest_id, reference, status, price_snapshot, policy_snapshot)
           VALUES ($1, $2, $3, $4, 'confirmed', '{}'::jsonb, '{}'::jsonb) RETURNING id`,
          [accountId, hotel.rows[0]?.id, guest.rows[0]?.id, `EX-2030-00001`],
        );
        const resvItem = await client.query<{ id: string }>(
          `INSERT INTO reservation_items (account_id, reservation_id, unit_id, unit_type_id, rate_plan_id, check_in, check_out, nights, adults)
           VALUES ($1, $2, $3, $4, $5, '2030-02-01', '2030-02-03', 2, 2) RETURNING id`,
          [accountId, resv.rows[0]?.id, whole, type.rows[0]?.id, plan.rows[0]?.id],
        );
        await client.query(
          `INSERT INTO reservation_item_nights (account_id, reservation_item_id, night_date, unit_id, unit_type_id, rate_plan_id, adults, rate_idr)
           VALUES ($1, $2, '2030-02-01', $3, $4, $5, 2, 500000)`,
          [accountId, resvItem.rows[0]?.id, whole, type.rows[0]?.id, plan.rows[0]?.id],
        );
        await client.query(
          `INSERT INTO reservation_addons (account_id, reservation_id, name_snapshot, pricing_mode, unit_price_idr, quantity, total_idr)
           VALUES ($1, $2, 'Example extra', 'per_stay', 100000, 1, 100000)`,
          [accountId, resv.rows[0]?.id],
        );
        const sched = await client.query<{ id: string }>(
          `INSERT INTO payment_schedules (account_id, reservation_id, sequence, label, amount_idr, due_date)
           VALUES ($1, $2, 1, 'Full payment', 1000000, '2030-02-01') RETURNING id`,
          [accountId, resv.rows[0]?.id],
        );
        const pay = await client.query<{ id: string }>(
          `INSERT INTO payments (account_id, reservation_id, payment_schedule_id, covered_schedule_ids, invoice_number, provider, amount_idr)
           VALUES ($1, $2, $3, ARRAY[$3::BIGINT], 'EX-2030-00001-P1', 'xendit', 1000000) RETURNING id`,
          [accountId, resv.rows[0]?.id, sched.rows[0]?.id],
        );
        await client.query(
          `INSERT INTO folio_lines (account_id, reservation_id, business_date, line_type, category, description, amount_idr, payment_id)
           VALUES ($1, $2, '2030-02-01', 'payment', 'online_payment', 'Example payment', -1000000, $3)`,
          [accountId, resv.rows[0]?.id, pay.rows[0]?.id],
        );
        await client.query(
          `INSERT INTO refunds (account_id, reservation_id, payment_id, calculated_refundable_idr, reason)
           VALUES ($1, $2, $3, 100000, 'Example refund')`,
          [accountId, resv.rows[0]?.id, pay.rows[0]?.id],
        );
        await client.query(
          `INSERT INTO booking_requests (account_id, reservation_id, type, message, requested_date)
           VALUES ($1, $2, 'change', 'Example request', '2030-01-15')`,
          [accountId, resv.rows[0]?.id],
        );
        await client.query(
          `INSERT INTO staff_alerts (account_id, property_id, reservation_id, alert_type, title)
           VALUES ($1, $2, $3, 'example', 'Example alert')`,
          [accountId, hotel.rows[0]?.id, resv.rows[0]?.id],
        );
        await client.query(
          `INSERT INTO department_issues
             (account_id, property_id, reservation_id, unit_id, source, category, department, severity, title, sla_due_at, notify_after_at)
           VALUES ($1, $2, $3, $4, 'ai_concierge', 'towels_amenities', 'housekeeping', 'normal', 'Example issue', NOW(), NOW())`,
          [accountId, hotel.rows[0]?.id, resv.rows[0]?.id, whole],
        );
        await client.query(
          `INSERT INTO iot_commands (account_id, property_id, reservation_id, unit_id, device_id, integration_id, command_type, idempotency_key)
           VALUES ($1, $2, $3, $4, $5, $6, 'issue_access', 'example-iot-cmd-1')`,
          [accountId, hotel.rows[0]?.id, resv.rows[0]?.id, whole, iotDev.rows[0]?.id, iotInt.rows[0]?.id],
        );
        await client.query(
          `INSERT INTO consents (account_id, guest_id, reservation_id, property_id, type, text_version)
           VALUES ($1, $2, $3, $4, 'terms', 'std-1')`,
          [accountId, guest.rows[0]?.id, resv.rows[0]?.id, hotel.rows[0]?.id],
        );
      }
      await client.query('COMMIT');
      return { accountId, propertyId: Number(hotel.rows[0]?.id) };
    } finally {
      client.release();
    }
  }

  async function drop() {
    await pool.end();
    await migrator.end();
    await run(`DROP DATABASE ${name}`);
  }

  return { pool, migrator, migrationUrl: onDatabase(settings.DATABASE_MIGRATION_URL), addBusiness, drop };
}
