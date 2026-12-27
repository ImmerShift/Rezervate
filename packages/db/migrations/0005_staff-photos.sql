-- The profile picture of a staff member. Asked by the founder on 2026-12-27, not yet in the SRS.
-- The picture is small (at most 100 KB), so it stays in the database until file storage exists.

CREATE TABLE user_photos (
  user_id     BIGINT PRIMARY KEY,
  account_id  BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  -- Always a JPEG. The server examines the bytes before it saves them.
  image       BYTEA NOT NULL CHECK (octet_length(image) <= 100000),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (account_id, user_id) REFERENCES users (account_id, id) ON DELETE CASCADE
);

ALTER TABLE user_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_photos FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON user_photos FOR ALL
  USING (account_id = NULLIF(current_setting('app.current_account_id', true), '')::BIGINT)
  WITH CHECK (account_id = NULLIF(current_setting('app.current_account_id', true), '')::BIGINT);
-- A person can remove the picture.
GRANT SELECT, INSERT, UPDATE, DELETE ON user_photos TO rezervate_app;
