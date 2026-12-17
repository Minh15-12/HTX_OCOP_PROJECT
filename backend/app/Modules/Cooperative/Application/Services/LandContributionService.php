<?php

namespace Modules\Cooperative\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\LandContributionModel;
use Modules\Finance\Application\Services\AccountingPeriodService;
use Modules\Finance\Application\Services\JournalPostingService;

class LandContributionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly MemberService $memberService,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService
    ) {}

    public function listAllLandContributions(): Collection
    {
        $query = LandContributionModel::with('contribution.member')
            ->where(fn ($q) => $q->whereNull('cadastral_status')->orWhere('cadastral_status', '!=', 'REVOKED'));

        if ($this->tenantContext->hasTenant()) {
            $coopId = $this->tenantContext->getCooperativeId();
            $query->whereHas('contribution.member', function ($q) use ($coopId) {
                $q->where('cooperative_id', $coopId);
            });
        }

        return $query->orderBy('created_at', 'desc')->get();
    }

    public function listLandContributionsByMember(string $memberId): Collection
    {
        $member = $this->memberService->getMemberById($memberId);

        return LandContributionModel::with('contribution.member')
            ->where(fn ($q) => $q->whereNull('cadastral_status')->orWhere('cadastral_status', '!=', 'REVOKED'))
            ->whereHas('contribution', function ($q) use ($member) {
                $q->where('member_id', $member->id);
            })
            ->orderBy('created_at', 'desc')
            ->get();
    }

    public function getLandContributionById(string $id): LandContributionModel
    {
        $land = LandContributionModel::with([
            'contribution.member' => fn ($q) => $q->withoutTenantScope()->withTrashed(),
        ])->find($id);

        if (!$land) {
            throw new DomainException('Bản ghi góp vốn quyền sử dụng đất không tồn tại', 'LAND_CONTRIBUTION_NOT_FOUND', null, 404);
        }

        if ($this->tenantContext->hasTenant()) {
            $memberCoopId = $land->contribution?->member?->cooperative_id;
            if (!$memberCoopId || $memberCoopId !== $this->tenantContext->getCooperativeId()) {
                throw new DomainException('Bạn không có quyền truy cập dữ liệu của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
        }

        return $land;
    }

    public function createLandContribution(string $memberId, array $data): LandContributionModel
    {
        $member = $this->memberService->getMemberById($memberId);

        if ($member->status === 'TERMINATED') {
            throw new DomainException(
                'Xã viên đã chấm dứt tư cách (TERMINATED), không thể phát sinh góp vốn quyền sử dụng đất mới!',
                'ERR_MEMBER_TERMINATED_LOCKED',
                null,
                422
            );
        }

        $postingDate = now()->format('Y-m-d');
        $this->accountingPeriodService->assertPostingDateOpen($member->cooperative_id, $postingDate);

        if (!empty($data['land_certificate_no'])) {
            $dupSoDo = LandContributionModel::where('land_certificate_no', $data['land_certificate_no'])
                ->where(fn ($q) => $q->whereNull('cadastral_status')->orWhere('cadastral_status', '!=', 'REVOKED'))
                ->whereHas('contribution.member', fn ($q) => $q->where('cooperative_id', $member->cooperative_id))
                ->exists();
            if ($dupSoDo) {
                throw new DomainException(
                    "Số Giấy chứng nhận QSDĐ (Sổ đỏ) [{$data['land_certificate_no']}] đã tồn tại trong Hợp tác xã!",
                    'DUPLICATE_LAND_CERTIFICATE',
                    null,
                    409
                );
            }
        }

        $area = (float) $data['land_area_sqm'];
        $unitPrice = (float) $data['appraised_unit_price'];
        $totalValue = isset($data['total_land_value']) && (float) $data['total_land_value'] > 0
            ? (float) $data['total_land_value']
            : round($area * $unitPrice, 2);

        return DB::transaction(function () use ($member, $data, $area, $unitPrice, $totalValue, $postingDate) {
            $coop = CooperativeModel::find($member->cooperative_id);
            $charterCapital = (float) ($coop?->charter_capital ?? 0);

            $existingTotalCoopCapital = (float) CapitalContributionModel::whereHas('member', function ($q) use ($member) {
                $q->where('cooperative_id', $member->cooperative_id);
            })->where('status', 'PAID')->sum('amount');

            $newCoopTotalCapital = $existingTotalCoopCapital + $totalValue;
            $capDenominator = $charterCapital > 0
                ? max($charterCapital, $newCoopTotalCapital)
                : $newCoopTotalCapital;

            $existingMemberCapital = (float) CapitalContributionModel::where('member_id', $member->id)
                ->where('status', 'PAID')
                ->sum('amount');

            $newMemberCapital = $existingMemberCapital + $totalValue;

            $shouldCheck = ($charterCapital > 0) || ($existingTotalCoopCapital > 0 && $capDenominator > $newMemberCapital);
            if ($shouldCheck && $capDenominator > 0) {
                $newOwnershipRatio = ($newMemberCapital / $capDenominator) * 100;
                if ($member->member_type === 'OFFICIAL' && $newOwnershipRatio > 30.0) {
                    throw new DomainException(
                        'Giao dịch góp vốn quyền sử dụng đất làm tỷ lệ sở hữu của thành viên chính thức vượt trần 30% vốn điều lệ (dự kiến: '.round($newOwnershipRatio, 2).'%). Vi phạm Điều 74 Luật HTX 2023.',
                        'ERR_CAPITAL_EXCEED_LIMIT',
                        null,
                        422
                    );
                }

                $associateTypes = ['ASSOCIATED', 'CAPITAL_ASSOCIATE', 'LIEN_KET_GOP_VON'];
                if (in_array($member->member_type, $associateTypes, true)) {
                    $existingAssociateCapital = (float) CapitalContributionModel::whereHas('member', function ($q) use ($member, $associateTypes) {
                        $q->where('cooperative_id', $member->cooperative_id)
                            ->whereIn('member_type', $associateTypes);
                    })->where('status', 'PAID')->sum('amount');

                    if ((($existingAssociateCapital + $totalValue) / $capDenominator) * 100 > 30.0) {
                        throw new DomainException(
                            'Tổng vốn góp của nhóm Thành viên liên kết vượt trần 30% vốn điều lệ HTX. Vi phạm Luật HTX 2023.',
                            'ERR_ASSOCIATE_GROUP_CAPITAL_EXCEED_LIMIT',
                            null,
                            422
                        );
                    }
                }
            }

            $certificateCode = 'GCN-'.date('Y').'-'.strtoupper(Str::random(6));

            // 1. Create a capital contribution header record of type LAND
            $capitalContribution = CapitalContributionModel::create([
                'id' => (string) Str::uuid(),
                'member_id' => $member->id,
                'contribution_type' => 'LAND',
                'amount' => $totalValue,
                'actual_amount' => $totalValue,
                'committed_amount' => $member->committed_capital ?: $totalValue,
                'ownership_ratio' => $capDenominator > 0 ? round(($newMemberCapital / $capDenominator) * 100, 2) : 0,
                'transaction_date' => $postingDate,
                'status' => 'PAID',
                'certificate_code' => $certificateCode,
                'certificate_issue_date' => $postingDate,
                'issue_count' => 1,
                'qr_code_url' => 'https://htx.ocop.gov.vn/verify-certificate?code='.$certificateCode,
                'value_description' => "Góp vốn quyền sử dụng đất: Thửa {$data['plot_number']}, TBĐ {$data['map_sheet_number']}, GCN {$data['land_certificate_no']}",
            ]);

            // 2. Create the land contribution detail record
            $land = LandContributionModel::create([
                'id' => (string) Str::uuid(),
                'contribution_id' => $capitalContribution->id,
                'land_certificate_no' => $data['land_certificate_no'],
                'plot_number' => $data['plot_number'],
                'map_sheet_number' => $data['map_sheet_number'],
                'land_area_sqm' => $area,
                'land_use_type' => $data['land_use_type'],
                'appraised_unit_price' => $unitPrice,
                'total_land_value' => $totalValue,
                'cadastral_status' => $data['cadastral_status'] ?? 'PENDING',
            ]);

            $this->journalPostingService->postCapitalContribution($capitalContribution, $member);

            // Update credit limit based on land area (15M VND / ha)
            if ($area > 0) {
                $landHa = $area / 10000.0;
                $suggestedCredit = $landHa * 15000000.0;
                if ($suggestedCredit > (float) ($member->credit_limit ?? 0)) {
                    $member->update(['credit_limit' => $suggestedCredit]);
                }
            }

            $this->auditService->log(
                action: 'LAND_CONTRIBUTION_CREATED',
                entityType: 'LandContribution',
                entityId: $land->id,
                after: $land->toArray(),
                cooperativeId: $member->cooperative_id
            );

            return $land->load('contribution.member');
        });
    }

    public function deleteLandContribution(string $id): void
    {
        $land = $this->getLandContributionById($id);
        $coopId = $land->contribution?->member?->cooperative_id;
        $snapshot = $land->toArray();

        DB::transaction(function () use ($land) {
            $contribution = $land->contribution;
            $land->update(['cadastral_status' => 'REVOKED']);
            if ($contribution) {
                $contribution->update(['status' => 'REVOKED']);
            }
        });

        $this->auditService->log(
            action: 'LAND_CONTRIBUTION_DELETED',
            entityType: 'LandContribution',
            entityId: $id,
            before: $snapshot,
            after: null,
            cooperativeId: $coopId
        );
    }
}
