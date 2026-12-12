<?php

namespace Modules\Cooperative\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\DTOs\CreateMemberDTO;
use Modules\Cooperative\Application\DTOs\UpdateMemberDTO;
use Modules\Cooperative\Domain\Entities\Member;
use Modules\Cooperative\Infrastructure\Persistence\Models\LandContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MemberToolTrackingModel;

class MemberService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function listMembers(array $filters = [], int $perPage = 15, string $sort = '-created_at'): LengthAwarePaginator
    {
        $query = MemberModel::with(['cooperative', 'user']);

        // Multi-Tenant Isolation: Always filter by active cooperative_id
        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        // Whitelisted Filters
        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['member_type'])) {
            $query->where('member_type', $filters['member_type']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $driver = DB::connection()->getDriverName();
            $likeOp = $driver === 'pgsql' ? 'ILIKE' : 'LIKE';

            $query->where(function ($q) use ($search, $driver, $likeOp) {
                $q->where('member_code', $likeOp, $search);

                if ($driver === 'pgsql') {
                    $q->orWhereRaw("identity_information->>'full_name' ILIKE ?", [$search])
                        ->orWhereRaw("identity_information->>'citizen_id' ILIKE ?", [$search])
                        ->orWhereRaw("identity_information->>'phone_number' ILIKE ?", [$search]);
                } elseif ($driver === 'sqlite') {
                    $q->orWhere('identity_information', 'LIKE', $search)
                        ->orWhereRaw("json_extract(identity_information, '$.full_name') LIKE ?", [$search])
                        ->orWhereRaw("json_extract(identity_information, '$.citizen_id') LIKE ?", [$search])
                        ->orWhereRaw("json_extract(identity_information, '$.phone_number') LIKE ?", [$search]);
                } else {
                    $q->orWhere('identity_information', 'LIKE', $search);
                }
            });
        }

        // Whitelisted Sorting
        $sortDirection = 'desc';
        $sortField = ltrim($sort, '-');
        if (!str_starts_with($sort, '-')) {
            $sortDirection = 'asc';
        }

        $allowedSorts = ['created_at', 'member_code', 'admission_date', 'status'];
        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('created_at', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getMemberById(string $memberId): MemberModel
    {
        $query = MemberModel::with(['cooperative', 'user']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $member = $query->where('id', $memberId)->first();

        if (!$member) {
            throw new DomainException('Xã viên không tồn tại hoặc thuộc Hợp tác xã khác', 'MEMBER_NOT_FOUND', null, 404);
        }

        return $member;
    }

    public function createMember(CreateMemberDTO $dto): MemberModel
    {
        $cooperativeId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($cooperativeId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi thêm mới xã viên', 'TENANT_REQUIRED', null, 400);
        }

        if (!empty($dto->userId)) {
            $this->assertUserBelongsToCooperative($cooperativeId, $dto->userId);
        }

        // Duplicate member_code check per cooperative
        $exists = MemberModel::where('cooperative_id', $cooperativeId)
            ->where('member_code', $dto->memberCode)
            ->exists();

        if ($exists) {
            throw new DomainException("Mã xã viên [{$dto->memberCode}] đã tồn tại trong Hợp tác xã", 'DUPLICATE_MEMBER_CODE', null, 409);
        }

        $citizenId = $this->extractCitizenId($dto->identityInformation);
        if ($citizenId !== null) {
            $this->assertUniqueCitizenId($cooperativeId, $citizenId);
        }

        $admissionDate = $dto->admissionDate ?: now()->toDateString();
        $committedCapital = $dto->committedCapital ?? 0;
        $commitmentDeadline = $committedCapital > 0
            ? Carbon::parse($admissionDate)->addMonths(6)->toDateString()
            : null;

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperativeId,
            'member_code' => $dto->memberCode,
            'identity_information' => $dto->identityInformation,
            'member_type' => $dto->memberType,
            'status' => 'DRAFT',
            'user_id' => $dto->userId,
            'admission_date' => $admissionDate,
            'committed_capital' => $committedCapital,
            'commitment_deadline' => $commitmentDeadline,
            'credit_limit' => $dto->creditLimit ?? 0,
        ]);

        $this->auditService->log(
            action: 'MEMBER_CREATED',
            entityType: 'Member',
            entityId: $member->id,
            after: $member->toArray(),
            cooperativeId: $cooperativeId
        );

        return $member->load(['cooperative', 'user']);
    }

    public function updateMember(string $memberId, UpdateMemberDTO $dto): MemberModel
    {
        $member = $this->getMemberById($memberId);

        if ($member->status === 'TERMINATED') {
            throw new DomainException(
                'Xã viên đã chấm dứt tư cách (TERMINATED), hồ sơ đã bị khóa chỉ đọc để bảo toàn dữ liệu lịch sử!',
                'ERR_MEMBER_TERMINATED_LOCKED',
                null,
                422
            );
        }

        $before = $member->toArray();

        $updates = [];
        if ($dto->identityInformation !== null) {
            $mergedIdentity = array_merge($member->identity_information ?? [], $dto->identityInformation);
            $citizenId = $this->extractCitizenId($mergedIdentity);
            if ($citizenId !== null) {
                $this->assertUniqueCitizenId($member->cooperative_id, $citizenId, $member->id);
            }
            $updates['identity_information'] = $mergedIdentity;
        }
        if ($dto->memberType !== null) {
            $updates['member_type'] = $dto->memberType;
        }
        if ($dto->userId !== null) {
            if ($dto->userId !== '') {
                $this->assertUserBelongsToCooperative($member->cooperative_id, $dto->userId);
            }
            $updates['user_id'] = $dto->userId;
        }
        if ($dto->admissionDate !== null) {
            $updates['admission_date'] = $dto->admissionDate;
        }
        if ($dto->creditLimit !== null) {
            $updates['credit_limit'] = $dto->creditLimit;
        }
        if ($dto->committedCapital !== null) {
            $updates['committed_capital'] = $dto->committedCapital;
            if ((float) $dto->committedCapital > 0 && empty($member->commitment_deadline)) {
                $baseDate = $dto->admissionDate ?: ($member->admission_date?->toDateString() ?? now()->toDateString());
                $updates['commitment_deadline'] = Carbon::parse($baseDate)->addMonths(6)->toDateString();
            }
        }

        if (!empty($updates)) {
            $member->update($updates);

            $this->auditService->log(
                action: 'MEMBER_UPDATED',
                entityType: 'Member',
                entityId: $member->id,
                before: $before,
                after: $member->toArray(),
                cooperativeId: $member->cooperative_id
            );
        }

        return $member->fresh(['cooperative', 'user']);
    }

    private function assertUserBelongsToCooperative(string $cooperativeId, string $userId): void
    {
        $user = UserModel::find($userId);
        if (!$user) {
            throw new DomainException('Tài khoản người dùng liên kết không tồn tại trong hệ thống', 'USER_NOT_FOUND', null, 404);
        }
        if ($user->cooperative_id !== $cooperativeId) {
            throw new DomainException('Tài khoản người dùng liên kết không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }
    }

    private function extractCitizenId(?array $identityInfo): ?string
    {
        if (!is_array($identityInfo)) {
            return null;
        }

        $raw = $identityInfo['citizen_id'] ?? $identityInfo['id_card_number'] ?? $identityInfo['cccd'] ?? $identityInfo['id_number'] ?? null;
        $trimmed = is_string($raw) ? trim($raw) : (is_numeric($raw) ? (string) $raw : '');

        return $trimmed !== '' ? $trimmed : null;
    }

    private function assertUniqueCitizenId(string $cooperativeId, string $citizenId, ?string $ignoreMemberId = null): void
    {
        $members = MemberModel::where('cooperative_id', $cooperativeId)
            ->when($ignoreMemberId, fn ($q) => $q->where('id', '!=', $ignoreMemberId))
            ->get(['id', 'member_code', 'identity_information']);

        foreach ($members as $existing) {
            $existingId = $this->extractCitizenId($existing->identity_information);
            if ($existingId !== null && strcasecmp($existingId, $citizenId) === 0) {
                throw new DomainException(
                    "Số CCCD/CMND [{$citizenId}] đã được đăng ký cho xã viên [{$existing->member_code}] trong Hợp tác xã!",
                    'DUPLICATE_CITIZEN_ID',
                    null,
                    409
                );
            }
        }
    }

    public function assertCanTerminateMember(MemberModel $member): void
    {
        // 1. Kiểm tra dư nợ vật tư hoặc công nợ tài chính
        $outstandingDebt = (float) ReceivablePayableModel::where(function ($q) use ($member) {
            $q->where('counterparty_id', $member->id)
                ->orWhere('member_id', $member->id);
        })
            ->where('debt_type', 'RECEIVABLE')
            ->where('outstanding_amount', '>', 0)
            ->whereNotIn('status', ['PAID', 'SETTLED', 'CANCELLED'])
            ->sum('outstanding_amount');

        if ($outstandingDebt > 0) {
            $formattedDebt = number_format($outstandingDebt, 0, ',', '.');
            throw new DomainException(
                "Không thể chấm dứt tư cách xã viên [{$member->member_code}] đang còn dư nợ vật tư chưa thanh toán: {$formattedDebt} VNĐ. Vui lòng đối soát và thu hồi nợ trước khi chấm dứt!",
                'ERR_MEMBER_HAS_OUTSTANDING_DEBT',
                null,
                422
            );
        }

        // 2. Kiểm tra nông cụ, máy móc HTX giao mượn chưa thu hồi
        $unreturnedToolsCount = MemberToolTrackingModel::where('member_id', $member->id)
            ->where('status', 'IN_USE')
            ->count();

        if ($unreturnedToolsCount > 0) {
            throw new DomainException(
                "Không thể chấm dứt tư cách xã viên [{$member->member_code}] đang mượn {$unreturnedToolsCount} máy móc/công cụ nông nghiệp của HTX chưa hoàn trả kho!",
                'ERR_MEMBER_HAS_UNRETURNED_TOOLS',
                null,
                422
            );
        }

        // 3. Kiểm tra thửa đất đang trong mùa vụ hoạt động
        $activeSeasonPlotsCount = CropSeasonPlotModel::where('member_id', $member->id)
            ->whereHas('cropSeason', function ($q) {
                $q->whereIn('status', ['ACTIVE', 'PLANNED', 'HARVESTING']);
            })
            ->count();

        if ($activeSeasonPlotsCount > 0) {
            throw new DomainException(
                "Không thể chấm dứt tư cách xã viên [{$member->member_code}] có thửa đất đang trong mùa vụ sản xuất đang diễn ra ({$activeSeasonPlotsCount} vụ)! Vui lòng chuyển giao thửa đất hoặc nghiệm thu mùa vụ trước.",
                'ERR_MEMBER_HAS_ACTIVE_SEASON_PLOTS',
                null,
                422
            );
        }
    }

    public function deleteMember(string $memberId): void
    {
        $member = $this->getMemberById($memberId);
        $this->assertCanTerminateMember($member);
        $before = $member->toArray();

        // Enforce Luật HTX 2023 & Rule 4: Soft-delete retains TERMINATED state and date
        $member->update([
            'status' => 'TERMINATED',
            'termination_date' => $member->termination_date ?: now()->toDateString(),
        ]);

        $member->delete();

        $this->auditService->log(
            action: 'MEMBER_DELETED',
            entityType: 'Member',
            entityId: $member->id,
            before: $before,
            after: $member->toArray(),
            cooperativeId: $member->cooperative_id
        );
    }

    public function approveMember(string $memberId): MemberModel
    {
        $memberModel = $this->getMemberById($memberId);

        $domainEntity = new Member(
            id: $memberModel->id,
            cooperativeId: $memberModel->cooperative_id,
            memberCode: $memberModel->member_code,
            identityInformation: $memberModel->identity_information,
            memberType: $memberModel->member_type,
            status: $memberModel->status,
            userId: $memberModel->user_id,
            admissionDate: $memberModel->admission_date?->toDateString(),
            terminationDate: $memberModel->termination_date?->toDateString()
        );

        $before = $memberModel->toArray();
        $domainEntity->approve();

        $updatePayload = [
            'status' => $domainEntity->status,
        ];
        if ((float) ($memberModel->committed_capital ?? 0) > 0 && empty($memberModel->commitment_deadline)) {
            $updatePayload['commitment_deadline'] = Carbon::parse($memberModel->admission_date ?? now())->addMonths(6)->toDateString();
        }

        $memberModel->update($updatePayload);

        $this->auditService->log(
            action: 'MEMBER_APPROVED',
            entityType: 'Member',
            entityId: $memberModel->id,
            before: $before,
            after: $memberModel->toArray(),
            cooperativeId: $memberModel->cooperative_id
        );

        return $memberModel->fresh(['cooperative', 'user']);
    }

    public function transitionStatus(string $memberId, string $targetStatus, ?string $reason = null): MemberModel
    {
        $memberModel = $this->getMemberById($memberId);

        if (in_array($targetStatus, ['TERMINATED', 'LEAVING', 'PENDING_TERMINATION'], true)) {
            $this->assertCanTerminateMember($memberModel);
        }

        $domainEntity = new Member(
            id: $memberModel->id,
            cooperativeId: $memberModel->cooperative_id,
            memberCode: $memberModel->member_code,
            identityInformation: $memberModel->identity_information,
            memberType: $memberModel->member_type,
            status: $memberModel->status,
            userId: $memberModel->user_id,
            admissionDate: $memberModel->admission_date?->toDateString(),
            terminationDate: $memberModel->termination_date?->toDateString()
        );

        $before = $memberModel->toArray();
        $domainEntity->transitionTo($targetStatus);

        $updates = [
            'status' => $domainEntity->status,
        ];
        if ($domainEntity->terminationDate !== null) {
            $updates['termination_date'] = $domainEntity->terminationDate;
        }

        $memberModel->update($updates);

        $this->auditService->log(
            action: 'MEMBER_STATUS_CHANGED',
            entityType: 'Member',
            entityId: $memberModel->id,
            before: $before,
            after: array_merge($memberModel->toArray(), ['reason' => $reason]),
            cooperativeId: $memberModel->cooperative_id
        );

        return $memberModel->fresh(['cooperative', 'user']);
    }

    public function calculateSuggestedCreditLimit(string $memberId): array
    {
        $member = $this->getMemberById($memberId);

        // Active plot assignments
        $assignedPlots = MemberPlotAssignmentModel::with('plot')
            ->where('member_id', $member->id)
            ->where(function ($q) {
                $q->whereNull('status')->orWhere('status', 'ACTIVE');
            })
            ->get();

        $totalPlotAreaHa = (float) $assignedPlots->sum(fn ($a) => (float) ($a->plot?->area ?? 0));

        // Land contributions
        $landContributions = LandContributionModel::whereHas('contribution', function ($q) use ($member) {
            $q->where('member_id', $member->id);
        })->get();

        $contributedAreaHa = (float) $landContributions->sum(fn ($l) => (float) ($l->land_area_sqm / 10000));

        // Total active cultivated / contributed area
        $totalAreaHa = max($totalPlotAreaHa, $contributedAreaHa);

        // HTX Credit Policy: 15,000,000 VND / hectare
        $ratePerHa = 15000000.0;
        $suggestedLimit = round($totalAreaHa * $ratePerHa, 2);

        return [
            'member_id' => $member->id,
            'member_code' => $member->member_code,
            'current_credit_limit' => (float) $member->credit_limit,
            'total_area_ha' => round($totalAreaHa, 4),
            'plot_area_ha' => round($totalPlotAreaHa, 4),
            'contributed_land_ha' => round($contributedAreaHa, 4),
            'rate_per_ha' => $ratePerHa,
            'suggested_credit_limit' => $suggestedLimit,
            'can_override' => true,
        ];
    }
}
