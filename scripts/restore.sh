#!/usr/bin/env bash
set -euo pipefail

# HTX-OCOP Production Restore Script (Verifies SHA-256 -> Restores Postgres + MinIO -> Verifies Audit Chain)
if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup_directory>"
  exit 1
fi

TARGET_DIR="$1"
DB_CONTAINER="${DB_CONTAINER:-htx-ocop-db}"
DB_NAME="${DB_DATABASE:-htx_ocop}"
DB_USER="${DB_USERNAME:-postgres}"
MINIO_ALIAS="${MINIO_ALIAS:-local}"
MINIO_BUCKET="${AWS_BUCKET:-htx-ocop-evidence}"

if [ ! -d "${TARGET_DIR}" ] || [ ! -f "${TARGET_DIR}/SHA256SUMS" ]; then
  echo "ERROR: Invalid backup directory or missing SHA256SUMS in ${TARGET_DIR}"
  exit 1
fi

echo "[1/4] Verifying SHA-256 integrity of backup files..."
(cd "${TARGET_DIR}" && sha256sum -c SHA256SUMS)

echo "[2/4] Restoring PostgreSQL database (${DB_NAME})..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q "^${DB_CONTAINER}$"; then
  cat "${TARGET_DIR}/database.dump" | docker exec -i "${DB_CONTAINER}" pg_restore -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists --no-owner
else
  PGPASSWORD="${DB_PASSWORD:-postgres}" pg_restore -h "${DB_HOST:-127.0.0.1}" -p "${DB_PORT:-5432}" -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists --no-owner "${TARGET_DIR}/database.dump"
fi

echo "[3/4] Restoring MinIO evidence bucket (${MINIO_BUCKET})..."
if command -v mc >/dev/null 2>&1 && [ -d "${TARGET_DIR}/minio" ]; then
  mc mirror --overwrite "${TARGET_DIR}/minio" "${MINIO_ALIAS}/${MINIO_BUCKET}"
fi

echo "[4/4] Verifying audit_events SHA-256 hash chain..."
php ./backend/artisan audit:verify-chain

echo "Restore completed & verified successfully from: ${TARGET_DIR}"
