param(
    [string]$BackendUrl = "http://127.0.0.1:8000",
    [string]$MinioUrl = "http://127.0.0.1:9000",
    [string]$MinioBucket = "htx-ocop-evidence"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$Pass = 0
$Fail = 0

function Check-Pass([string]$Message) {
    Write-Host "[PASS] $Message" -ForegroundColor Green
    $script:Pass++
}

function Check-Fail([string]$Message) {
    Write-Host "[FAIL] $Message" -ForegroundColor Red
    $script:Fail++
}

Write-Host "=== 1. Static Configuration Hardening Checks (OWASP ASVS V14) ==="

$prodCompose = Get-Content (Join-Path $RepoRoot "docker-compose.prod.yml") -Raw
if ($prodCompose -match "APP_DEBUG=false") {
    Check-Pass "docker-compose.prod.yml enforces APP_DEBUG=false"
} else {
    Check-Fail "docker-compose.prod.yml must enforce APP_DEBUG=false"
}

if (($prodCompose -match "MALWARE_FAIL_CLOSED=true") -and ($prodCompose -match "clamav:")) {
    Check-Pass "docker-compose.prod.yml configures internal ClamAV with Fail-Closed"
} else {
    Check-Fail "docker-compose.prod.yml missing ClamAV or MALWARE_FAIL_CLOSED=true"
}

if ($prodCompose -match "anonymous set none") {
    Check-Pass "MinIO bucket provisioning enforces private anonymous policy (none)"
} else {
    Check-Fail "MinIO bucket provisioning must disable anonymous access"
}

$nginxDefault = Get-Content (Join-Path $RepoRoot "backend\docker\nginx\default.conf") -Raw
$nginxHttp = Get-Content (Join-Path $RepoRoot "backend\docker\nginx\backend-http.conf") -Raw
$nginxProd = Get-Content (Join-Path $RepoRoot "docker\nginx\conf.d\htx_ocop.conf") -Raw

if (($nginxDefault -match "server_tokens off;") -and ($nginxHttp -match "server_tokens off;")) {
    Check-Pass "Backend Nginx configs disable server_tokens"
} else {
    Check-Fail "Backend Nginx configs must set server_tokens off;"
}

if (($nginxDefault -match "/storage/.*\\\.\(php") -and ($nginxProd -match "/storage/.*\\\.\(php")) {
    Check-Pass "Nginx configs block PHP execution inside /storage/"
} else {
    Check-Fail "Nginx configs must block PHP execution inside /storage/"
}

$frontendPkg = Get-Content (Join-Path $RepoRoot "frontend\package.json") -Raw
if (($frontendPkg -notmatch '"xlsx"\s*:') -and ($frontendPkg -notmatch '"exceljs"\s*:') -and ($frontendPkg -match '"fflate"\s*:')) {
    Check-Pass "Frontend uses zero-CVE OpenXML/fflate engine (no legacy xlsx/exceljs)"
} else {
    Check-Fail "Frontend package.json still references xlsx/exceljs or misses fflate"
}

Write-Host ""
Write-Host "=== 2. Live Runtime Checks (optional when Docker/local stack is running) ==="

try {
    $health = Invoke-WebRequest -Uri "$BackendUrl/api/v1/health" -Method Get -TimeoutSec 3 -UseBasicParsing
    foreach ($hdr in @("X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Content-Security-Policy")) {
        if ($health.Headers[$hdr]) {
            Check-Pass "API header present: $hdr = $($health.Headers[$hdr])"
        } else {
            Check-Fail "API header missing: $hdr"
        }
    }
} catch {
    Write-Host "[SKIP] Backend not reachable at $BackendUrl; skipping live HTTP header checks." -ForegroundColor Yellow
}

try {
    $null = Invoke-WebRequest -Uri "$MinioUrl/minio/health/live" -Method Get -TimeoutSec 3 -UseBasicParsing
    try {
        $resp = Invoke-WebRequest -Uri "$MinioUrl/$MinioBucket/" -Method Get -TimeoutSec 3 -UseBasicParsing
        Check-Fail "MinIO bucket '$MinioBucket' allowed anonymous GET (HTTP $($resp.StatusCode))"
    } catch {
        $statusCode = [int]$_.Exception.Response.StatusCode
        if ($statusCode -eq 403 -or $statusCode -eq 404) {
            Check-Pass "MinIO bucket '$MinioBucket' rejects anonymous GET (HTTP $statusCode)"
        } else {
            Check-Fail "MinIO bucket returned unexpected HTTP $statusCode"
        }
    }
} catch {
    Write-Host "[SKIP] MinIO not reachable at $MinioUrl; skipping live bucket access check." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Summary: $Pass passed, $Fail failed."
if ($Fail -gt 0) { exit 1 }
