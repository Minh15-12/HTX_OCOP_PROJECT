<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Malware Scanning Configuration (OWASP ASVS V12.4.2 — Method 2A)
    |--------------------------------------------------------------------------
    |
    | Synchronous INSTREAM scanning via internal ClamAV daemon before files are
    | written to MinIO/local storage or recorded in PostgreSQL.
    |
    */
    'malware_scan' => [
        'enabled' => filter_var(env('MALWARE_SCAN_ENABLED', false), FILTER_VALIDATE_BOOL),

        // Supported drivers: 'clamav' (TCP clamd zINSTREAM), 'eicar_pattern' (isolated test driver)
        'driver' => env('MALWARE_SCAN_DRIVER', 'clamav'),

        // Fail-Closed policy (docs/14_SECURITY_DESIGN.md Section 3.4)
        'fail_closed' => filter_var(env('MALWARE_FAIL_CLOSED', true), FILTER_VALIDATE_BOOL),

        'max_scan_bytes' => (int) env('MALWARE_SCAN_MAX_BYTES', 52428800), // 50 MB

        'clamav' => [
            'host' => env('CLAMAV_HOST', '127.0.0.1'),
            'port' => (int) env('CLAMAV_PORT', 3310),
            'timeout_seconds' => (int) env('CLAMAV_TIMEOUT', 15),
            'chunk_bytes' => 65536, // 64 KB
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | HttpOnly Auth Cookie Configuration (OWASP ASVS V3.4)
    |--------------------------------------------------------------------------
    |
    | Browser SPAs authenticate via HttpOnly + SameSite cookie instead of storing
    | raw Bearer tokens in localStorage, while API clients/tests may still use
    | explicit Authorization: Bearer headers.
    |
    */
    'auth_cookie' => [
        'name' => env('AUTH_COOKIE_NAME', 'htx_ocop_auth'),
        'same_site' => env('AUTH_COOKIE_SAME_SITE', 'lax'),
        'secure' => env('AUTH_COOKIE_SECURE') !== null
            ? filter_var(env('AUTH_COOKIE_SECURE'), FILTER_VALIDATE_BOOL)
            : null,
        'path' => '/',
        'domain' => env('AUTH_COOKIE_DOMAIN', null),
        'csrf_header' => 'X-Requested-With',
    ],

    /*
    |--------------------------------------------------------------------------
    | Account Lockout Policy (OWASP ASVS V2.2.1)
    |--------------------------------------------------------------------------
    */
    'lockout' => [
        'max_attempts' => (int) env('AUTH_LOCKOUT_MAX_ATTEMPTS', 5),
        'duration_minutes' => (int) env('AUTH_LOCKOUT_MINUTES', 15),
    ],

    /*
    |--------------------------------------------------------------------------
    | RFC 6238 TOTP Multi-Factor Authentication (OWASP ASVS V2.8)
    |--------------------------------------------------------------------------
    */
    'totp' => [
        'issuer' => env('TOTP_ISSUER', 'HTX-OCOP'),
        'digits' => 6,
        'period' => 30,
        'window' => 1,
        'recovery_code_count' => 8,
    ],
];
