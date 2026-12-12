<?php

namespace Modules\Cooperative\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\DTOs\CreateCapitalContributionDTO;
use Modules\Cooperative\Domain\Entities\CapitalContribution;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\LandContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\Services\AccountingPeriodService;
use Modules\Finance\Application\Services\JournalPostingService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;

class CapitalContributionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService
    ) {}

    public function listAllContributions(array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = CapitalContributionModel::with(['member', 'landContribution']);

        if ($this->tenantContext->hasTenant()) {
            $coopId = $this->tenantContext->getCooperativeId();
            $query->whereHas('member', function ($q) use ($coopId) {
                $q->where('cooperative_id', $coopId);
            });
        }

        if (!empty($filters['contribution_type'])) {
            $query->where('contribution_type', $filters['contribution_type']);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['member_id'])) {
            $query->where('member_id', $filters['member_id']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $driver = DB::connection()->getDriverName();
            $likeOp = $driver === 'pgsql' ? 'ILIKE' : 'LIKE';

            $query->where(function ($q) use ($search, $likeOp, $driver) {
                $q->where('certificate_code', $likeOp, $search)
                    ->orWhere('value_description', $likeOp, $search)
                    ->orWhereHas('member', function ($mq) use ($search, $likeOp, $driver) {
                        $mq->where('member_code', $likeOp, $search);
                        if ($driver === 'pgsql') {
                            $mq->orWhereRaw("identity_information->>'full_name' ILIKE ?", [$search])
                                ->orWhereRaw("identity_information->>'citizen_id' ILIKE ?", [$search]);
                        } else {
                            $mq->orWhere('identity_information', 'LIKE', $search);
                        }
                    });
            });
        }

        return $query->orderBy('transaction_date', 'desc')->paginate(min(max($perPage, 1), 100));
    }

    public function getCapitalSummary(): array
    {
        $coopId = $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null;

        $memberQuery = MemberModel::query();
        $contribQuery = CapitalContributionModel::query();

        if ($coopId) {
            $memberQuery->where('cooperative_id', $coopId);
            $contribQuery->whereHas('member', fn ($q) => $q->where('cooperative_id', $coopId));
        }

        $totalCommittedCapital = (float) $memberQuery->sum('committed_capital');
        $totalPaidCapital = (float) (clone $contribQuery)->where('status', 'PAID')->sum('amount');
        $totalMembers = $memberQuery->count();
        $contributedMemberCount = (clone $contribQuery)->where('status', 'PAID')->distinct('member_id')->count('member_id');
        $completionRate = $totalCommittedCapital > 0 ? round(($totalPaidCapital / $totalCommittedCapital) * 100, 2) : 0;
        $remainingCapital = max(0, $totalCommittedCapital - $totalPaidCapital);

        return [
            'total_committed_capital' => $totalCommittedCapital,
            'total_paid_capital' => $totalPaidCapital,
            'remaining_capital' => $remainingCapital,
            'completion_rate' => $completionRate,
            'total_members' => $totalMembers,
            'contributed_member_count' => $contributedMemberCount,
        ];
    }

    public function listMemberContributions(string $memberId, int $perPage = 15): array
    {
        $member = $this->getVerifiedMember($memberId);

        $paginator = CapitalContributionModel::with('landContribution')
            ->where('member_id', $member->id)
            ->orderBy('transaction_date', 'desc')
            ->paginate(min(max($perPage, 1), 100));

        $totalContribution = (float) CapitalContributionModel::where('member_id', $member->id)
            ->where('status', 'PAID')
            ->sum('amount');

        return [
            'paginator' => $paginator,
            'total_contribution' => $totalContribution,
            'member' => $member,
        ];
    }

    public function getContributionById(string $id): CapitalContributionModel
    {
        $contribution = CapitalContributionModel::with([
            'member' => fn ($q) => $q->withoutTenantScope()->with('cooperative'),
            'landContribution',
        ])->find($id);

        if (!$contribution) {
            throw new DomainException('Lịch sử góp vốn không tồn tại trong hệ thống', 'CONTRIBUTION_NOT_FOUND', null, 404);
        }

        // Verify Tenant Scope
        if ($this->tenantContext->hasTenant() && $contribution->member?->cooperative_id !== $this->tenantContext->getCooperativeId()) {
            throw new DomainException('Bạn không có quyền truy cập dữ liệu góp vốn của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        return $contribution;
    }

    public function createContribution(CreateCapitalContributionDTO $dto): CapitalContributionModel
    {
        return DB::transaction(function () use ($dto) {
            $verifiedMember = $this->getVerifiedMember($dto->memberId);

            $coop = CooperativeModel::where('id', $verifiedMember->cooperative_id)
                ->lockForUpdate()
                ->first();

            $member = MemberModel::where('id', $verifiedMember->id)
                ->where('cooperative_id', $verifiedMember->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$member) {
                throw new DomainException('Xã viên không tồn tại hoặc thuộc Hợp tác xã khác', 'MEMBER_NOT_FOUND', null, 404);
            }

            if ($member->status === 'TERMINATED') {
                throw new DomainException(
                    'Xã viên đã chấm dứt tư cách (TERMINATED), không thể phát sinh giao dịch góp vốn mới!',
                    'ERR_MEMBER_TERMINATED_LOCKED',
                    null,
                    422
                );
            }

            $this->accountingPeriodService->assertPostingDateOpen($member->cooperative_id, $dto->transactionDate);

            if (!empty($dto->landCertificateNo)) {
                $dupSoDo = LandContributionModel::where('land_certificate_no', $dto->landCertificateNo)
                    ->where(fn ($q) => $q->whereNull('cadastral_status')->orWhere('cadastral_status', '!=', 'REVOKED'))
                    ->whereHas('contribution.member', fn ($q) => $q->where('cooperative_id', $member->cooperative_id))
                    ->exists();
                if ($dupSoDo) {
                    throw new DomainException(
                        "Số Giấy chứng nhận QSDĐ (Sổ đỏ) [{$dto->landCertificateNo}] đã được đăng ký góp vốn trong Hợp tác xã!",
                        'DUPLICATE_LAND_CERTIFICATE',
                        null,
                        409
                    );
                }
            }

            $charterCapital = (float) ($coop?->charter_capital ?? 0);
            $maxCapitalPercent = (float) config('htx.legal.member_capital_max_percent', 30.0);

            // 1. Validate Law 2023 Rules: Personal Limit (BR-COOP-004, Điều 74 Luật HTX 2023)
            $existingTotalCoopCapital = (float) CapitalContributionModel::whereHas('member', function ($q) use ($member) {
                $q->where('cooperative_id', $member->cooperative_id);
            })->where('status', 'PAID')->sum('amount');

            $newCoopTotalCapital = $existingTotalCoopCapital + $dto->amount;
            $capDenominator = $charterCapital > 0
                ? max($charterCapital, $newCoopTotalCapital)
                : $newCoopTotalCapital;

            $existingMemberCapital = (float) CapitalContributionModel::where('member_id', $member->id)
                ->where('status', 'PAID')
                ->sum('amount');

            $newMemberCapital = $existingMemberCapital + $dto->amount;

            if ($capDenominator > 0) {
                $newOwnershipRatio = ($newMemberCapital / $capDenominator) * 100;
                $shouldCheckIndividual = ($charterCapital > 0) || ($existingTotalCoopCapital > 0 && $capDenominator > $newMemberCapital);
                if ($shouldCheckIndividual && $member->member_type === 'OFFICIAL' && $newOwnershipRatio > $maxCapitalPercent) {
                    throw new DomainException(
                        "Giao dịch góp vốn làm tỷ lệ sở hữu của thành viên chính thức vượt trần {$maxCapitalPercent}% vốn điều lệ (dự kiến: ".round($newOwnershipRatio, 2).'%). Vi phạm Điều 74 Luật HTX 2023.',
                        'ERR_CAPITAL_EXCEED_LIMIT',
                        null,
                        422
                    );
                }
            }

            // 2. Validate Law 2023 Rules: Associate Member Group Limit (BR-COOP-005)
            $associateTypes = ['ASSOCIATED', 'ASSOCIATE', 'CAPITAL_ASSOCIATE', 'LIEN_KET', 'LIEN_KET_GOP_VON'];
            if (in_array($member->member_type, $associateTypes, true)) {
                $existingAssociateCapital = (float) CapitalContributionModel::whereHas('member', function ($q) use ($member, $associateTypes) {
                    $q->where('cooperative_id', $member->cooperative_id)
                        ->whereIn('member_type', $associateTypes);
                })->where('status', 'PAID')->sum('amount');

                $newAssociateTotal = $existingAssociateCapital + $dto->amount;
                $shouldCheckAssociate = ($charterCapital > 0) || ($existingTotalCoopCapital > 0 && $capDenominator > $newAssociateTotal);
                if ($shouldCheckAssociate && $capDenominator > 0 && (($newAssociateTotal / $capDenominator) * 100) > $maxCapitalPercent) {
                    throw new DomainException(
                        "Tổng vốn góp của nhóm Thành viên liên kết vượt trần {$maxCapitalPercent}% vốn điều lệ HTX. Vi phạm Luật HTX 2023.",
                        'ERR_ASSOCIATE_GROUP_CAPITAL_EXCEED_LIMIT',
                        null,
                        422
                    );
                }
            }

            $domainEntity = new CapitalContribution(
                id: (string) Str::uuid(),
                memberId: $member->id,
                contributionType: $dto->contributionType,
                amount: $dto->amount,
                transactionDate: $dto->transactionDate,
                valueDescription: $dto->valueDescription,
                evidenceReference: $dto->evidenceReference,
                status: 'PAID'
            );

            $certificateCode = 'GCN-'.date('Y').'-'.strtoupper(Str::random(6));

            $contribution = CapitalContributionModel::create([
                'id' => $domainEntity->id,
                'member_id' => $domainEntity->memberId,
                'contribution_type' => $domainEntity->contributionType,
                'amount' => $domainEntity->amount,
                'actual_amount' => $domainEntity->amount,
                'committed_amount' => $member->committed_capital ?: $domainEntity->amount,
                'ownership_ratio' => $capDenominator > 0 ? round(($newMemberCapital / $capDenominator) * 100, 2) : 0,
                'transaction_date' => $domainEntity->transactionDate,
                'value_description' => $domainEntity->valueDescription,
                'evidence_reference' => $domainEntity->evidenceReference,
                'status' => $domainEntity->status,
                'certificate_code' => $certificateCode,
                'certificate_issue_date' => date('Y-m-d'),
                'issue_count' => 1,
                'qr_code_url' => 'https://htx.ocop.gov.vn/verify-certificate?code='.$certificateCode,
            ]);

            // Save Land Contribution details if LAND type
            if (($dto->contributionType === 'LAND' || $dto->contributionType === 'QUYEN_SU_DUNG_DAT') && $dto->landCertificateNo) {
                LandContributionModel::create([
                    'id' => (string) Str::uuid(),
                    'contribution_id' => $contribution->id,
                    'land_certificate_no' => $dto->landCertificateNo,
                    'plot_number' => $dto->plotNumber ?: 'N/A',
                    'map_sheet_number' => $dto->mapSheetNumber ?: 'N/A',
                    'land_area_sqm' => $dto->landAreaSqm ?: 0,
                    'land_use_type' => $dto->landUseType ?: 'Đất lúa',
                    'appraised_unit_price' => $dto->appraisedUnitPrice ?: 0,
                    'total_land_value' => $dto->amount,
                    'cadastral_status' => $dto->cadastralStatus ?: 'REGISTERED_CHANGE',
                ]);
            }

            // Synchronize with HTX Cashbook if contribution is cash or bank transfer
            $fundChannel = in_array($domainEntity->contributionType, ['CHUYEN_KHOAN', 'BANK_TRANSFER'], true)
                ? 'BANK_112'
                : 'CASH_111';
            if (in_array($domainEntity->contributionType, ['INITIAL', 'ADDITIONAL', 'TIEN_MAT', 'CHUYEN_KHOAN', 'CASH', 'BANK_TRANSFER'], true)) {
                CashTransactionModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $member->cooperative_id,
                    'voucher_number' => 'PT-'.date('Ymd').'-'.strtoupper(Str::random(4)),
                    'transaction_type' => 'INCOME',
                    'fund_channel' => $fundChannel,
                    'counterparty_scope' => 'INTERNAL_MEMBER',
                    'amount' => $domainEntity->amount,
                    'transaction_date' => $domainEntity->transactionDate,
                    'category' => 'CAPITAL_CONTRIBUTION',
                    'description' => "Thu tiền góp vốn điều lệ từ xã viên [{$member->member_code}]",
                    'payer_payee' => $member->identity_information['full_name'] ?? $member->member_code,
                    'member_id' => $member->id,
                    'status' => 'POSTED',
                    'evidence_reference' => ['contribution_id' => $contribution->id, 'certificate_code' => $certificateCode],
                    'created_by' => auth()->id() ?? $member->user_id,
                ]);
            }

            $this->journalPostingService->postCapitalContribution($contribution, $member, $fundChannel);

            // Auto-assign / adjust member credit limit if not yet set
            if (($member->credit_limit === null || (float) $member->credit_limit <= 0) && $newMemberCapital > 0) {
                $suggestedCredit = min($newMemberCapital * 0.5, 50000000.0);
                $member->update(['credit_limit' => $suggestedCredit]);
            }
            if (($dto->contributionType === 'LAND' || $dto->contributionType === 'QUYEN_SU_DUNG_DAT') && $dto->landAreaSqm > 0) {
                $landHa = (float) $dto->landAreaSqm / 10000.0;
                $suggestedLandCredit = $landHa * 15000000.0;
                if ($suggestedLandCredit > (float) ($member->credit_limit ?? 0)) {
                    $member->update(['credit_limit' => $suggestedLandCredit]);
                }
            }

            $this->auditService->log(
                action: 'CAPITAL_CONTRIBUTION_CREATED',
                entityType: 'CapitalContribution',
                entityId: $contribution->id,
                after: $contribution->toArray(),
                cooperativeId: $member->cooperative_id
            );

            return $contribution->load(['member', 'landContribution']);
        });
    }

    private function getVerifiedMember(string $memberId): MemberModel
    {
        $query = MemberModel::query();
        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $member = $query->where('id', $memberId)->first();
        if (!$member) {
            throw new DomainException('Xã viên không tồn tại hoặc thuộc Hợp tác xã khác', 'MEMBER_NOT_FOUND', null, 404);
        }

        return $member;
    }
}
