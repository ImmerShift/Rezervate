-- A business can have an IT person who helps a locked out owner. Asked by the founder on 2026-12-27,
-- not yet in the SRS.
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('owner', 'manager', 'reservations', 'accountant', 'marketing', 'housekeeping', 'it_support'));
