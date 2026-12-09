<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\Cache;
use Modules\Agriculture\Application\Support\AgrochemicalCacheKeys;
use Modules\Agriculture\Domain\ValueObjects\IcsPolicyConfig;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;

class IcsPolicyConfigService
{
    public function __construct(
        private readonly AuditService $auditService
    ) {}

    public function getForCooperative(?string $cooperativeId): IcsPolicyConfig
    {
        if (!$cooperativeId) {
            return new IcsPolicyConfig;
        }

        $cached = Cache::get(AgrochemicalCacheKeys::icsPolicyKey($cooperativeId));
        if (is_array($cached)) {
            return IcsPolicyConfig::fromArray($cached);
        }

        $coop = CooperativeModel::find($cooperativeId);
        $legal = $coop?->legal_information ?? [];
        $saved = $legal['system_settings']['ics_policy'] ?? [];
        $config = IcsPolicyConfig::fromArray(is_array($saved) ? $saved : []);

        Cache::put(
            AgrochemicalCacheKeys::icsPolicyKey($cooperativeId),
            $config->toArray(),
            AgrochemicalCacheKeys::DEFAULT_TTL_SECONDS
        );

        return $config;
    }

    public function updateForCooperative(string $cooperativeId, array $incomingPolicy): IcsPolicyConfig
    {
        $coop = CooperativeModel::find($cooperativeId);
        if (!$coop) {
            throw new DomainException('Không xác định được Hợp tác xã để lưu cấu hình ICS.', 'TENANT_REQUIRED', null, 404);
        }

        $legal = is_array($coop->legal_information) ? $coop->legal_information : [];
        $systemSettings = is_array($legal['system_settings'] ?? null) ? $legal['system_settings'] : [];
        $beforePolicy = is_array($systemSettings['ics_policy'] ?? null)
            ? IcsPolicyConfig::fromArray($systemSettings['ics_policy'])->toArray()
            : IcsPolicyConfig::fromArray([])->toArray();

        $normalized = IcsPolicyConfig::validateAndMerge($beforePolicy, $incomingPolicy);
        unset($normalized['bounds'], $normalized['locked_invariants']);

        $systemSettings['ics_policy'] = $normalized;
        $legal['system_settings'] = $systemSettings;
        $coop->update(['legal_information' => $legal]);

        AgrochemicalCacheKeys::forgetTenantIcsPolicy($cooperativeId);
        AgrochemicalCacheKeys::bumpTenantVersionHash($cooperativeId);

        $this->auditService->log(
            action: 'ICS_POLICY_UPDATED',
            entityType: 'SystemSetting',
            entityId: $coop->id,
            before: $beforePolicy,
            after: $normalized,
            cooperativeId: $coop->id
        );

        return $this->getForCooperative($cooperativeId);
    }
}
