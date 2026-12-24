#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Runs Code Coverage for both Backend (PHPUnit + PCOV) and Frontend (Vitest + V8).
#>
$ErrorActionPreference = "Stop"

Write-Host "=== 1. Backend PHPUnit Coverage (PCOV — Core Security/Finance/OCOP/Unit) ===" -ForegroundColor Cyan
Push-Location (Join-Path $PSScriptRoot "..\..\backend")
try {
    php -d pcov.enabled=1 -d pcov.directory=app vendor/bin/phpunit `
        tests/Unit `
        tests/Feature/Security `
        tests/Feature/SurplusDistributionLifecycleTest.php `
        tests/Feature/FinanceCashPostingAndSurplusTest.php `
        tests/Feature/AuditHashChainIntegrityTest.php `
        --coverage-text=coverage/coverage-summary.txt `
        --coverage-clover=coverage/clover.xml
    Get-Content coverage/coverage-summary.txt -TotalCount 25
} finally {
    Pop-Location
}

Write-Host "`n=== 2. Frontend Vitest Coverage (V8 — Core Stores/Auth/Scoring/Formatters) ===" -ForegroundColor Cyan
Push-Location (Join-Path $PSScriptRoot "..\..\frontend")
try {
    npm run test:coverage
} finally {
    Pop-Location
}
