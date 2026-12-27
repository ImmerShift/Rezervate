-- Some staff have no email address, so an account needs an email or a phone number. An owner or a manager
-- can set a temporary password. Asked by the founder on 2026-12-27, not yet in the SRS.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
-- With the country code and no spaces, for example +6281234567890, so 1 number has 1 form.
ALTER TABLE users ADD COLUMN phone VARCHAR(16) CHECK (phone ~ '^\+[1-9][0-9]{7,14}$');
ALTER TABLE users ADD CONSTRAINT users_account_phone UNIQUE (account_id, phone);
ALTER TABLE users ADD CONSTRAINT users_email_or_phone CHECK (email IS NOT NULL OR phone IS NOT NULL);
-- True after a temporary password. The person chooses an own one before anything else.
ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
