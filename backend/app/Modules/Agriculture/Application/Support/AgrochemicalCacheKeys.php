<?php

namespace Modules\Agriculture\Application\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Centralized versioned cache keys for Agrochemical Catalog, Compatibility Rules,
 * and Cooperative ICS Policy thresholds.
 */
final class AgrochemicalCacheKeys
{
    public const DEFAULT_TTL_SECONDS = 21600; // 6 hours

    public static function globalCatalogVersionHashKey(): string
    {
        return 'agrochem:catalog:global_version_hash';
    }

    public static function tenantCatalogVersionHashKey(string $cooperativeId): string
    {
        return "agrochem:tenant:{$cooperativeId}:version_hash";
    }

    public static function activeVersionForDateKey(string $dateYmd): string
    {
        return "agrochem:catalog:active_version:{$dateYmd}";
    }

    public static function clientRulesBundleKey(string $cooperativeId, string $versionHash): string
    {
        return "agrochem:tenant:{$cooperativeId}:bundle:{$versionHash}";
    }

    public static function icsPolicyKey(string $cooperativeId): string
    {
        return "agrochem:tenant:{$cooperativeId}:ics_policy";
    }

    public static function getGlobalVersionHash(): string
    {
        return (string) Cache::rememberForever(
            self::globalCatalogVersionHashKey(),
            fn (): string => substr(hash('sha256', 'agrochem-init-'.now()->timestamp), 0, 16)
        );
    }

    public static function bumpGlobalVersionHash(?string $explicitHash = null): string
    {
        $next = $explicitHash
            ? substr($explicitHash, 0, 16)
            : substr(hash('sha256', (string) Str::uuid().'|'.now()->timestamp), 0, 16);

        Cache::forever(self::globalCatalogVersionHashKey(), $next);

        return $next;
    }

    public static function getTenantVersionHash(string $cooperativeId): string
    {
        $global = self::getGlobalVersionHash();
        $tenantSuffix = (string) Cache::rememberForever(
            self::tenantCatalogVersionHashKey($cooperativeId),
            fn (): string => 'init'
        );

        return substr(hash('sha256', $global.'|'.$tenantSuffix), 0, 16);
    }

    public static function bumpTenantVersionHash(string $cooperativeId): string
    {
        $suffix = substr((string) Str::uuid(), 0, 12);
        Cache::forever(self::tenantCatalogVersionHashKey($cooperativeId), $suffix);

        return self::getTenantVersionHash($cooperativeId);
    }

    public static function forgetTenantIcsPolicy(string $cooperativeId): void
    {
        Cache::forget(self::icsPolicyKey($cooperativeId));
    }
}
