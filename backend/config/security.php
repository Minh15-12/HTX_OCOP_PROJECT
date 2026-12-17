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
];
