-- The job title of a staff member, for example "Front office supervisor". The role decides the rights,
-- the title does not. Asked by the founder on 2026-12-27, not yet in the SRS.
ALTER TABLE users ADD COLUMN title VARCHAR(80);
