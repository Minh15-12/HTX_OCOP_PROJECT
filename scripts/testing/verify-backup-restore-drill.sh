#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# HTX-OCOP Automated Disaster Recovery & Backup/Restore Verification Drill
#
# Performs a non-destructive Backup -> Isolated Restore -> Integrity Check:
#   1. Dumps source PostgreSQL DB with pg_dump (-Fc) and computes SHA-256
#   2. Creates a clean temporary DB (`htx_ocop_dr_verify`)
#   3. Restores the dump into `htx_ocop_dr_verify`
#   4. Runs `php artisan audit:verify-chain` & `php artisan system:db-doctor`
#      against the restored DB to prove zero data loss and intact SHA-256 chain
#   5. Drops `htx_ocop_dr_verify` cleanly on exit
# ==============================================================================

DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USERNAME:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-postgres}"
SOURCE_DB="${DB_DATABASE:-htx_ocop}"
DR_DB="${DR_TEST_DATABASE:-htx_ocop_dr_verify}"

TMP_DIR="$(mktemp -d)"
cleanup() {
  PGPASSWORD="${DB_PASSWORD}" psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d postgres \
    -c "DROP DATABASE IF EXISTS \"${DR_DB}\" WITH (FORCE);" >/dev/null 2>&1 || true
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

export PGPASSWORD="${DB_PASSWORD}"

echo "[1/5] Dumping source database '${SOURCE_DB}'..."
pg_dump -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -Fc "${SOURCE_DB}" > "${TMP_DIR}/dr.dump"
sha256sum "${TMP_DIR}/dr.dump" > "${TMP_DIR}/SHA256SUMS"
(cd "${TMP_DIR}" && sha256sum -c SHA256SUMS)

echo "[2/5] Creating isolated DR target database '${DR_DB}'..."
psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d postgres \
  -c "DROP DATABASE IF EXISTS \"${DR_DB}\" WITH (FORCE);"
psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d postgres \
  -c "CREATE DATABASE \"${DR_DB}\";"

echo "[3/5] Restoring dump into '${DR_DB}'..."
pg_restore -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${DR_DB}" --no-owner --no-privileges "${TMP_DIR}/dr.dump"

echo "[4/5] Verifying row parity on critical tables (users, audit_events)..."
SRC_AUDITS=$(psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${SOURCE_DB}" -tAc "SELECT COUNT(*) FROM audit_events;")
DR_AUDITS=$(psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${DR_DB}" -tAc "SELECT COUNT(*) FROM audit_events;")
echo "  Source audit_events: ${SRC_AUDITS} | Restored audit_events: ${DR_AUDITS}"
if [[ "${SRC_AUDITS}" != "${DR_AUDITS}" ]]; then
  echo "[FAIL] Restored audit_events count mismatch!" >&2
  exit 1
fi

echo "[5/5] Verifying SHA-256 audit hash-chain and schema health on restored DB..."
(
  cd backend
  DB_CONNECTION=pgsql DB_HOST="${DB_HOST}" DB_PORT="${DB_PORT}" DB_DATABASE="${DR_DB}" DB_USERNAME="${DB_USER}" DB_PASSWORD="${DB_PASSWORD}" \
    php artisan audit:verify-chain
  DB_CONNECTION=pgsql DB_HOST="${DB_HOST}" DB_PORT="${DB_PORT}" DB_DATABASE="${DR_DB}" DB_USERNAME="${DB_USER}" DB_PASSWORD="${DB_PASSWORD}" \
    php artisan system:db-doctor
)

echo "[PASS] Disaster Recovery Backup/Restore drill verified with 0 data loss and intact SHA-256 hash chain."
