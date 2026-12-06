#!/usr/bin/env bash
set -euo pipefail

# HTX-OCOP Production Backup Script (PostgreSQL + MinIO + SHA-256 Manifest)
BACKUP_ROOT="${BACKUP_ROOT:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/${TIMESTAMP}"
DB_CONTAINER="${DB_CONTAINER:-htx-ocop-db}"
DB_NAME="${DB_DATABASE:-htx_ocop}"
DB_USER="${DB_USERNAME:-postgres}"
MINIO_ALIAS="${MINIO_ALIAS:-local}"
MINIO_BUCKET="${AWS_BUCKET:-htx-ocop-evidence}"

mkdir -p "${TARGET_DIR}/minio"

echo "[1/3] Dumping PostgreSQL database (${DB_NAME})..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q "^${DB_CONTAINER}$"; then
  docker exec -t "${DB_CONTAINER}" pg_dump -U "${DB_USER}" -Fc "${DB_NAME}" > "${TARGET_DIR}/database.dump"
else
  PGPASSWORD="${DB_PASSWORD:-postgres}" pg_dump -h "${DB_HOST:-127.0.0.1}" -p "${DB_PORT:-5432}" -U "${DB_USER}" -Fc "${DB_NAME}" > "${TARGET_DIR}/database.dump"
fi

echo "[2/3] Mirroring MinIO evidence bucket (${MINIO_BUCKET})..."
if command -v mc >/dev/null 2>&1; then
  mc mirror --overwrite "${MINIO_ALIAS}/${MINIO_BUCKET}" "${TARGET_DIR}/minio"
else
  echo "  -> MinIO client 'mc' not installed locally; skipping bucket mirror or copying local storage fallback."
  if [ -d "./backend/storage/app/evidences" ]; then
    cp -r ./backend/storage/app/evidences "${TARGET_DIR}/minio/"
  fi
fi

echo "[3/3] Generating SHA-256 verification manifest..."
(cd "${TARGET_DIR}" && find . -type f ! -name "SHA256SUMS" -print0 | xargs -0 sha256sum > SHA256SUMS)

echo "Backup completed cleanly at: ${TARGET_DIR}"
