#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Non-destructive PostgreSQL Backup -> Isolated Restore -> Audit Hash-Chain Verification Drill.
#>
param(
    [string]$DbHost = "127.0.0.1",
    [int]$DbPort = 5432,
    [string]$DbUser = "postgres",
    [string]$SourceDb = "htx_ocop",
    [string]$DrDb = "htx_ocop_dr_verify"
)

$ErrorActionPreference = "Stop"

# Read DB credentials from backend/.env if not already provided in environment
$envFile = Join-Path $PSScriptRoot "..\..\backend\.env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        if ($_ -match '^\s*(DB_HOST|DB_PORT|DB_DATABASE|DB_USERNAME|DB_PASSWORD)=(.*)$') {
            $k = $matches[1]; $v = $matches[2].Trim().Trim('"').Trim("'")
            if ($k -eq 'DB_PASSWORD' -and -not $env:PGPASSWORD) { $env:PGPASSWORD = $v }
            if ($k -eq 'DB_HOST' -and $DbHost -eq '127.0.0.1' -and $v) { $DbHost = $v }
            if ($k -eq 'DB_PORT' -and $DbPort -eq 5432 -and $v) { $DbPort = [int]$v }
            if ($k -eq 'DB_DATABASE' -and $SourceDb -eq 'htx_ocop' -and $v) { $SourceDb = $v }
            if ($k -eq 'DB_USERNAME' -and $DbUser -eq 'postgres' -and $v) { $DbUser = $v }
        }
    }
}

# Auto-discover PostgreSQL client binaries on Windows (PATH / Program Files / Laragon)
if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
    $candidates = @(
        Get-ChildItem "C:\Program Files\PostgreSQL\*\bin" -ErrorAction SilentlyContinue
        Get-ChildItem "C:\laragon\bin\postgresql\*\bin" -ErrorAction SilentlyContinue
    ) | Select-Object -Last 1 -ExpandProperty FullName
    if ($candidates) {
        $env:Path = "$candidates;$env:Path"
    }
}
if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue) -or -not (Get-Command psql -ErrorAction SilentlyContinue)) {
    throw "pg_dump/psql not found in PATH, Program Files, or Laragon. Install PostgreSQL client tools or run verify-backup-restore-drill.sh inside Linux/CI."
}

$tmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("htx_dr_" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmpDir | Out-Null
$dumpFile = Join-Path $tmpDir "dr.dump"

try {
    Write-Host "[1/5] Dumping source PostgreSQL database '$SourceDb'..." -ForegroundColor Cyan
    & pg_dump -h $DbHost -p $DbPort -U $DbUser -Fc $SourceDb -f $dumpFile
    if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
    $hash = (Get-FileHash -Path $dumpFile -Algorithm SHA256).Hash
    Write-Host "  Dump SHA-256: $hash"

    Write-Host "[2/5] Creating isolated DR database '$DrDb'..." -ForegroundColor Cyan
    & psql -h $DbHost -p $DbPort -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS `"$DrDb`" WITH (FORCE);" | Out-Null
    & psql -h $DbHost -p $DbPort -U $DbUser -d postgres -c "CREATE DATABASE `"$DrDb`";" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "CREATE DATABASE failed" }

    Write-Host "[3/5] Restoring dump into '$DrDb'..." -ForegroundColor Cyan
    & pg_restore -h $DbHost -p $DbPort -U $DbUser -d $DrDb --no-owner --no-privileges $dumpFile
    if ($LASTEXITCODE -ne 0) { throw "pg_restore failed" }

    Write-Host "[4/5] Checking audit_events row parity..." -ForegroundColor Cyan
    $srcCount = (& psql -h $DbHost -p $DbPort -U $DbUser -d $SourceDb -tAc "SELECT COUNT(*) FROM audit_events;").Trim()
    $drCount = (& psql -h $DbHost -p $DbPort -U $DbUser -d $DrDb -tAc "SELECT COUNT(*) FROM audit_events;").Trim()
    Write-Host "  Source audit_events: $srcCount | Restored audit_events: $drCount"
    if ($srcCount -ne $drCount) { throw "Row count mismatch between source ($srcCount) and restored ($drCount)" }

    Write-Host "[5/5] Verifying SHA-256 audit hash-chain & db-doctor on restored DB..." -ForegroundColor Cyan
    Push-Location (Join-Path $PSScriptRoot "..\..\backend")
    try {
        $prevDb = $env:DB_DATABASE
        $env:DB_DATABASE = $DrDb
        php artisan audit:verify-chain
        if ($LASTEXITCODE -ne 0) { throw "audit:verify-chain failed on restored DB" }
        php artisan system:db-doctor
        if ($LASTEXITCODE -ne 0) { throw "system:db-doctor failed on restored DB" }
    } finally {
        $env:DB_DATABASE = $prevDb
        Pop-Location
    }

    Write-Host "`n[PASS] Backup/Restore DR drill verified with 0 data loss and intact SHA-256 chain." -ForegroundColor Green
} finally {
    & psql -h $DbHost -p $DbPort -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS `"$DrDb`" WITH (FORCE);" 2>$null | Out-Null
    Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
}
