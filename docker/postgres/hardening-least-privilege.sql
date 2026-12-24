-- =============================================================================
-- HTX-OCOP PostgreSQL 16 Least-Privilege & Append-Only Audit Hardening Script
-- Reference: OWASP ASVS V10 / V7 & docs/14_SECURITY_DESIGN.md (Section 3.1)
--
-- Purpose:
--   Separate the application runtime DB role (`htx_app`) from the schema owner
--   (`postgres`) so that even if application DB credentials are compromised,
--   the runtime user CANNOT UPDATE, DELETE, TRUNCATE, or ALTER `audit_events`
--   and CANNOT drop the PostgreSQL append-only trigger.
--
-- Usage (run as superuser `postgres` after migrations complete):
--   psql -U postgres -d htx_ocop -v app_password="'CHANGE_ME_STRONG_SECRET'" \
--        -f docker/postgres/hardening-least-privilege.sql
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'htx_app') THEN
        CREATE ROLE htx_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;
END
$$;

-- Restrict default public schema privileges
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO htx_app;

-- Grant standard DML on operational tables and sequences
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO htx_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO htx_app;

-- Enforce strict append-only permissions on the SHA-256 tamper-evident audit ledger
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.audit_events FROM htx_app;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.audit_events FROM PUBLIC;
GRANT SELECT, INSERT ON TABLE public.audit_events TO htx_app;

-- Ensure future tables created by migrations are usable by htx_app (while keeping audit_events locked)
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO htx_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO htx_app;
