#!/usr/bin/env node
/**
 * Suite 4 — Curated Algorithmic Mutation Sensitivity Verifier (Measures Real MSI %)
 *
 * Proves that the test suite does NOT merely execute lines (Coverage) — it actively
 * KILLS subtle algorithmic bugs injected into core Finance, Security, FSM, and OCOP engines.
 *
 * Safety: Every single mutation is reverted byte-for-byte in a `finally` block.
 *
 * Usage:
 *   node scripts/testing/run-mutation-check.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(process.cwd());

const MUTANTS = [
  {
    id: 'MUT-01-HAMILTON-SKIP-REMAINDER',
    description: 'SurplusAllocationCalculator: skip Hamilton largest-remainder redistribution (causes 1-dong drift)',
    file: 'backend/app/Modules/Finance/Application/Services/SurplusAllocationCalculator.php',
    find: 'if ($residualUnits > 0) {',
    replace: 'if ($residualUnits > 999999999) {',
    cmd: 'php artisan test tests/Unit/Correctness/AlgorithmPropertyAndMetamorphicTest.php tests/Unit/Finance/SurplusAllocationBoundaryTest.php',
    cwd: 'backend',
  },
  {
    id: 'MUT-02-HAMILTON-WRONG-SORT',
    description: 'SurplusAllocationCalculator: invert tie-break remainder ordering',
    file: 'backend/app/Modules/Finance/Application/Services/SurplusAllocationCalculator.php',
    find: '$diff = $remainders[$b] <=> $remainders[$a];',
    replace: '$diff = $remainders[$a] <=> $remainders[$b];',
    cmd: 'php artisan test tests/Unit/Correctness/AlgorithmPropertyAndMetamorphicTest.php',
    cwd: 'backend',
  },
  {
    id: 'MUT-03-TOTP-DISABLE-REPLAY-GUARD',
    description: 'TotpService: disable OTP replay protection (ASVS V2.8 bypass)',
    file: 'backend/app/Modules/Identity/Application/Services/TotpService.php',
    find: 'if (!Cache::add($replayKey, 1, $ttlSeconds)) {',
    replace: 'if (false && !Cache::add($replayKey, 1, $ttlSeconds)) {',
    cmd: 'php artisan test tests/Unit/Identity/TotpAndFilenameSecurityUnitTest.php',
    cwd: 'backend',
  },
  {
    id: 'MUT-04-TOTP-WRONG-HASH-TRUNCATION',
    description: 'TotpService: corrupt RFC 6238 dynamic truncation mask (0x7F -> 0x3F)',
    file: 'backend/app/Modules/Identity/Application/Services/TotpService.php',
    find: '((ord($hash[$offset]) & 0x7F) << 24)',
    replace: '((ord($hash[$offset]) & 0x3F) << 24)',
    cmd: 'php artisan test tests/Unit/Identity/TotpAndFilenameSecurityUnitTest.php',
    cwd: 'backend',
  },
  {
    id: 'MUT-05-FSM-CRITERIA-SCORE-GATE',
    description: 'CriteriaVersion: bypass 100.00 score check on publish()',
    file: 'backend/app/Modules/Ocop/Criteria/Domain/Entities/CriteriaVersion.php',
    find: 'if (abs($totalScore - 100.00) > 0.001) {',
    replace: 'if (abs($totalScore - 100.00) > 50.0) {',
    cmd: 'php artisan test tests/Unit/Correctness/ExhaustiveFsmMatrixTest.php',
    cwd: 'backend',
  },
  {
    id: 'MUT-06-FSM-CASH-POST-FROM-DRAFT',
    description: 'CashTransaction: allow posting directly from DRAFT without APPROVED',
    file: 'backend/app/Modules/Finance/Domain/Entities/CashTransaction.php',
    find: "if (\$this->status !== 'APPROVED') {",
    replace: "if (\$this->status === 'REVERSED') {",
    cmd: 'php artisan test tests/Unit/Correctness/ExhaustiveFsmMatrixTest.php',
    cwd: 'backend',
  },
  {
    id: 'MUT-07-FSM-STOCK-APPROVE-FROM-DRAFT',
    description: 'StockIssue: allow approving directly from DRAFT bypassing SUBMITTED',
    file: 'backend/app/Modules/Inventory/Domain/Entities/StockIssue.php',
    find: "if (\$this->status !== 'SUBMITTED') {",
    replace: "if (\$this->status === 'CANCELLED') {",
    cmd: 'php artisan test tests/Unit/Correctness/ExhaustiveFsmMatrixTest.php',
    cwd: 'backend',
  },
  {
    id: 'MUT-08-OCOP-BOUNDARY-STRICT-GT',
    description: 'ocopScoring.ts: change >= to > on 5-star boundary (breaks exact 90.0 score)',
    file: 'frontend/src/features/ocop/utils/ocopScoring.ts',
    find: 'if (totalScore >= thresholds.five) {',
    replace: 'if (totalScore > thresholds.five) {',
    cmd: 'npx vitest run src/__tests__/ocopGoldenParity.test.ts',
    cwd: 'frontend',
  },
  {
    id: 'MUT-09-OCOP-BOUNDARY-3STAR-GT',
    description: 'ocopScoring.ts: change >= to > on 3-star boundary (breaks exact 50.0 score)',
    file: 'frontend/src/features/ocop/utils/ocopScoring.ts',
    find: '} else if (totalScore >= thresholds.three) {',
    replace: '} else if (totalScore > thresholds.three) {',
    cmd: 'npx vitest run src/__tests__/ocopGoldenParity.test.ts',
    cwd: 'frontend',
  },
  {
    id: 'MUT-10-OCOP-CLAMP-REMOVED',
    description: 'ocopScoring.ts: remove maxScore upper clamping (allows >100 total score)',
    file: 'frontend/src/features/ocop/utils/ocopScoring.ts',
    find: 'const val = Number.isFinite(numeric) ? Math.min(Math.max(numeric, 0), ind.maxScore) : 0;',
    replace: 'const val = Number.isFinite(numeric) ? Math.max(numeric, 0) : 0;',
    cmd: 'npx vitest run src/__tests__/ocopGoldenParity.test.ts',
    cwd: 'frontend',
  },
];

let killed = 0;
let survived = 0;
const results = [];

console.log(`\n=== HTX-OCOP Algorithmic Mutation Sensitivity Check (${MUTANTS.length} Mutants) ===\n`);

for (const m of MUTANTS) {
  const fullPath = path.join(ROOT, m.file);
  const original = fs.readFileSync(fullPath, 'utf8');

  if (!original.includes(m.find)) {
    console.error(`[ERROR] Target snippet not found for ${m.id} in ${m.file}`);
    process.exit(1);
  }

  const mutated = original.replace(m.find, m.replace);
  let status = 'SURVIVED';

  try {
    fs.writeFileSync(fullPath, mutated, 'utf8');
    execSync(m.cmd, { cwd: path.join(ROOT, m.cwd), stdio: 'pipe', timeout: 60000 });
    // If test command exited 0 under mutation, the mutant SURVIVED!
    survived += 1;
    status = 'SURVIVED';
  } catch {
    // Non-zero exit means our tests detected and KILLED the mutant!
    killed += 1;
    status = 'KILLED';
  } finally {
    fs.writeFileSync(fullPath, original, 'utf8');
  }

  results.push({ Mutant: m.id, Status: status, Target: path.basename(m.file) });
  console.log(`  [${status}] ${m.id} — ${m.description}`);
}

const msi = ((killed / MUTANTS.length) * 100).toFixed(1);
console.log(`\nSummary: ${killed}/${MUTANTS.length} KILLED, ${survived} SURVIVED | Mutation Score Indicator (MSI): ${msi}%`);

if (survived > 0) {
  console.error('\n[FAIL] Some algorithmic mutants survived — strengthen assertions!');
  process.exit(1);
}
console.log('\n[PASS] 100% of algorithmic mutants killed.');
