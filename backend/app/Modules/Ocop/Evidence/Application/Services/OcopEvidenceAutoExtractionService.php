<?php

namespace Modules\Ocop\Evidence\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Domain\Ports\TenantContextPort;
use Carbon\Carbon;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceLinkModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;
use Modules\Report\Application\Services\FinancialStatementService;

class OcopEvidenceAutoExtractionService
{
    private const EDITABLE_STATUSES = [
        'DRAFT',
        'SELF_ASSESSING',
        'SELF_EVALUATING',
        'READY_FOR_SUBMISSION',
        'NEED_REVISION',
    ];

    private const VALID_TYPES = [
        'FARM_PLOT',
        'MEMBER_LIST',
        'MEMBER_CHAIN',
        'CAPITAL_EQUITY',
        'PHI_JOURNAL',
        'MC_10_ACCOUNTING',
        'MC_06_BARCODE_QR',
    ];

    /** Bản đồ ánh xạ loại trích xuất → metric_key chuẩn để tự khớp trên bộ tiêu chí tùy biến (VD: 5 trụ cột ESG). */
    private const EXTRACTION_TYPE_TO_METRIC_KEY = [
        'FARM_PLOT' => 'FARM_PLOT_OR_LAND_USE',
        'MEMBER_LIST' => 'MEMBER_LIST_OR_LABOR_CONTRACT',
        'MEMBER_CHAIN' => 'SUPPLY_CONTRACT',
        'CAPITAL_EQUITY' => 'MEMBER_LIST_OR_LABOR_CONTRACT',
        'PHI_JOURNAL' => 'PHI_LOG',
        'MC_10_ACCOUNTING' => 'ACCOUNTING_LEDGER',
        'MC_06_BARCODE_QR' => 'PACKAGING_AND_QR_LABEL',
    ];

    public function __construct(
        private readonly AuditService $auditService,
        private readonly ?TenantContextPort $tenantContext = null
    ) {}

    /**
     * Automatically extracts internal HTX data as a digitized PDF + frozen JSONB snapshot
     * with SHA-256 hash and links it to the corresponding OCOP indicator.
     */
    public function extractInternalEvidence(
        string $applicationId,
        string $extractionType,
        ?string $requestedBy = null,
        ?string $productionUnitId = null,
        array $scopeInput = []
    ): EvidenceModel|array {
        $application = OcopApplicationModel::withoutTenantScope()
            ->with(['cooperative', 'product', 'criteriaVersion'])
            ->find($applicationId);

        if (!$application) {
            throw new DomainException(
                "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                'APPLICATION_NOT_FOUND',
                null,
                404
            );
        }

        if ($this->tenantContext && $this->tenantContext->hasTenant() && $application->cooperative_id !== $this->tenantContext->getCooperativeId()) {
            throw new DomainException(
                'Bạn không có quyền truy cập hồ sơ OCOP của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        $authenticatedUser = auth()->user();
        if ($authenticatedUser && !empty($authenticatedUser->cooperative_id) && $application->cooperative_id !== $authenticatedUser->cooperative_id) {
            throw new DomainException(
                'Bạn không có quyền truy cập hồ sơ OCOP của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        // Bảo toàn lịch sử: không cho phép trích xuất đè lên hồ sơ đã nộp hoặc đã phê duyệt
        if (!in_array($application->status, self::EDITABLE_STATUSES, true)) {
            throw new DomainException(
                'Hồ sơ OCOP đã nộp hoặc đang được thẩm định (khóa chỉ đọc), không thể trích xuất đè minh chứng mới.',
                'DOSSIER_READ_ONLY_LOCKED',
                null,
                409
            );
        }

        if (!$requestedBy || !Str::isUuid($requestedBy)) {
            $adminUser = UserModel::where('cooperative_id', $application->cooperative_id)->first()
                ?? UserModel::first();
            $requestedBy = $adminUser ? $adminUser->id : (string) Str::uuid();
        }

        $scope = $this->resolveScope($application, $productionUnitId, $scopeInput);

        // Nếu caller truyền danh sách extraction_types cụ thể (ví dụ từ Wizard Bước 3)
        if (!empty($scopeInput['extraction_types']) && is_array($scopeInput['extraction_types'])) {
            $results = [];
            foreach ($scopeInput['extraction_types'] as $rawType) {
                $norm = $this->normalizeType((string) $rawType);
                if (!in_array($norm, self::VALID_TYPES, true)) {
                    throw new DomainException(
                        "Loại trích xuất không hợp lệ: [{$rawType}].",
                        'INVALID_EXTRACTION_TYPE',
                        null,
                        400
                    );
                }
                $key = strtolower($norm);
                $results[$key] = $this->extractSingleType($application, $norm, $requestedBy, $scope);
            }

            return $results;
        }

        $type = $this->normalizeType($extractionType);

        if ($type === 'ALL') {
            return [
                'farm_plot' => $this->extractSingleType($application, 'FARM_PLOT', $requestedBy, $scope),
                'member_list' => $this->extractSingleType($application, 'MEMBER_LIST', $requestedBy, $scope),
                'member_chain' => $this->extractSingleType($application, 'MEMBER_CHAIN', $requestedBy, $scope),
                'capital_equity' => $this->extractSingleType($application, 'CAPITAL_EQUITY', $requestedBy, $scope),
                'phi_journal' => $this->extractSingleType($application, 'PHI_JOURNAL', $requestedBy, $scope),
                'mc_10_accounting' => $this->extractSingleType($application, 'MC_10_ACCOUNTING', $requestedBy, $scope),
                'mc_06_barcode_qr' => $this->extractSingleType($application, 'MC_06_BARCODE_QR', $requestedBy, $scope),
            ];
        }

        if (!in_array($type, self::VALID_TYPES, true)) {
            throw new DomainException(
                "Loại trích xuất không hợp lệ: [{$extractionType}]. Chỉ chấp nhận: FARM_PLOT, MEMBER_LIST, MEMBER_CHAIN, CAPITAL_EQUITY, PHI_JOURNAL, MC_10_ACCOUNTING, MC_06_BARCODE_QR, ALL",
                'INVALID_EXTRACTION_TYPE',
                null,
                400
            );
        }

        return $this->extractSingleType($application, $type, $requestedBy, $scope, $scopeInput['target_indicator_code'] ?? null);
    }

    private function normalizeType(string $raw): string
    {
        $type = strtoupper(trim($raw));
        if ($type === 'LOCAL_LABOR') {
            return 'MEMBER_LIST';
        }
        if (in_array($type, ['VIETGAP_LOG', 'PHI_COMPLIANCE'], true)) {
            return 'PHI_JOURNAL';
        }
        if (in_array($type, ['ACCOUNTING', 'ACCOUNTING_LEDGER', 'FINANCIAL_STATEMENT', 'TT71_ACCOUNTING', 'MC_10'], true)) {
            return 'MC_10_ACCOUNTING';
        }
        if (in_array($type, ['BARCODE_QR', 'QR_TRACEABILITY', 'GS1_BARCODE', 'MC_06'], true)) {
            return 'MC_06_BARCODE_QR';
        }

        return $type;
    }

    private function resolveScope(OcopApplicationModel $application, ?string $productionUnitId, array $scopeInput): array
    {
        $coopId = $application->cooperative_id;
        $cropSeasonId = $scopeInput['crop_season_id'] ?? null;
        $dateFrom = $scopeInput['date_from'] ?? null;
        $dateTo = $scopeInput['date_to'] ?? null;
        $plotIds = !empty($scopeInput['plot_ids']) && is_array($scopeInput['plot_ids']) ? array_values(array_unique($scopeInput['plot_ids'])) : [];

        if ($productionUnitId) {
            $unit = ProductionUnitModel::withoutTenantScope()->find($productionUnitId);
            if (!$unit) {
                throw new DomainException('Không tìm thấy vùng sản xuất được chọn', 'PRODUCTION_UNIT_NOT_FOUND', null, 404);
            }
            if ($unit->cooperative_id !== $coopId) {
                throw new DomainException('Bạn không có quyền truy cập vùng sản xuất của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
        }

        $cropSeasonName = null;
        if ($cropSeasonId) {
            $season = CropSeasonModel::with([
                'productionUnit' => fn ($q) => $q->withoutTenantScope(),
            ])->find($cropSeasonId);
            if (!$season) {
                throw new DomainException('Không tìm thấy mùa vụ được chọn', 'CROP_SEASON_NOT_FOUND', null, 404);
            }
            if ($season->productionUnit && $season->productionUnit->cooperative_id !== $coopId) {
                throw new DomainException('Bạn không có quyền truy cập mùa vụ của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
            $cropSeasonName = $season->name;
            if (!$productionUnitId && $season->production_unit_id) {
                $productionUnitId = $season->production_unit_id;
            }
            if (!$dateFrom && $season->start_date) {
                $dateFrom = $season->start_date->format('Y-m-d');
            }
            if (!$dateTo) {
                $seasonEnd = $season->actual_end_date ?? $season->expected_end_date;
                $dateTo = $seasonEnd ? $seasonEnd->format('Y-m-d') : now()->format('Y-m-d');
            }
        }

        $cutoffAt = ($application->submitted_at ?? now())->toIso8601String();
        if (!$dateTo) {
            $dateTo = substr($cutoffAt, 0, 10);
        }

        $mode = $cropSeasonId
            ? 'SEASON'
            : (($dateFrom || !empty($scopeInput['date_to'])) ? 'DATE_RANGE' : 'UP_TO_CUTOFF');

        $scopeLabel = match ($mode) {
            'SEASON' => "Theo mùa vụ: {$cropSeasonName}",
            'DATE_RANGE' => 'Theo khoảng thời gian chỉ định',
            default => 'Dữ liệu tích lũy đến mốc trích xuất',
        };

        return [
            'mode' => $mode,
            'scope_label' => $scopeLabel,
            'crop_season_id' => $cropSeasonId,
            'crop_season_name' => $cropSeasonName,
            'date_from' => $dateFrom,
            'date_to' => $dateTo,
            'cutoff_at' => $cutoffAt,
            'production_unit_id' => $productionUnitId,
            'plot_ids' => $plotIds,
        ];
    }

    private function extractSingleType(
        OcopApplicationModel $application,
        string $type,
        string $requestedBy,
        array $scope,
        ?string $overrideIndicatorCode = null
    ): EvidenceModel {
        $config = match ($type) {
            'FARM_PLOT' => $this->prepareFarmPlotConfig($application, $scope),
            'MEMBER_LIST' => $this->prepareMemberListConfig($application, $scope),
            'MEMBER_CHAIN' => $this->prepareMemberChainConfig($application, $scope),
            'CAPITAL_EQUITY' => $this->prepareCapitalEquityConfig($application, $scope),
            'PHI_JOURNAL' => $this->preparePhiJournalConfig($application, $scope),
            'MC_10_ACCOUNTING' => $this->prepareAccountingLedgerConfig($application, $scope),
            'MC_06_BARCODE_QR' => $this->prepareBarcodeQrConfig($application, $scope),
        };

        $indicatorCode = $overrideIndicatorCode ?: $config['target_indicator_code'];
        $extractedAt = now();
        $legalInfo = is_array($application->cooperative?->legal_information)
            ? $application->cooperative->legal_information
            : [];

        $snapshot = [
            'schema_version' => '2.1',
            'extraction_type' => $type,
            'indicator_code' => $indicatorCode,
            'semantic_tag' => $config['semantic_tag'] ?? null,
            'title' => $config['title'],
            'scope' => $scope,
            'extracted_at' => $extractedAt->toIso8601String(),
            'cooperative' => [
                'id' => $application->cooperative_id,
                'legal_name' => $application->cooperative?->legal_name ?? 'Hợp tác xã Nông nghiệp',
                'tax_code' => $legalInfo['tax_code'] ?? $application->cooperative?->cooperative_code ?? '',
                'address' => is_array($application->cooperative?->contact_information)
                    ? ($application->cooperative->contact_information['address'] ?? '')
                    : '',
            ],
            'product' => [
                'id' => $application->product_id,
                'product_code' => $application->product?->product_code ?? '',
                'product_name' => $application->product?->product_name ?? 'Sản phẩm OCOP',
            ],
            'summary' => $config['summary'] ?? [],
            'summary_items' => $config['summary_items'] ?? [],
            'rows' => $config['rows'] ?? [],
            'extra_rows' => $config['extra_rows'] ?? [],
        ];

        $pdfContent = $this->buildEvidencePdfContent($application, $type, $config['title'], $indicatorCode, $snapshot);
        $checksum = hash('sha256', $pdfContent);
        $fileSize = strlen($pdfContent);

        $fileName = "{$config['file_prefix']}_{$application->id}_".Str::random(6).'.pdf';
        $storagePath = "evidences/{$application->id}/{$fileName}";
        $disk = config('filesystems.evidence_disk', 'local');
        Storage::disk($disk)->put($storagePath, $pdfContent);

        $safeTitle = mb_substr((string) $config['title'], 0, 250);
        $prefix = $config['file_prefix'];
        $evidenceModel = EvidenceModel::where('application_id', $application->id)
            ->where(function ($q) use ($safeTitle, $prefix) {
                $q->where('title', $safeTitle)
                    ->orWhereHas('versions', function ($v) use ($prefix) {
                        $v->where('file_name', 'LIKE', "{$prefix}%");
                    });
            })
            ->first();

        if (!$evidenceModel) {
            $evidenceId = (string) Str::uuid();
            $evidenceModel = EvidenceModel::create([
                'id' => $evidenceId,
                'cooperative_id' => $application->cooperative_id,
                'application_id' => $application->id,
                'title' => $safeTitle,
                'evidence_type' => $config['evidence_type'],
                'semantic_tag' => $config['semantic_tag'] ?? null,
                'source_type' => 'AUTO_EXTRACTED',
                'status' => 'ACTIVE',
                'uploaded_by' => $requestedBy,
            ]);
        } else {
            $evidenceModel->update([
                'cooperative_id' => $evidenceModel->cooperative_id ?? $application->cooperative_id,
                'title' => $safeTitle,
                'status' => 'ACTIVE',
                'rejection_reason' => null,
            ]);
            EvidenceVersionModel::where('evidence_id', $evidenceModel->id)
                ->where('status', '!=', 'REJECTED')
                ->update(['status' => 'SUPERSEDED']);
        }

        $latestVersionNumber = (int) EvidenceVersionModel::where('evidence_id', $evidenceModel->id)->max('version_number');
        $newVersionNumber = $latestVersionNumber + 1;

        $versionModel = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $evidenceModel->id,
            'version_number' => $newVersionNumber,
            'file_reference' => $storagePath,
            'file_name' => $fileName,
            'checksum' => $checksum,
            'mime_type' => 'application/pdf',
            'file_size' => $fileSize,
            'status' => 'ACTIVE',
            'uploaded_by' => $requestedBy,
            'uploaded_at' => $extractedAt,
            'replacement_reason' => $newVersionNumber > 1 ? 'Tự động đồng bộ và làm mới dữ liệu trích xuất từ hệ thống nội bộ' : null,
            'extracted_snapshot' => $snapshot,
        ]);

        $evidenceModel->update(['current_version_id' => $versionModel->id]);

        // Ưu tiên 1: tra chỉ tiêu theo mã trong đúng phiên bản tiêu chí.
        // Ưu tiên 2: khớp theo metric_key chuẩn (EXTRACTION_TYPE_TO_METRIC_KEY).
        // Ưu tiên 3: khớp theo semantic_tag trên required_evidence_tags / evidence_requirement.type.
        $indicatorQuery = IndicatorModel::query();
        if ($application->criteria_version_id) {
            $indicatorQuery->whereHas('criterion.group', function ($sub) use ($application) {
                $sub->where('criteria_version_id', $application->criteria_version_id);
            });
        }
        $indicator = (clone $indicatorQuery)->where('code', $indicatorCode)->first();

        $expectedMetricKey = self::EXTRACTION_TYPE_TO_METRIC_KEY[$type] ?? null;
        if (!$indicator && $expectedMetricKey !== null) {
            $indicator = (clone $indicatorQuery)->where('metric_key', $expectedMetricKey)->first();
        }

        if (!$indicator && (!empty($config['semantic_tag']) || $expectedMetricKey !== null)) {
            $tag = $config['semantic_tag'] ?? null;
            $indicator = (clone $indicatorQuery)->get()->first(function ($ind) use ($tag, $expectedMetricKey) {
                $tags = is_array($ind->required_evidence_tags) ? $ind->required_evidence_tags : [];
                $req = is_array($ind->evidence_requirement) ? $ind->evidence_requirement : [];
                $reqType = $req['type'] ?? null;

                if ($tag && (in_array($tag, $tags, true) || $reqType === $tag)) {
                    return true;
                }

                return $expectedMetricKey !== null && ($reqType === $expectedMetricKey || in_array($expectedMetricKey, $tags, true));
            });
        }

        if ($indicator) {
            $indicatorCode = $indicator->code;
            EvidenceLinkModel::firstOrCreate(
                [
                    'evidence_id' => $evidenceModel->id,
                    'indicator_id' => $indicator->id,
                ],
                [
                    'relevance' => $config['relevance'],
                    'note' => $config['note'],
                    'created_by' => $requestedBy,
                    'created_at' => now(),
                ]
            );
        }

        $this->auditService->log(
            action: 'EVIDENCE_AUTO_EXTRACTED',
            entityType: 'Evidence',
            entityId: $evidenceModel->id,
            after: [
                'evidence' => $evidenceModel->toArray(),
                'version' => collect($versionModel->toArray())->except('extracted_snapshot')->toArray(),
                'checksum' => $checksum,
                'linked_indicator' => $indicatorCode,
                'scope' => $scope,
            ],
            actorId: $requestedBy,
            cooperativeId: $application->cooperative_id
        );

        return $evidenceModel->fresh(['currentVersion', 'versions', 'indicators']);
    }

    private function resolveMatchedProductionUnits(OcopApplicationModel $application, array $scope, bool $requireAssignments = false): Collection
    {
        $coopId = $application->cooperative_id;
        $productionUnitId = $scope['production_unit_id'] ?? null;
        $plotIds = $scope['plot_ids'] ?? [];
        $cropSeasonId = $scope['crop_season_id'] ?? null;

        $baseWith = ['plots.assignments' => function ($q) {
            $q->where('status', 'ACTIVE')->with('member');
        }, 'cooperative'];

        $query = ProductionUnitModel::with($baseWith)->where('cooperative_id', $coopId);

        if ($productionUnitId) {
            $query->where('id', $productionUnitId);
            $units = $query->get();
        } elseif (!empty($plotIds)) {
            $query->whereHas('plots', fn ($q) => $q->whereIn('id', $plotIds));
            $units = $query->get();
        } else {
            // Ưu tiên khớp trực tiếp theo farm_plot_id hoặc puc_code trên sản phẩm
            $matched = collect();
            if ($application->product) {
                $prod = $application->product;
                if (!empty($prod->farm_plot_id)) {
                    $matched = (clone $query)->whereHas('plots', fn ($q) => $q->where('id', $prod->farm_plot_id))->get();
                }
                if ($matched->isEmpty() && !empty($prod->puc_code)) {
                    $matched = (clone $query)->where('unit_code', $prod->puc_code)->get();
                }
                if ($matched->isEmpty() && !empty($prod->product_name)) {
                    $prodName = $prod->product_name;
                    $isPgsql = DB::connection()->getDriverName() === 'pgsql';
                    $likeOp = $isPgsql ? 'ILIKE' : 'LIKE';
                    $cropQuery = (clone $query);
                    if ($requireAssignments) {
                        $cropQuery->has('plots.assignments');
                    }
                    $matched = $cropQuery->where(function ($q) use ($prodName, $likeOp, $isPgsql) {
                        $q->where('crop', $likeOp, "%{$prodName}%");
                        if ($isPgsql) {
                            $q->orWhereRaw('? ILIKE CONCAT(\'%\', crop, \'%\')', [$prodName]);
                        } else {
                            $q->orWhereRaw('? LIKE (\'%\' || crop || \'%\')', [$prodName]);
                        }
                    })->get();
                }
            }

            if ($matched->isNotEmpty()) {
                $units = $matched;
            } else {
                $fallbackQuery = ProductionUnitModel::with($baseWith)->where('cooperative_id', $coopId);
                if ($requireAssignments) {
                    $fallbackQuery->has('plots.assignments');
                }
                $units = $fallbackQuery->get();
            }
        }

        // Nếu có lọc theo mùa vụ hoặc danh sách thửa đất cụ thể, lọc các plots tương ứng
        $seasonPlotIds = null;
        if ($cropSeasonId) {
            $seasonPlotIds = CropSeasonPlotModel::where('crop_season_id', $cropSeasonId)->pluck('plot_id')->all();
        }

        foreach ($units as $unit) {
            $filteredPlots = $unit->plots;
            if (!empty($plotIds)) {
                $filteredPlots = $filteredPlots->whereIn('id', $plotIds)->values();
            } elseif (is_array($seasonPlotIds) && count($seasonPlotIds) > 0) {
                $filteredPlots = $filteredPlots->whereIn('id', $seasonPlotIds)->values();
            }
            $unit->setRelation('plots', $filteredPlots);
        }

        return $units;
    }

    private function prepareFarmPlotConfig(OcopApplicationModel $application, array $scope): array
    {
        $units = $this->resolveMatchedProductionUnits($application, $scope, false);

        $rows = [];
        $totalPlots = 0;
        $totalAreaHaRaw = 0.0;
        $totalQuotaKgRaw = 0.0;

        foreach ($units as $unit) {
            $addr = is_array($unit->location) ? ($unit->location['address'] ?? '') : '';
            $addrDisplay = $addr ?: 'Lâm Đồng';
            $gps = is_array($unit->location) ? ($unit->location['gps'] ?? 'WGS-84') : 'WGS-84';

            foreach ($unit->plots as $plot) {
                $totalPlots++;
                $pArea = (float) $plot->area;
                $pAreaHa = $pArea < 100 ? $pArea : $pArea / 10000;
                $pAreaM2 = $pArea < 100 ? $pArea * 10000 : $pArea;
                $rate = (float) ($plot->max_yield_rate_per_sqm ?: 5.0);
                $quota = (float) $plot->calculateHarvestQuota();
                $totalAreaHaRaw += $pAreaHa;
                $totalQuotaKgRaw += $quota;

                $ownerNames = $plot->assignments->map(function ($a) {
                    $info = is_array($a->member?->identity_information) ? $a->member->identity_information : [];

                    return $info['full_name'] ?? $a->member?->member_code;
                })->filter()->unique()->values()->all();

                $rows[] = [
                    'plot_id' => $plot->id,
                    'plot_code' => $plot->plot_code,
                    'unit_id' => $unit->id,
                    'unit_code' => $unit->unit_code,
                    'unit_name' => $unit->name,
                    'crop' => $unit->crop ?? 'Nông sản',
                    'address' => $addrDisplay,
                    'gps' => $gps,
                    'sheet' => $plot->land_sheet_number ?: '-',
                    'parcel' => $plot->land_parcel_number ?: '-',
                    'owner_name' => !empty($ownerNames) ? implode(', ', $ownerNames) : 'Chưa giao khoán',
                    'area_ha' => number_format($pAreaHa, 2, '.', ''),
                    'area_m2' => number_format($pAreaM2, 0, ',', '.'),
                    'area_ha_num' => round($pAreaHa, 4),
                    'area_m2_num' => round($pAreaM2, 0),
                    'rate' => number_format($rate, 1, '.', ''),
                    'quota_kg' => number_format($quota, 0, ',', '.'),
                    'quota_kg_num' => round($quota, 2),
                    'yield_tons' => number_format($quota / 1000, 1, '.', ''),
                    'cert' => 'VietGAP',
                ];
            }
        }

        // Nếu chưa có thửa nào nhưng có vùng trồng, lấy diện tích khai báo trên vùng trồng
        $displayAreaHa = $totalPlots > 0
            ? number_format($totalAreaHaRaw, 2, '.', '')
            : number_format((float) $units->sum('area'), 2, '.', '');

        if ($units->count() === 1) {
            $u = $units->first();
            $title = "Báo cáo số hóa vùng trồng {$u->name} ({$u->unit_code}) - {$u->area} ha & {$totalPlots} thửa đất (Mẫu 01-PUC)";
            $note = "Trích xuất tự động từ CSDL vùng trồng {$u->name} ({$u->unit_code})";
        } elseif ($units->count() > 1) {
            $title = "Báo cáo số hóa danh mục vùng trồng ({$units->count()} vùng, {$displayAreaHa} ha & {$totalPlots} thửa đất) (Mẫu 01-PUC)";
            $note = 'Trích xuất tự động từ cơ sở dữ liệu vùng trồng và thửa đất HTX';
        } else {
            $title = 'Báo cáo số hóa vùng trồng & thửa đất (Mẫu 01-PUC)';
            $note = 'Trích xuất tự động từ cơ sở dữ liệu vùng trồng HTX';
        }

        $summary = [
            'units_count' => $units->count(),
            'plots_count' => $totalPlots,
            'total_area_ha' => (float) $displayAreaHa,
            'total_quota_tons' => round($totalQuotaKgRaw / 1000, 2),
        ];

        return [
            'title' => $title,
            'evidence_type' => 'LEGAL_DOCUMENT',
            'target_indicator_code' => 'TC-A.1.1',
            'semantic_tag' => 'FARM_PLOT_OR_LAND_USE',
            'file_prefix' => 'farm_plots_puc_evidence',
            'relevance' => 'HIGH',
            'note' => $note,
            'summary' => $summary,
            'summary_items' => [
                ['label' => 'Số vùng trồng (PUC)', 'value' => (string) $units->count()],
                ['label' => 'Tổng số thửa đất', 'value' => (string) $totalPlots],
                ['label' => 'Tổng diện tích', 'value' => "{$displayAreaHa} ha"],
                ['label' => 'Tổng sản lượng trần', 'value' => number_format($totalQuotaKgRaw / 1000, 1, ',', '.').' tấn'],
            ],
            'rows' => $rows,
        ];
    }

    private function prepareMemberListConfig(OcopApplicationModel $application, array $scope): array
    {
        $coopId = $application->cooperative_id;
        $dateTo = $scope['date_to'] ?? now()->format('Y-m-d');

        $membersQuery = MemberModel::where('cooperative_id', $coopId)
            ->where('status', 'ACTIVE');

        // Chỉ lọc theo ngày gia nhập nếu thành viên có trường admission_date
        $membersQuery->where(function ($q) use ($dateTo) {
            $q->whereNull('admission_date')
                ->orWhere('admission_date', '<=', $dateTo);
        });

        $members = $membersQuery->orderBy('member_code')->get();
        $total = $members->count();

        $coop = $application->cooperative;
        $contact = is_array($coop?->contact_information) ? $coop->contact_information : [];
        $coopProv = trim((string) ($contact['province'] ?? ''));
        $coopDist = trim((string) ($contact['district'] ?? ''));
        $coopAddr = trim((string) ($contact['address'] ?? ''));

        // Nếu hồ sơ HTX chưa tách province/district riêng nhưng có address, tách gợi ý địa bàn
        if ($coopProv === '' && $coopDist === '') {
            if (mb_stripos($coopAddr, 'Lâm Đồng') !== false || $coopAddr === '') {
                $coopProv = 'Lâm Đồng';
                $coopDist = mb_stripos($coopAddr, 'Đà Lạt') !== false ? 'Đà Lạt' : 'Lâm Hà';
            }
        }

        $localCount = 0;
        $nonLocalCount = 0;
        $missingAddressCount = 0;
        $rows = [];

        foreach ($members as $m) {
            $info = is_array($m->identity_information) ? $m->identity_information : [];
            $ward = trim((string) ($info['ward'] ?? ''));
            $dist = trim((string) ($info['district'] ?? ''));
            $prov = trim((string) ($info['province'] ?? ''));
            $addr = trim((string) ($info['address'] ?? ($info['detail_address'] ?? '')));
            $fullAddr = trim(implode(', ', array_filter([$addr, $ward, $dist, $prov])));

            if ($dist === '' && $prov === '' && $addr === '' && $ward === '') {
                $residencyStatus = 'MISSING';
                $missingAddressCount++;
            } else {
                $isLocalMatch =
                    ($coopDist !== '' && (mb_stripos($dist, $coopDist) !== false || mb_stripos($fullAddr, $coopDist) !== false)) ||
                    ($coopProv !== '' && (mb_stripos($prov, $coopProv) !== false || mb_stripos($fullAddr, $coopProv) !== false));

                if ($isLocalMatch) {
                    $residencyStatus = 'LOCAL';
                    $localCount++;
                } else {
                    $residencyStatus = 'NON_LOCAL';
                    $nonLocalCount++;
                }
            }

            $rows[] = [
                'id' => $m->id,
                'member_code' => $m->member_code,
                'full_name' => $info['full_name'] ?? 'Xã viên HTX',
                'citizen_id' => $info['citizen_id'] ?? 'Chưa cập nhật',
                'birth_year' => !empty($info['date_of_birth']) ? substr((string) $info['date_of_birth'], 0, 4) : ($info['birth_year'] ?? '---'),
                'address_display' => $fullAddr ?: 'Chưa cập nhật địa chỉ',
                'member_type' => $m->member_type,
                'member_type_label' => $m->member_type === 'OFFICIAL' ? 'Thành viên chính thức' : 'Thành viên liên kết',
                'role' => $info['position'] ?? ($m->member_type === 'OFFICIAL' ? 'Xã viên sản xuất' : 'Thành viên liên kết'),
                'residency_status' => $residencyStatus,
            ];
        }

        $localRatio = $total > 0 ? round(($localCount / $total) * 100, 1) : 0.0;

        if ($total === 0) {
            $qd148Assessment = 'Chưa có dữ liệu thành viên ACTIVE (0.0/5.0 điểm)';
        } elseif ($localRatio >= 80.0) {
            $qd148Assessment = "Đạt ngưỡng >= 80% ({$localRatio}%) — Mức tối đa 5.0/5.0 điểm";
        } elseif ($localRatio >= 50.0) {
            $qd148Assessment = "Đạt ngưỡng 50% đến dưới 80% ({$localRatio}%) — Mức 3.0/5.0 điểm";
        } elseif ($localRatio > 0) {
            $qd148Assessment = "Dưới 50% ({$localRatio}%) — Mức 1.0/5.0 điểm";
        } else {
            $qd148Assessment = '0% lao động địa phương được xác minh — 0.0/5.0 điểm';
        }

        $title = "Báo cáo số hóa sử dụng lao động địa phương & danh bạ {$total} xã viên ({$localRatio}%)";

        $summary = [
            'total' => $total,
            'local_count' => $localCount,
            'non_local_count' => $nonLocalCount,
            'missing_address_count' => $missingAddressCount,
            'local_ratio' => $localRatio,
            'qd148_assessment' => $qd148Assessment,
        ];

        return [
            'title' => $title,
            'evidence_type' => 'LEGAL_DOCUMENT',
            'target_indicator_code' => 'TC-A.2.1',
            'semantic_tag' => 'MEMBER_LIST_OR_LABOR_CONTRACT',
            'file_prefix' => 'local_labor_evidence',
            'relevance' => 'HIGH',
            'note' => "Trích xuất tự động từ sổ xã viên HTX (ACTIVE): {$localCount}/{$total} lao động địa phương ({$localRatio}%)",
            'summary' => $summary,
            'summary_items' => [
                ['label' => 'Xã viên hoạt động', 'value' => (string) $total],
                ['label' => 'Lao động địa phương', 'value' => "{$localCount} ({$localRatio}%)"],
                ['label' => 'Ngoài vùng / Thiếu ĐC', 'value' => "{$nonLocalCount} / {$missingAddressCount}"],
                ['label' => 'Mức QĐ 148', 'value' => $localRatio >= 80.0 ? '5.0/5.0 đ' : ($localRatio >= 50.0 ? '3.0/5.0 đ' : ($localRatio > 0 ? '1.0/5.0 đ' : '0.0/5.0 đ'))],
            ],
            'rows' => $rows,
        ];
    }

    private function prepareMemberChainConfig(OcopApplicationModel $application, array $scope): array
    {
        $units = $this->resolveMatchedProductionUnits($application, $scope, true);
        $plots = $units->flatMap->plots;
        $plotIds = $plots->pluck('id')->all();

        $cropSeasonId = $scope['crop_season_id'] ?? null;
        $dateFrom = $scope['date_from'] ?? null;
        $dateTo = $scope['date_to'] ?? null;

        // Truy vấn thu hoạch thực tế trong phạm vi để đối chiếu sản lượng thực tế
        $harvestsQuery = HarvestModel::with(['plot', 'cropSeason'])
            ->whereIn('plot_id', !empty($plotIds) ? $plotIds : ['00000000-0000-0000-0000-000000000000']);
        if ($cropSeasonId) {
            $harvestsQuery->where('crop_season_id', $cropSeasonId);
        }
        if ($dateFrom) {
            $harvestsQuery->where('harvest_date', '>=', $dateFrom);
        }
        if ($dateTo) {
            $harvestsQuery->where('harvest_date', '<=', $dateTo);
        }
        $harvests = $harvestsQuery->orderByDesc('harvest_date')->get();
        $harvestByPlot = $harvests->groupBy('plot_id');

        $memberMap = [];

        foreach ($plots as $plot) {
            $activeAssignments = $plot->assignments->filter(fn ($a) => $a->member !== null && ($a->member->status ?? 'ACTIVE') === 'ACTIVE');
            if ($activeAssignments->isEmpty()) {
                continue;
            }

            $pArea = (float) $plot->area;
            $pAreaHa = $pArea < 100 ? $pArea : $pArea / 10000;
            $quota = (float) $plot->calculateHarvestQuota();
            $plotActualHarvest = (float) ($harvestByPlot->get($plot->id)?->sum('quantity') ?? 0);
            $assignCount = $activeAssignments->count();

            foreach ($activeAssignments as $assignment) {
                $member = $assignment->member;
                $mId = $member->id;
                if (!isset($memberMap[$mId])) {
                    $info = is_array($member->identity_information) ? $member->identity_information : [];
                    $addr = trim((string) ($info['address'] ?? ($info['detail_address'] ?? '')));
                    $dist = trim((string) ($info['district'] ?? ''));
                    $prov = trim((string) ($info['province'] ?? ''));
                    $memberMap[$mId] = [
                        'member_id' => $mId,
                        'member_code' => $member->member_code,
                        'contract_code' => "HD-LK-{$member->member_code}",
                        'full_name' => $info['full_name'] ?? 'Xã viên HTX',
                        'citizen_id' => $info['citizen_id'] ?? 'Chưa cập nhật',
                        'address' => trim(implode(', ', array_filter([$addr, $dist, $prov]))) ?: 'Chưa cập nhật địa chỉ',
                        'plot_codes' => [],
                        'total_area' => 0.0,
                        'total_quota' => 0.0,
                        'actual_harvest' => 0.0,
                    ];
                }
                $memberMap[$mId]['plot_codes'][] = $plot->plot_code;
                $memberMap[$mId]['total_area'] += ($pAreaHa / $assignCount);
                $memberMap[$mId]['total_quota'] += ($quota / $assignCount);
                $memberMap[$mId]['actual_harvest'] += ($plotActualHarvest / $assignCount);
            }
        }

        $rows = [];
        $totalAreaNum = 0.0;
        $totalQuotaNum = 0.0;
        $totalActualKg = 0.0;

        foreach ($memberMap as $entry) {
            $totalAreaNum += $entry['total_area'];
            $totalQuotaNum += $entry['total_quota'];
            $totalActualKg += $entry['actual_harvest'];

            $uniquePlotCodes = array_values(array_unique($entry['plot_codes']));
            $rows[] = [
                'member_id' => $entry['member_id'],
                'member_code' => $entry['member_code'],
                'contract_code' => $entry['contract_code'],
                'full_name' => $entry['full_name'],
                'citizen_id' => $entry['citizen_id'],
                'address' => $entry['address'],
                'plot_count' => count($uniquePlotCodes),
                'plot_codes_label' => implode(', ', $uniquePlotCodes),
                'total_area_ha' => number_format($entry['total_area'], 2, '.', ''),
                'total_quota_kg' => number_format($entry['total_quota'], 0, ',', '.'),
                'quota_tons' => number_format($entry['total_quota'] / 1000, 1, '.', ''),
                'actual_harvested_kg' => number_format($entry['actual_harvest'], 0, ',', '.'),
                'status' => 'Liên kết sản xuất & bao tiêu',
            ];
        }

        $extraRows = [];
        foreach ($harvests as $h) {
            $plotObj = $plots->firstWhere('id', $h->plot_id);
            $primaryMember = $plotObj?->assignments?->first()?->member;
            $mInfo = is_array($primaryMember?->identity_information) ? $primaryMember->identity_information : [];
            $extraRows[] = [
                'harvest_id' => $h->id,
                'harvest_date' => $h->harvest_date?->format('Y-m-d') ?? '',
                'slip_code' => $h->weighing_slip_code ?: ('TH-'.strtoupper(substr($h->id, 0, 8))),
                'plot_code' => $h->plot?->plot_code ?? ($plotObj?->plot_code ?? '---'),
                'member_code' => $primaryMember?->member_code ?? '---',
                'member_name' => $mInfo['full_name'] ?? 'Xã viên HTX',
                'quantity_kg_num' => (float) $h->quantity,
                'quantity_kg' => number_format((float) $h->quantity, 1, ',', '.'),
                'kcs_status' => $h->kcs_status ?? 'PENDING',
                'audit_status' => $h->quota_audit_status ?? ($h->is_over_quota ? 'NEEDS_RECONCILIATION' : 'NORMAL'),
            ];
        }

        $memberCount = count($rows);
        $totalAreaHa = number_format($totalAreaNum, 2, '.', '');
        $totalQuotaTons = number_format($totalQuotaNum / 1000, 1, '.', '');

        $firstUnit = $units->first();
        if ($units->count() === 1 && $firstUnit) {
            $unitName = $firstUnit->name;
            $unitCode = $firstUnit->unit_code;
        } elseif ($units->count() > 2) {
            $unitName = "{$units->count()} vùng sản xuất tập trung";
            $unitCode = $units->first()->unit_code.'..'.$units->last()->unit_code;
        } elseif ($units->count() > 1) {
            $unitName = $units->pluck('name')->implode(', ');
            $unitCode = $units->pluck('unit_code')->implode('+');
        } else {
            $unitName = 'Vùng chuyên canh HTX';
            $unitCode = 'PUC';
        }

        $title = "Danh bạ hộ nông dân liên kết chuỗi giá trị & cam kết bao tiêu {$unitName} [{$unitCode}] ({$memberCount} hộ, {$totalAreaHa} ha, {$totalQuotaTons} tấn)";

        $summary = [
            'units_count' => $units->count(),
            'member_count' => $memberCount,
            'total_plots_count' => $plots->count(),
            'total_area_ha' => (float) $totalAreaHa,
            'total_quota_tons' => (float) $totalQuotaTons,
            'total_actual_harvest_tons' => round($totalActualKg / 1000, 2),
            'harvest_slips_count' => count($extraRows),
        ];

        return [
            'title' => $title,
            'evidence_type' => 'LEGAL_DOCUMENT',
            'target_indicator_code' => 'TC-A.3.1',
            'semantic_tag' => 'SUPPLY_CONTRACT',
            'file_prefix' => 'member_chain_evidence',
            'relevance' => 'HIGH',
            'note' => "Trích xuất tự động danh bạ {$memberCount} hộ nông dân liên kết chuỗi giá trị và {$summary['harvest_slips_count']} phiếu thu hoạch tại {$unitName} ({$unitCode})",
            'summary' => $summary,
            'summary_items' => [
                ['label' => 'Hộ liên kết', 'value' => "{$memberCount} hộ"],
                ['label' => 'Số thửa giao khoán', 'value' => (string) $plots->count()],
                ['label' => 'Tổng diện tích', 'value' => "{$totalAreaHa} ha"],
                ['label' => 'Trần / Thực thu', 'value' => "{$totalQuotaTons} / ".number_format($totalActualKg / 1000, 1, '.', '').' tấn'],
            ],
            'rows' => $rows,
            'extra_rows' => $extraRows,
        ];
    }

    private function preparePhiJournalConfig(OcopApplicationModel $application, array $scope): array
    {
        $coopId = $application->cooperative_id;
        $cropSeasonId = $scope['crop_season_id'] ?? null;
        $dateFrom = $scope['date_from'] ?? null;
        $dateTo = $scope['date_to'] ?? now()->format('Y-m-d');
        $plotIds = $scope['plot_ids'] ?? [];
        $productionUnitId = $scope['production_unit_id'] ?? null;

        $baseQuery = FarmingLogModel::with(['plot', 'performer', 'verifier', 'material', 'items', 'phiCalculations'])
            ->where(function ($q) use ($coopId) {
                $q->whereHas('cropSeason.productionUnit', function ($sub) use ($coopId) {
                    $sub->where('cooperative_id', $coopId);
                })->orWhereHas('plot.productionUnit', function ($sub) use ($coopId) {
                    $sub->where('cooperative_id', $coopId);
                });
            });

        if ($cropSeasonId) {
            $baseQuery->where('crop_season_id', $cropSeasonId);
        }
        if ($productionUnitId) {
            $baseQuery->whereHas('plot', fn ($q) => $q->where('production_unit_id', $productionUnitId));
        }
        if (!empty($plotIds)) {
            $baseQuery->whereIn('plot_id', $plotIds);
        }
        if ($dateFrom) {
            $baseQuery->where('activity_date', '>=', $dateFrom);
        }
        if ($dateTo) {
            $baseQuery->where('activity_date', '<=', $dateTo);
        }

        $allLogsInScope = $baseQuery->orderByDesc('activity_date')->get();
        $rejectedExcludedCount = $allLogsInScope->where('status', 'REJECTED')->count();
        $validLogs = $allLogsInScope->filter(fn ($l) => ($l->status ?? 'SUBMITTED') !== 'REJECTED')->values();

        $verifiedCount = $validLogs->where('status', 'VERIFIED')->count();
        $submittedCount = $validLogs->where('status', '!=', 'VERIFIED')->count();
        $backdatedCount = $validLogs->where('is_backdated', true)->count();
        $phiLogsCount = $validLogs->filter(fn ($l) => (int) ($l->phi_days ?? 0) > 0)->count();

        $cutoffDateStr = substr($scope['cutoff_at'] ?? now()->toIso8601String(), 0, 10);
        $activeQuarantineCount = PhiCalculationModel::whereIn('farming_log_id', $validLogs->pluck('id')->all())
            ->whereIn('status', ['ACTIVE', 'ISOLATED'])
            ->where('safety_date', '>', $cutoffDateStr)
            ->count();

        // Đối chiếu các phiếu thu hoạch thực tế trong phạm vi để phát hiện nếu có thu hoạch non PHI
        $harvestQuery = HarvestModel::whereHas('plot.productionUnit', fn ($q) => $q->where('cooperative_id', $coopId));
        if ($cropSeasonId) {
            $harvestQuery->where('crop_season_id', $cropSeasonId);
        }
        if (!empty($plotIds)) {
            $harvestQuery->whereIn('plot_id', $plotIds);
        }
        if ($dateFrom) {
            $harvestQuery->where('harvest_date', '>=', $dateFrom);
        }
        if ($dateTo) {
            $harvestQuery->where('harvest_date', '<=', $dateTo);
        }
        $harvestsInScope = $harvestQuery->get();

        $phiViolationHarvestsCount = 0;
        $activePhisByPlot = PhiCalculationModel::whereIn('farming_log_id', $validLogs->pluck('id')->all())
            ->whereIn('status', ['ACTIVE', 'ISOLATED'])
            ->get()
            ->groupBy(fn ($p) => $validLogs->firstWhere('id', $p->farming_log_id)?->plot_id);

        foreach ($harvestsInScope as $h) {
            $hDate = $h->harvest_date?->format('Y-m-d');
            if (!$hDate) {
                continue;
            }
            $plotPhis = $activePhisByPlot->get($h->plot_id, collect());
            foreach ($plotPhis as $phi) {
                $appDate = $phi->application_date?->format('Y-m-d');
                $safeDate = $phi->safety_date?->format('Y-m-d');
                if ($appDate && $safeDate && $hDate >= $appDate && $hDate < $safeDate) {
                    $phiViolationHarvestsCount++;
                    break;
                }
            }
        }

        $totalValid = $validLogs->count();
        if ($totalValid === 0) {
            $complianceStatus = 'NO_DATA';
            $complianceConclusion = 'Chưa có lượt nhật ký hợp lệ trong phạm vi trích xuất.';
        } elseif ($phiViolationHarvestsCount > 0) {
            $complianceStatus = 'VIOLATION_DETECTED';
            $complianceConclusion = "CẢNH BÁO: Phát hiện {$phiViolationHarvestsCount} phiếu thu hoạch phát sinh trước ngày an toàn PHI.";
        } elseif ($verifiedCount === 0) {
            $complianceStatus = 'PENDING_ICS';
            $complianceConclusion = "Có {$submittedCount} lượt nhật ký đang chờ hậu kiểm nội bộ (ICS) thẩm định.";
        } elseif ($submittedCount > 0 || $activeQuarantineCount > 0) {
            $complianceStatus = 'PARTIAL_VERIFIED';
            $complianceConclusion = "Đã thẩm định {$verifiedCount}/{$totalValid} lượt hợp lệ; {$submittedCount} lượt chờ duyệt; {$activeQuarantineCount} lượt đang trong thời gian cách ly PHI.";
        } else {
            $complianceStatus = 'COMPLIANT';
            $complianceConclusion = "100% ({$verifiedCount}/{$totalValid}) lượt nhật ký đã thẩm định hợp chuẩn và không ghi nhận vi phạm cách ly PHI.";
        }

        $activityLabels = [
            'SPRAYING' => 'Phun thuốc BVTV',
            'FERTILIZATION' => 'Bón phân & Dinh dưỡng',
            'FERTILIZING' => 'Bón phân & Dinh dưỡng',
            'BIOCONTROL' => 'Thả thiên địch',
            'IPM_SCOUTING' => 'Điều tra dịch hại IPM',
            'LAND_PREPARATION' => 'Làm đất & giá thể',
            'CARE' => 'Chăm sóc & tỉa cành',
            'HARVEST' => 'Thu hoạch',
        ];

        $rows = [];
        foreach ($validLogs as $log) {
            $actDateStr = $log->activity_date?->format('Y-m-d') ?? '';
            $phiDays = (int) ($log->phi_days ?? 0);
            $safeHarvestDate = $phiDays > 0 && $actDateStr
                ? Carbon::parse($actDateStr)->addDays($phiDays)->format('Y-m-d')
                : $actDateStr;

            $itemNames = $log->items?->pluck('material_name')->filter()->implode(', ');
            $matName = $itemNames ?: ($log->material?->name ?: ($log->description ?: 'Theo dõi canh tác'));
            $activeIng = $log->active_ingredient ?: ($log->items?->pluck('active_ingredient')->filter()->implode(', ') ?: '');

            $rows[] = [
                'id' => $log->id,
                'activity_date' => $actDateStr,
                'plot_id' => $log->plot_id,
                'plot_code' => $log->plot?->plot_code ?? '---',
                'plot_name' => $log->plot?->name ?? ($log->plot?->plot_code ?? 'Thửa đất'),
                'activity_type' => $log->activity_type,
                'activity_label' => $activityLabels[$log->activity_type] ?? $log->activity_type,
                'material_name' => $matName,
                'active_ingredient' => $activeIng,
                'dosage' => $log->quantity_applied ? "{$log->quantity_applied} ".($log->unit ?: '') : '---',
                'phi_days' => $phiDays,
                'safe_harvest_date' => $safeHarvestDate,
                'status' => $log->status ?? 'SUBMITTED',
                'is_backdated' => (bool) $log->is_backdated,
                'performer_name' => $log->performer?->full_name ?? 'Xã viên HTX',
                'verifier_name' => $log->verifier?->full_name,
                'hash_sha256' => $log->hash_sha256,
            ];
        }

        $title = "Sổ nhật ký canh tác điện tử & Báo cáo kiểm soát thời gian cách ly PHI ({$totalValid} lượt hợp lệ)";

        $summary = [
            'total_logs' => $totalValid,
            'total_valid_logs' => $totalValid,
            'verified_count' => $verifiedCount,
            'submitted_count' => $submittedCount,
            'rejected_excluded_count' => $rejectedExcludedCount,
            'backdated_count' => $backdatedCount,
            'phi_logs_count' => $phiLogsCount,
            'active_quarantine_count' => $activeQuarantineCount,
            'phi_violation_harvests_count' => $phiViolationHarvestsCount,
            'compliance_status' => $complianceStatus,
            'compliance_conclusion' => $complianceConclusion,
        ];

        return [
            'title' => $title,
            'evidence_type' => 'LAB_REPORT',
            'target_indicator_code' => 'TC-C.2.2',
            'semantic_tag' => 'PHI_LOG',
            'file_prefix' => 'phi_journal_evidence',
            'relevance' => 'HIGH',
            'note' => $complianceConclusion,
            'summary' => $summary,
            'summary_items' => [
                ['label' => 'Nhật ký hợp lệ', 'value' => "{$totalValid} (Đã duyệt: {$verifiedCount})"],
                ['label' => 'Loại do từ chối', 'value' => (string) $rejectedExcludedCount],
                ['label' => 'Đang cách ly PHI', 'value' => (string) $activeQuarantineCount],
                ['label' => 'Vi phạm thu hoạch PHI', 'value' => (string) $phiViolationHarvestsCount],
            ],
            'rows' => $rows,
        ];
    }

    private function prepareCapitalEquityConfig(OcopApplicationModel $application, array $scope): array
    {
        $coopId = $application->cooperative_id;
        $dateTo = $scope['date_to'] ?? now()->format('Y-m-d');

        $members = MemberModel::with(['capitalContributions' => function ($q) use ($dateTo) {
            $q->where('status', 'PAID')
                ->where(function ($sub) use ($dateTo) {
                    $sub->whereNull('transaction_date')->orWhere('transaction_date', '<=', $dateTo);
                });
        }])
            ->where('cooperative_id', $coopId)
            ->where('status', 'ACTIVE')
            ->orderBy('member_code')
            ->get();

        $totalMembers = $members->count();

        $contributions = CapitalContributionModel::whereHas('member', function ($q) use ($coopId) {
            $q->where('cooperative_id', $coopId)->where('status', 'ACTIVE');
        })
            ->where('status', 'PAID')
            ->where(function ($sub) use ($dateTo) {
                $sub->whereNull('transaction_date')->orWhere('transaction_date', '<=', $dateTo);
            })
            ->get();

        $totalPaidCapital = (float) $contributions->sum(fn ($c) => (float) ($c->actual_amount ?: $c->amount));
        $totalCommittedCapital = (float) $members->sum('committed_capital');
        $charterCapital = (float) ($application->cooperative?->charter_capital ?: $totalCommittedCapital);

        $associateCapital = (float) $contributions->filter(function ($c) {
            return in_array($c->member?->member_type, ['CAPITAL_ASSOCIATE', 'LIEN_KET_GOP_VON'], true);
        })->sum(fn ($c) => (float) ($c->actual_amount ?: $c->amount));
        $associateRatio = $totalPaidCapital > 0 ? round(($associateCapital / $totalPaidCapital) * 100, 1) : 0.0;

        $maxIndividualRatio = 0.0;
        $rows = [];
        foreach ($members as $m) {
            $info = is_array($m->identity_information) ? $m->identity_information : [];
            $paid = (float) $m->capitalContributions->sum(fn ($c) => (float) ($c->actual_amount ?: $c->amount));
            $ratio = $totalPaidCapital > 0 ? round(($paid / $totalPaidCapital) * 100, 2) : 0.0;
            if ($ratio > $maxIndividualRatio) {
                $maxIndividualRatio = $ratio;
            }

            $rows[] = [
                'member_id' => $m->id,
                'member_code' => $m->member_code,
                'full_name' => $info['full_name'] ?? $m->member_code,
                'member_type' => $m->member_type === 'OFFICIAL' ? 'Thành viên chính thức' : 'Thành viên liên kết',
                'paid_amount' => $paid,
                'paid_formatted' => number_format($paid, 0, ',', '.').' đ',
                'ratio_percent' => $ratio,
                'credit_limit' => (float) ($m->credit_limit ?? 0),
                'credit_formatted' => number_format((float) ($m->credit_limit ?? 0), 0, ',', '.').' đ',
            ];
        }

        $isCompliant = $totalMembers > 0 && $maxIndividualRatio <= 30.0 && $associateRatio <= 30.0;
        $complianceLabel = $totalMembers === 0
            ? 'Chưa có dữ liệu thành viên góp vốn'
            : ($isCompliant
                ? 'Tuân thủ giới hạn <= 30% (Điều 74 Luật HTX 2023)'
                : 'Cảnh báo vượt ngưỡng trần 30% theo Điều 74 Luật HTX 2023');

        $formattedPaid = number_format($totalPaidCapital, 0, ',', '.').' đ';
        $title = "Báo cáo số hóa cơ cấu vốn góp & năng lực tài chính HTX ({$formattedPaid}) (Mẫu A.1)";

        $summary = [
            'total_paid_capital' => $totalPaidCapital,
            'total_committed_capital' => $totalCommittedCapital,
            'charter_capital' => $charterCapital,
            'associate_ratio' => $associateRatio,
            'max_individual_ratio' => $maxIndividualRatio,
            'total_members' => $totalMembers,
            'is_compliant' => $isCompliant,
            'compliance_label' => $complianceLabel,
        ];

        return [
            'title' => $title,
            'evidence_type' => 'LEGAL_DOCUMENT',
            'target_indicator_code' => 'TC-A.2.1',
            'semantic_tag' => 'CAPITAL_EQUITY',
            'file_prefix' => 'capital_equity_evidence',
            'relevance' => 'HIGH',
            'note' => "Trích xuất tự động từ sổ vốn góp HTX: Tổng vốn thực góp {$formattedPaid}, {$totalMembers} thành viên ({$complianceLabel})",
            'summary' => $summary,
            'summary_items' => [
                ['label' => 'Vốn thực góp (PAID)', 'value' => $formattedPaid],
                ['label' => 'Vốn cam kết', 'value' => number_format($totalCommittedCapital, 0, ',', '.').' đ'],
                ['label' => 'Tỷ lệ cá nhân tối đa', 'value' => "{$maxIndividualRatio}% (<=30%)"],
                ['label' => 'Nhóm liên kết góp vốn', 'value' => "{$associateRatio}% (<=30%)"],
            ],
            'rows' => $rows,
        ];
    }

    private function prepareAccountingLedgerConfig(OcopApplicationModel $application, array $scope): array
    {
        $coopId = $application->cooperative_id;
        $fiscalYear = (int) ($application->eval_year ?: now()->format('Y'));
        if (!empty($scope['date_to'])) {
            $fiscalYear = (int) substr((string) $scope['date_to'], 0, 4);
        }

        /** @var FinancialStatementService $statementService */
        $statementService = app(FinancialStatementService::class);
        $statements = $statementService->generateStatements($fiscalYear, $coopId);
        $b01 = $statements['b01_htx'] ?? [];
        $b02 = $statements['b02_htx'] ?? [];
        $b03 = $statements['b03_htx'] ?? [];

        $journalEntries = JournalEntryModel::withoutTenantScope()
            ->with('lines')
            ->where('cooperative_id', $coopId)
            ->where('status', 'POSTED')
            ->whereYear('posting_date', $fiscalYear)
            ->orderByDesc('posting_date')
            ->limit(50)
            ->get();

        $rows = [];
        foreach ($journalEntries as $je) {
            $debit = (float) $je->lines->sum('debit_amount');
            $credit = (float) $je->lines->sum('credit_amount');
            $rows[] = [
                'entry_number' => $je->entry_number,
                'entry_date' => $je->posting_date?->format('d/m/Y') ?? '',
                'description' => $je->description ?? 'Bút toán kế toán TT 71/2024/TT-BTC',
                'total_debit' => $debit,
                'total_credit' => $credit,
                'total_debit_formatted' => number_format($debit, 0, ',', '.').' đ',
                'total_credit_formatted' => number_format($credit, 0, ',', '.').' đ',
            ];
        }

        if (empty($rows)) {
            $cashRows = CashTransactionModel::withoutTenantScope()
                ->where('cooperative_id', $coopId)
                ->where('status', 'POSTED')
                ->whereYear('transaction_date', $fiscalYear)
                ->orderByDesc('transaction_date')
                ->limit(50)
                ->get();

            foreach ($cashRows as $tx) {
                $amt = (float) $tx->amount;
                $isIn = in_array(strtoupper((string) $tx->transaction_type), ['INCOME', 'RECEIPT', 'THU'], true);
                $rows[] = [
                    'entry_number' => $tx->voucher_number ?? substr($tx->id, 0, 8),
                    'entry_date' => $tx->transaction_date?->format('d/m/Y') ?? '',
                    'description' => $tx->description ?? 'Giao dịch Sổ quỹ HTX',
                    'total_debit' => $isIn ? $amt : 0.0,
                    'total_credit' => $isIn ? 0.0 : $amt,
                    'total_debit_formatted' => number_format($isIn ? $amt : 0.0, 0, ',', '.').' đ',
                    'total_credit_formatted' => number_format($isIn ? 0.0 : $amt, 0, ',', '.').' đ',
                ];
            }
        }

        $totalAssets = (float) ($b01['total_assets'] ?? 0);
        $totalSurplus = (float) ($b02['total_surplus'] ?? 0);
        $totalRevenue = (float) (($b02['internal']['revenue'] ?? 0) + ($b02['external']['revenue'] ?? 0));

        return [
            'title' => "Minh chứng MC_10: Báo cáo Tài chính & Sổ kế toán TT 71/2024/TT-BTC ({$fiscalYear})",
            'evidence_type' => 'MC_10_ACCOUNTING',
            'target_indicator_code' => 'TC-A.3.1',
            'semantic_tag' => 'ACCOUNTING_LEDGER',
            'file_prefix' => 'mc10_accounting_tt71',
            'relevance' => 'HIGH',
            'note' => 'Trích xuất tự động Báo cáo tài chính B01/B02/B03-HTX theo TT 71/2024/TT-BTC (Tổng tài sản: '
                .number_format($totalAssets, 0, ',', '.').' đ, Doanh thu: '
                .number_format($totalRevenue, 0, ',', '.').' đ, Thặng dư: '
                .number_format($totalSurplus, 0, ',', '.').' đ)',
            'summary' => [
                'fiscal_year' => $fiscalYear,
                'accounting_mode' => $statements['accounting_mode'] ?? 'TT71_2024',
                'cash_111' => $b01['cash_111'] ?? 0,
                'bank_112' => $b01['bank_112'] ?? 0,
                'total_assets' => $totalAssets,
                'equity_411' => $b01['equity_411'] ?? 0,
                'internal_revenue' => $b02['internal']['revenue'] ?? 0,
                'external_revenue' => $b02['external']['revenue'] ?? 0,
                'total_surplus' => $totalSurplus,
                'net_cashflow' => $b03['net_cashflow'] ?? 0,
                'journal_count' => count($rows),
            ],
            'summary_items' => [
                ['label' => 'Niên độ TT 71/2024', 'value' => (string) $fiscalYear],
                ['label' => 'Tổng Tài sản (B01)', 'value' => number_format($totalAssets, 0, ',', '.').' đ'],
                ['label' => 'Tổng Doanh thu (B02)', 'value' => number_format($totalRevenue, 0, ',', '.').' đ'],
                ['label' => 'Tổng Thặng dư (B02)', 'value' => number_format($totalSurplus, 0, ',', '.').' đ'],
            ],
            'rows' => $rows,
        ];
    }

    private function prepareBarcodeQrConfig(OcopApplicationModel $application, array $scope): array
    {
        $coopId = $application->cooperative_id;
        $product = $application->product;
        $productId = $product?->id;
        $spec = is_array($product?->specification) ? $product->specification : [];

        $lots = LotModel::with(['harvest.plot.productionUnit'])
            ->where(function ($lotQ) use ($coopId, $productId) {
                $lotQ->whereHas('harvest.plot.productionUnit', fn ($q) => $q->where('cooperative_id', $coopId));
                if ($productId) {
                    $lotQ->orWhereHas('products', fn ($pq) => $pq->where('products.id', $productId)->where('products.cooperative_id', $coopId));
                }
            })
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        $rows = [];
        $totalQty = 0.0;
        foreach ($lots as $lot) {
            $qty = (float) $lot->quantity;
            $totalQty += $qty;
            $rows[] = [
                'lot_code' => $lot->lot_code,
                'harvest_date' => $lot->harvest?->harvest_date?->format('d/m/Y') ?? ($lot->created_at?->format('d/m/Y') ?? ''),
                'quantity_kg' => number_format($qty, 1, ',', '.'),
                'status' => $lot->status ?? 'ACTIVE',
                'gtin' => $lot->gtin ?: ($product?->gtin_barcode ?? ''),
                'trace_url' => url("/trace/{$lot->lot_code}"),
            ];
        }

        return [
            'title' => 'Minh chứng MC_06: Mã số Mã vạch GS1 & Tem QR Truy xuất Nguồn gốc (TCVN 12850:2019)',
            'evidence_type' => 'MC_06_BARCODE_QR',
            'target_indicator_code' => 'TC-B.1.2',
            'semantic_tag' => 'PACKAGING_AND_QR_LABEL',
            'file_prefix' => 'mc06_barcode_qr_trace',
            'relevance' => 'HIGH',
            'note' => 'Trích xuất tự động hồ sơ mã số mã vạch GS1 & '
                .count($rows).' lô sản phẩm gắn tem QR truy xuất theo TCVN 12850:2019 & TT 17/2021/TT-BNNPTNT.',
            'summary' => [
                'product_code' => $product?->product_code ?? '',
                'gtin_barcode' => $product?->gtin_barcode ?: 'Chưa cấp GTIN',
                'packaging' => $spec['packaging'] ?? 'Theo TCCS công bố',
                'lots_count' => count($rows),
                'total_lot_qty_kg' => round($totalQty, 2),
            ],
            'summary_items' => [
                ['label' => 'Mã GTIN GS1', 'value' => $product?->gtin_barcode ?: 'Đang cập nhật'],
                ['label' => 'Số lô gắn mã QR', 'value' => count($rows).' lô'],
                ['label' => 'Tổng sản lượng truy xuất', 'value' => number_format($totalQty, 1, ',', '.').' kg'],
                ['label' => 'Tiêu chuẩn áp dụng', 'value' => 'TCVN 12850:2019'],
            ],
            'rows' => $rows,
        ];
    }

    private function buildEvidencePdfContent(
        OcopApplicationModel $application,
        string $type,
        string $title,
        string $indicatorCode,
        array $snapshot
    ): string {
        if (class_exists(Dompdf::class)) {
            try {
                $html = view('pdf.ocop_evidence_extract', [
                    'type' => $type,
                    'title' => $title,
                    'indicatorCode' => $indicatorCode,
                    'coopName' => $snapshot['cooperative']['legal_name'] ?? 'HTX Nông nghiệp',
                    'coopCode' => $snapshot['cooperative']['tax_code'] ?: 'Mã HTX',
                    'prodName' => $snapshot['product']['product_name'] ?? 'Sản phẩm OCOP',
                    'appNo' => $application->application_number ?? $application->id,
                    'extractedAtDisplay' => Carbon::parse($snapshot['extracted_at'])->format('d/m/Y H:i:s'),
                    'scope' => $snapshot['scope'],
                    'scopeLabel' => $snapshot['scope']['scope_label'] ?? 'Dữ liệu tích lũy',
                    'summary' => $snapshot['summary'] ?? [],
                    'summaryItems' => $snapshot['summary_items'] ?? [],
                    'rows' => $snapshot['rows'] ?? [],
                    'extraRows' => $snapshot['extra_rows'] ?? [],
                ])->render();

                $options = new Options;
                $options->set('defaultFont', 'DejaVu Sans');
                $options->set('isHtml5ParserEnabled', true);
                $options->set('isRemoteEnabled', false);

                $dompdf = new Dompdf($options);
                $dompdf->loadHtml($html, 'UTF-8');
                $dompdf->setPaper('A4', 'portrait');
                $dompdf->render();

                return $dompdf->output();
            } catch (\Throwable $e) {
                // Fallback bên dưới nếu môi trường thiếu extension
            }
        }

        // Pure-PHP multi-page fallback với bảng xref tính byte offset chuẩn xác
        return $this->buildFallbackMultiPagePdf($application, $title, $indicatorCode, $snapshot);
    }

    private function buildFallbackMultiPagePdf(
        OcopApplicationModel $application,
        string $title,
        string $indicatorCode,
        array $snapshot
    ): string {
        $lines = [
            'CONG HOA XA HOI CHU NGHIA VIET NAM - Doc lap - Tu do - Hanh phuc',
            Str::upper(Str::ascii($title)),
            'HTX: '.Str::ascii($snapshot['cooperative']['legal_name'] ?? 'HTX').' | San pham: '.Str::ascii($snapshot['product']['product_name'] ?? ''),
            'Ma ho so: '.($application->application_number ?? $application->id).' | Chi tieu: '.$indicatorCode,
            'Pham vi: '.Str::ascii($snapshot['scope']['scope_label'] ?? '').' | Thoi diem: '.$snapshot['extracted_at'],
            str_repeat('=', 75),
        ];

        foreach ($snapshot['summary_items'] ?? [] as $s) {
            $lines[] = Str::ascii($s['label'].': '.$s['value']);
        }
        $lines[] = str_repeat('-', 75);

        foreach ($snapshot['rows'] ?? [] as $idx => $row) {
            $lines[] = sprintf('%02d. %s', $idx + 1, Str::ascii(implode(' | ', array_filter(array_map('strval', $row)))));
        }

        $pagesOps = [];
        $currentOps = '';
        $y = 795;
        foreach ($lines as $line) {
            $clean = substr(str_replace(['(', ')', '\\', "\r", "\n"], ['', '', '', ' ', ' '], $line), 0, 105);
            $currentOps .= "BT /F1 8.5 Tf 35 {$y} Td ({$clean}) Tj ET\n";
            $y -= 13;
            if ($y < 45) {
                $pagesOps[] = $currentOps;
                $currentOps = '';
                $y = 795;
            }
        }
        if ($currentOps !== '') {
            $pagesOps[] = $currentOps;
        }
        if (empty($pagesOps)) {
            $pagesOps[] = "BT /F1 9 Tf 35 795 Td (No data) Tj ET\n";
        }

        $objects = [];
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $fontObjId = 3;
        $objects[$fontObjId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

        $pageIds = [];
        $nextId = 4;
        foreach ($pagesOps as $ops) {
            $pageId = $nextId++;
            $contentId = $nextId++;
            $pageIds[] = "{$pageId} 0 R";
            $len = strlen($ops);
            $objects[$pageId] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents {$contentId} 0 R /Resources << /Font << /F1 {$fontObjId} 0 R >> >> >>";
            $objects[$contentId] = "<< /Length {$len} >>\nstream\n{$ops}endstream";
        }

        $objects[2] = '<< /Type /Pages /Kids ['.implode(' ', $pageIds).'] /Count '.count($pageIds).' >>';
        ksort($objects);

        $pdf = "%PDF-1.4\n";
        $offsets = [0 => 0];
        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= "{$id} 0 obj\n{$body}\nendobj\n";
        }

        $xrefOffset = strlen($pdf);
        $count = count($objects) + 1;
        $pdf .= "xref\n0 {$count}\n0000000000 65535 f \n";
        for ($i = 1; $i < $count; $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i]);
        }
        $pdf .= "trailer\n<< /Root 1 0 R /Size {$count} >>\nstartxref\n{$xrefOffset}\n%%EOF\n";

        return $pdf;
    }
}
