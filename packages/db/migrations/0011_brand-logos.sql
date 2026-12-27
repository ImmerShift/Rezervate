-- The logo of a business, for its guest pages (7.5.1). The other look values are in the settings of the account.
CREATE TABLE brand_logos (
  account_id BIGINT PRIMARY KEY REFERENCES accounts(id) ON DELETE RESTRICT,
  image      BYTEA NOT NULL CHECK (octet_length(image) <= 1048576),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE brand_logos ENABLE ROW LEVEL SECURITY;
ALTER TABLE brand_logos FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON brand_logos FOR ALL
  USING (account_id = NULLIF(current_setting('app.current_account_id', true), '')::BIGINT)
  WITH CHECK (account_id = NULLIF(current_setting('app.current_account_id', true), '')::BIGINT);

GRANT SELECT, INSERT, UPDATE, DELETE ON brand_logos TO rezervate_app;
