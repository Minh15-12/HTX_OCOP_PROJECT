#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Level 3 Infrastructure & Configuration Security Verification (OWASP ASVS V14)
# Runs against isolated local/staging Docker endpoints — NEVER production public hosts.
# ==============================================================================

BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:8000}"
MINIO_URL="${MINIO_URL:-http://127.0.0.1:9000}"
MINIO_BUCKET="${MINIO_BUCKET:-htx-ocop-evidence}"

PASS=0
FAIL=0

check_pass() {
  echo "[PASS] $1"
  PASS=$((PASS + 1))
}

check_fail() {
  echo "[FAIL] $1" >&2
  FAIL=$((FAIL + 1))
}

echo "=== 1. Static Configuration Hardening Checks ==="

if grep -q "APP_DEBUG=false" docker-compose.prod.yml; then
  check_pass "docker-compose.prod.yml enforces APP_DEBUG=false"
else
  check_fail "docker-compose.prod.yml must enforce APP_DEBUG=false"
fi

if grep -q "MALWARE_FAIL_CLOSED=true" docker-compose.prod.yml && grep -q "clamav:" docker-compose.prod.yml; then
  check_pass "docker-compose.prod.yml configures internal ClamAV with Fail-Closed"
else
  check_fail "docker-compose.prod.yml missing ClamAV or MALWARE_FAIL_CLOSED=true"
fi

if grep -q "server_tokens off;" backend/docker/nginx/default.conf && grep -q "server_tokens off;" backend/docker/nginx/backend-http.conf; then
  check_pass "Backend Nginx configs disable server_tokens"
else
  check_fail "Backend Nginx configs must set server_tokens off;"
fi

if grep -q "/storage/.*\.(php" backend/docker/nginx/default.conf && grep -q "/storage/.*\.(php" docker/nginx/conf.d/htx_ocop.conf; then
  check_pass "Nginx configs block PHP execution inside /storage/"
else
  check_fail "Nginx configs must block PHP execution inside /storage/"
fi

if grep -q "anonymous set none" docker-compose.prod.yml; then
  check_pass "MinIO bucket provisioning enforces private anonymous policy (none)"
else
  check_fail "MinIO bucket must disable anonymous public access"
fi

if ! grep -q '"xlsx"[[:space:]]*:' frontend/package.json && ! grep -q '"exceljs"[[:space:]]*:' frontend/package.json && grep -q '"fflate"[[:space:]]*:' frontend/package.json; then
  check_pass "Frontend uses zero-CVE OpenXML/fflate engine (no legacy xlsx/exceljs)"
else
  check_fail "Frontend package.json still references legacy xlsx/exceljs or misses fflate"
fi

if grep -q "script-src " frontend/Dockerfile && ! grep -E "script-src[^;]*unsafe-inline" frontend/Dockerfile; then
  check_pass "Frontend Nginx CSP disallows unsafe-inline scripts"
else
  check_fail "Frontend Nginx CSP must disallow unsafe-inline in script-src"
fi

if grep -q "AttachAuthCookieToken" backend/bootstrap/app.php; then
  check_pass "Backend registers HttpOnly cookie auth middleware (OWASP ASVS V3.4)"
else
  check_fail "Backend must register AttachAuthCookieToken middleware"
fi

if grep -q "REVOKE UPDATE, DELETE, TRUNCATE" docker/postgres/hardening-least-privilege.sql; then
  check_pass "PostgreSQL least-privilege hardening script revokes UPDATE/DELETE/TRUNCATE on audit_events"
else
  check_fail "Missing PostgreSQL least-privilege audit_events hardening script"
fi

echo ""
echo "=== 2. Live Runtime Checks (if services are reachable) ==="

if curl --noproxy '127.0.0.1,localhost' -fsS -o /dev/null --max-time 3 "${BACKEND_URL}/api/v1/health" 2>/dev/null; then
  HEADERS=$(curl --noproxy '127.0.0.1,localhost' -sSI --max-time 5 "${BACKEND_URL}/api/v1/health")

  for hdr in "x-content-type-options: nosniff" "x-frame-options: deny" "referrer-policy:" "content-security-policy:"; do
    if echo "${HEADERS}" | grep -iq "${hdr}"; then
      check_pass "API header present: ${hdr}"
    else
      check_fail "API header missing: ${hdr}"
    fi
  done

  ENV_CODE=$(curl --noproxy '127.0.0.1,localhost' -sS -o /dev/null -w "%{http_code}" --max-time 5 "${BACKEND_URL}/.env")
  if [[ "${ENV_CODE}" == "403" || "${ENV_CODE}" == "404" ]]; then
    check_pass "/.env is not publicly accessible (HTTP ${ENV_CODE})"
  else
    check_fail "/.env returned unexpected HTTP ${ENV_CODE}"
  fi
else
  echo "[SKIP] Backend not reachable at ${BACKEND_URL}; skipping live HTTP checks."
fi

if curl --noproxy '127.0.0.1,localhost' -fsS -o /dev/null --max-time 3 "${MINIO_URL}/minio/health/live" 2>/dev/null; then
  MINIO_ANON_CODE=$(curl --noproxy '127.0.0.1,localhost' -sS -o /dev/null -w "%{http_code}" --max-time 5 "${MINIO_URL}/${MINIO_BUCKET}/")
  if [[ "${MINIO_ANON_CODE}" == "403" || "${MINIO_ANON_CODE}" == "404" ]]; then
    check_pass "MinIO bucket '${MINIO_BUCKET}' rejects anonymous listing (HTTP ${MINIO_ANON_CODE})"
  else
    check_fail "MinIO bucket '${MINIO_BUCKET}' returned unexpected HTTP ${MINIO_ANON_CODE} on anonymous GET"
  fi
else
  echo "[SKIP] MinIO not reachable at ${MINIO_URL}; skipping live bucket access check."
fi

echo ""
echo "Summary: ${PASS} passed, ${FAIL} failed."
[[ "${FAIL}" -eq 0 ]]
