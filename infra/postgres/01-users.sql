-- Database users for your own computer and for the automatic checks. The passwords are for local use only.
-- A real server gets other passwords and no CREATEDB.

-- Changes the tables. Only `pnpm db:migrate` and the tests use it. CREATEDB lets a test make its own database.
CREATE ROLE rezervate_migrator LOGIN PASSWORD 'local-only' NOSUPERUSER NOBYPASSRLS CREATEDB;

-- Runs the programs. The row rules always apply to it (24.2.1).
CREATE ROLE rezervate_app LOGIN PASSWORD 'local-only' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

-- No one can sign in with these 2 roles. A test uses them to prove that the server refuses an unsafe user.
CREATE ROLE rezervate_test_bypass NOLOGIN BYPASSRLS;
CREATE ROLE rezervate_test_member NOLOGIN IN ROLE rezervate_test_bypass;

DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I OWNER TO rezervate_migrator', current_database());
END
$$;
