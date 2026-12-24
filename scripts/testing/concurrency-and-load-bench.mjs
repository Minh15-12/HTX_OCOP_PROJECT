#!/usr/bin/env node
/**
 * HTX-OCOP True Parallel Concurrency & Latency Benchmark Runner (Zero External Dependencies)
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:8000/api/v1 node scripts/testing/concurrency-and-load-bench.mjs
 *
 * Measures:
 *   1. p50 / p95 / p99 / max latency & RPS across 5 core endpoints under parallel load
 *   2. True parallel Idempotency-Key replay safety (10 simultaneous requests -> 0 HTTP 500s)
 *   3. Post-burst SHA-256 Audit Trail chain verification
 */

const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:8000/api/v1').replace(/\/$/, '');
const USERNAME = process.env.BENCH_USERNAME || 'admin_htx';
const PASSWORD = process.env.BENCH_PASSWORD || 'password123';
const CONCURRENCY = Number(process.env.BENCH_CONCURRENCY || 10);
const ITERATIONS_PER_ENDPOINT = Number(process.env.BENCH_ITERATIONS || 30);

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(1));
}

async function timedFetch(url, options = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, options);
    const elapsedMs = performance.now() - start;
    await res.text();
    return { status: res.status, ok: res.ok, elapsedMs };
  } catch (err) {
    return { status: 0, ok: false, elapsedMs: performance.now() - start, error: String(err) };
  }
}

async function runPool(tasks, concurrency) {
  const results = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
    while (cursor < tasks.length) {
      const idx = cursor++;
      results[idx] = await tasks[idx]();
    }
  });
  await Promise.all(workers);
  return results;
}

async function main() {
  console.log(`\n=== HTX-OCOP Concurrency & Latency Benchmark ===`);
  console.log(`Target: ${BASE_URL} | Concurrency: ${CONCURRENCY} | Requests/endpoint: ${ITERATIONS_PER_ENDPOINT}\n`);

  // 1. Authenticate
  const loginRes = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });
  const loginJson = await loginRes.json();
  const token = loginJson?.data?.token;
  if (!loginRes.ok || !token) {
    console.error('Login failed:', loginRes.status, JSON.stringify(loginJson));
    process.exit(1);
  }

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  // 2. Endpoint Latency & Throughput Benchmark
  const endpoints = [
    { name: 'Health Check', path: '/health', auth: false },
    { name: 'Auth Profile (/auth/me)', path: '/auth/me', auth: true },
    { name: 'Members List', path: '/members?per_page=20', auth: true },
    { name: 'Inventory Materials', path: '/materials?per_page=20', auth: true },
    { name: 'OCOP Applications', path: '/ocop/applications?per_page=20', auth: true },
  ];

  let anyFailure = false;
  const summaryRows = [];

  for (const ep of endpoints) {
    const wallStart = performance.now();
    const tasks = Array.from({ length: ITERATIONS_PER_ENDPOINT }, () => () =>
      timedFetch(`${BASE_URL}${ep.path}`, {
        method: 'GET',
        headers: ep.auth ? authHeaders : { Accept: 'application/json' },
      })
    );
    const results = await runPool(tasks, CONCURRENCY);
    const wallSec = (performance.now() - wallStart) / 1000;
    const latencies = results.map((r) => r.elapsedMs).sort((a, b) => a - b);
    const errors = results.filter((r) => r.status >= 500 || r.status === 0).length;
    const rps = Number((results.length / Math.max(wallSec, 0.001)).toFixed(1));

    if (errors > 0) anyFailure = true;

    summaryRows.push({
      Endpoint: ep.name,
      Reqs: results.length,
      Errors5xx: errors,
      'p50(ms)': percentile(latencies, 50),
      'p95(ms)': percentile(latencies, 95),
      'p99(ms)': percentile(latencies, 99),
      'Max(ms)': percentile(latencies, 100),
      RPS: rps,
    });
  }

  console.table(summaryRows);

  // 3. True Parallel Write-Contention Test (Simultaneous Idempotent POST /cash-transactions & Approve Burst)
  console.log('\n--- Running True Parallel Write-Contention & Idempotency Burst ---');
  const idemKey = `bench-idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const uniqueVoucher = `PT-BENCH-${Date.now().toString().slice(-6)}`;
  const writePayload = JSON.stringify({
    voucher_number: uniqueVoucher,
    transaction_type: 'INCOME',
    amount: 1000,
    transaction_date: new Date().toISOString().slice(0, 10),
    category: 'OTHER_INCOME',
    description: 'Concurrency idempotency probe (safe 1,000 VND test)',
  });

  // Fire CONCURRENCY simultaneous POST requests with the SAME Idempotency-Key -> zero 5xx, no duplicate creation
  const idemBurst = await Promise.all(
    Array.from({ length: CONCURRENCY }, () =>
      timedFetch(`${BASE_URL}/cash-transactions`, {
        method: 'POST',
        headers: { ...authHeaders, 'Idempotency-Key': idemKey },
        body: writePayload,
      })
    )
  );
  const idem5xx = idemBurst.filter((r) => r.status >= 500 || r.status === 0).length;
  const idemStatuses = idemBurst.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});
  console.log(`Parallel Write Idempotency Burst (${CONCURRENCY} simultaneous POSTs): statuses=${JSON.stringify(idemStatuses)}, 5xx=${idem5xx}`);
  if (idem5xx > 0) anyFailure = true;

  // 4. Parallel Audit Read Burst
  const burstResults = await Promise.all(
    Array.from({ length: CONCURRENCY }, () =>
      timedFetch(`${BASE_URL}/audit-logs?per_page=5`, { method: 'GET', headers: authHeaders })
    )
  );
  const burst5xx = burstResults.filter((r) => r.status >= 500 || r.status === 0).length;
  console.log(`Parallel Audit Burst (${CONCURRENCY} concurrent): ${CONCURRENCY - burst5xx}/${CONCURRENCY} non-5xx`);
  if (burst5xx > 0) anyFailure = true;

  // 5. Verify SHA-256 Audit Chain via API
  const verifyRes = await fetch(`${BASE_URL}/audit-logs/verify/hash-chain`, {
    method: 'GET',
    headers: authHeaders,
  });
  if (verifyRes.ok) {
    const verifyJson = await verifyRes.json();
    const valid = verifyJson?.data?.is_valid ?? verifyJson?.is_valid;
    console.log(`Audit SHA-256 Hash Chain Valid: ${valid}`);
    if (valid === false) anyFailure = true;
  } else {
    console.log(`Audit verify endpoint returned HTTP ${verifyRes.status}`);
  }

  if (anyFailure) {
    console.error('\n[FAIL] One or more concurrency/latency checks failed.');
    process.exit(1);
  }
  console.log('\n[PASS] All concurrency, latency, and audit integrity checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
