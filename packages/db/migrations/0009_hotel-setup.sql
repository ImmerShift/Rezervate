-- Hotel profile, tax, rounding and settings (7.2, 7.3, 7.5). The names follow section 7.7.

ALTER TABLE accounts
  -- Start of booking numbers (7.5.6).
  ADD COLUMN reference_prefix       VARCHAR(8) NOT NULL DEFAULT 'RZV' CHECK (reference_prefix ~ '^[A-Z]{2,6}$'),
  ADD COLUMN tax_percent            NUMERIC(5,2) NOT NULL DEFAULT 10.00 CHECK (tax_percent BETWEEN 0 AND 30),
  ADD COLUMN service_charge_percent NUMERIC(5,2) NOT NULL DEFAULT 10.00
    CHECK (service_charge_percent BETWEEN 0 AND 30),
  ADD COLUMN tax_mode               VARCHAR(16) NOT NULL DEFAULT 'added' CHECK (tax_mode IN ('added', 'included')),
  ADD COLUMN tax_compounds_on_service BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN rounding_step_idr      INTEGER NOT NULL DEFAULT 1000
    CHECK (rounding_step_idr IN (1, 100, 500, 1000, 5000, 10000)),
  ADD COLUMN rounding_mode          VARCHAR(16) NOT NULL DEFAULT 'nearest'
    CHECK (rounding_mode IN ('nearest', 'up', 'down', 'none')),
  ADD COLUMN settings               JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- 1 more at each change, so 2 changes cannot replace each other.
  ADD COLUMN row_version            INTEGER NOT NULL DEFAULT 1;

ALTER TABLE properties
  ADD COLUMN property_type  VARCHAR(24) NOT NULL DEFAULT 'villa'
    CHECK (property_type IN ('villa', 'hotel', 'resort', 'wellness', 'dining')),
  ADD COLUMN street         VARCHAR(255),
  ADD COLUMN kabupaten      VARCHAR(120),
  ADD COLUMN province       VARCHAR(120) DEFAULT 'Bali',
  ADD COLUMN postal_code    VARCHAR(16),
  ADD COLUMN country_code   CHAR(2) NOT NULL DEFAULT 'ID' CHECK (country_code ~ '^[A-Z]{2}$'),
  ADD COLUMN latitude       NUMERIC(10,7) CHECK (latitude BETWEEN -90 AND 90),
  ADD COLUMN longitude      NUMERIC(10,7) CHECK (longitude BETWEEN -180 AND 180),
  ADD COLUMN whatsapp_e164  VARCHAR(24) CHECK (whatsapp_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  ADD COLUMN email          VARCHAR(190),
  ADD COLUMN check_in_time  TIME NOT NULL DEFAULT '15:00',
  ADD COLUMN check_out_time TIME NOT NULL DEFAULT '10:00',
  -- The hotel switches of section 7.2.
  ADD COLUMN settings       JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- When online booking opened. Empty means closed to guests (7.1.1).
  ADD COLUMN onboarding_completed_at TIMESTAMPTZ,
  ADD COLUMN row_version    INTEGER NOT NULL DEFAULT 1,
  -- 7.2.3
  ADD CONSTRAINT properties_times CHECK (check_out_time <= check_in_time);

-- The program changes the settings of a business. It never changes the slug, the web address or the switch.
GRANT UPDATE (name, reference_prefix, tax_percent, service_charge_percent, tax_mode, tax_compounds_on_service,
  rounding_step_idr, rounding_mode, settings, row_version, updated_at) ON accounts TO rezervate_app;
