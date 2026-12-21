<?php

namespace Modules\Ocop\Services;

use Modules\Ocop\Constants\StarThresholds;
use App\Shared\Domain\Exceptions\DomainException;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;

class OcopScoreSuggestionService
{
    /** @var array<string, string> Mapping of known indicator codes to their evaluate method names */
    private const KNOWN_INDICATORS = [
        'TC-A.1.1' => 'evaluateLocalRawMaterials',
        'TC-A.2.1' => 'evaluateLocalLabor',
        'TC-A.3.1' => 'evaluateSupplyChainLinkage',
        'TC-A.4.1' => 'evaluateEnvironmentProtection',
        'TC-B.1.1' => 'evaluateDistributionChannels',
        'TC-B.1.2' => 'evaluatePackagingAndQr',
        'TC-B.2.1' => 'evaluateProductStory',
        'TC-C.1.1' => 'evaluateSensoryAndBrix',
        'TC-C.2.1' => 'evaluateVietGapCertification',
        'TC-C.2.2' => 'evaluatePhiQuarantine',
        'TC-C.3.1' => 'evaluateTrademarkAndIp',
    ];

    /** @var array<string, array> Fallback max_scores per indicator code (for new indicators without model) */
    private const INDICATOR_MAX_SCORES = [
        'TC-A.1.1' => 10.0,
        'TC-A.2.1' => 5.0,
        'TC-A.3.1' => 10.0,
        'TC-A.4.1' => 15.0,
        'TC-B.1.1' => 8.0,
        'TC-B.1.2' => 7.0,
        'TC-B.2.1' => 10.0,
        'TC-C.1.1' => 10.0,
        'TC-C.2.1' => 10.0,
        'TC-C.2.2' => 5.0,
        'TC-C.3.1' => 10.0,
    ];