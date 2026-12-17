<?php

namespace Modules\Agriculture\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Modules\Cooperative\Application\Services\TenantContext;

class CropController extends BaseController
{
    public function __construct(private readonly TenantContext $tenantContext) {}

    public function index(Request $request): JsonResponse
    {
        $query = DB::table('crops');

        if ($request->filled('category') && $request->input('category') !== 'ALL') {
            $query->where('category', $request->input('category'));
        }

        if ($request->filled('status') && $request->input('status') !== 'ALL') {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('search')) {
            $search = '%'.trim($request->input('search')).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('crop_code', $likeOp, $search)
                    ->orWhere('name', $likeOp, $search)
                    ->orWhere('scientific_name', $likeOp, $search)
                    ->orWhere('category', $likeOp, $search);
            });
        }

        $crops = $query->orderBy('name')->get();

        // Chỉ đếm số mùa vụ trong phạm vi HTX đã xác thực; tuyệt đối không lộ số liệu mùa vụ liên HTX ra công khai
        $resolvedCoopId = $this->resolveCooperativeIdForCatalog($request);
        if ($resolvedCoopId !== null) {
            $tenantSeasons = DB::table('crop_seasons')
                ->join('production_units', 'crop_seasons.production_unit_id', '=', 'production_units.id')
                ->where('production_units.cooperative_id', $resolvedCoopId)
                ->select('crop_seasons.crop', 'crop_seasons.id', 'crop_seasons.name', 'crop_seasons.status', 'crop_seasons.start_date', 'crop_seasons.expected_end_date')
                ->get();
        } else {
            $tenantSeasons = collect();
        }

        $cropsWithMeta = $crops->map(function ($crop) use ($tenantSeasons) {
            $matched = $tenantSeasons->filter(function ($s) use ($crop) {
                if (!$s->crop) {
                    return false;
                }

                return stripos($s->crop, $crop->name) !== false || stripos($crop->name, $s->crop) !== false;
            });
            $crop->seasons_count = $matched->count();

            return $crop;
        });

        return ApiResponse::success(
            data: $cropsWithMeta,
            message: 'Lấy danh mục giống cây trồng thành công'
        );
    }

    public function show(string $id): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem chi tiết giống cây trồng', status: 403);
        }

        $crop = DB::table('crops')->where('id', $id)->first();
        if (!$crop) {
            return ApiResponse::error('CROP_NOT_FOUND', 'Không tìm thấy thông tin giống cây trồng', status: 404);
        }

        $seasonQuery = DB::table('crop_seasons')
            ->join('production_units', 'crop_seasons.production_unit_id', '=', 'production_units.id')
            ->select(
                'crop_seasons.id',
                'crop_seasons.name',
                'crop_seasons.crop',
                'crop_seasons.status',
                'crop_seasons.start_date',
                'crop_seasons.expected_end_date',
                'production_units.unit_code',
                'production_units.name as unit_name'
            );

        if ($this->tenantContext->hasTenant()) {
            $seasonQuery->where('production_units.cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $relatedSeasons = $seasonQuery->orderByDesc('crop_seasons.start_date')->get()->filter(function ($s) use ($crop) {
            if (!$s->crop) {
                return false;
            }

            return stripos($s->crop, $crop->name) !== false || stripos($crop->name, $s->crop) !== false;
        })->values();

        $crop->seasons_count = $relatedSeasons->count();
        $crop->related_seasons = $relatedSeasons;

        return ApiResponse::success(data: $crop, message: 'Lấy chi tiết giống cây trồng thành công');
    }

    public function store(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thêm giống cây trồng', status: 403);
        }

        $validated = $request->validate([
            'crop_code' => 'required|string|max:50|unique:crops,crop_code',
            'name' => 'required|string|max:255',
            'scientific_name' => 'nullable|string|max:255',
            'category' => 'required|string|max:100',
            'description' => 'nullable|string',
            'growth_duration_days' => 'nullable|integer|min:1|max:3650',
            'days_to_first_harvest' => 'nullable|integer|min:1|max:3650',
            'standard_yield_ton_ha' => 'nullable|numeric|min:0|max:1000',
            'planting_density_per_sqm' => 'nullable|numeric|min:0|max:1000',
            'default_phi_days' => 'nullable|integer|min:0|max:365',
            'quality_standard' => 'nullable|string|max:255',
            'origin' => 'nullable|string|max:255',
            'status' => 'nullable|in:ACTIVE,INACTIVE',
        ]);

        $growthDays = (int) ($validated['growth_duration_days'] ?? 120);
        $firstHarvestDays = (int) ($validated['days_to_first_harvest'] ?? 75);
        if ($firstHarvestDays > $growthDays) {
            return ApiResponse::error(
                'INVALID_CROP_DURATION',
                'Số ngày thu bói không thể lớn hơn tổng chu kỳ sinh trưởng',
                status: 422
            );
        }

        $id = (string) Str::uuid();
        $now = now();

        DB::table('crops')->insert([
            'id' => $id,
            'crop_code' => $validated['crop_code'],
            'name' => $validated['name'],
            'scientific_name' => $validated['scientific_name'] ?? null,
            'category' => $validated['category'],
            'description' => $validated['description'] ?? null,
            'growth_duration_days' => $growthDays,
            'days_to_first_harvest' => $firstHarvestDays,
            'standard_yield_ton_ha' => $validated['standard_yield_ton_ha'] ?? 70,
            'planting_density_per_sqm' => $validated['planting_density_per_sqm'] ?? null,
            'default_phi_days' => $validated['default_phi_days'] ?? 7,
            'quality_standard' => $validated['quality_standard'] ?? null,
            'origin' => $validated['origin'] ?? null,
            'status' => $validated['status'] ?? 'ACTIVE',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $created = DB::table('crops')->where('id', $id)->first();
        $created->seasons_count = 0;

        return ApiResponse::success(data: $created, message: 'Tạo mới giống cây trồng thành công', status: 201);
    }

    public function update(string $id, Request $request): JsonResponse
    {
        $user = auth()->user();
        if (!Gate::allows('AGRICULTURE.UPDATE') || !$this->isGlobalCatalogAdmin($user)) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Chỉ Quản trị viên hệ thống hoặc Quản trị danh mục chuẩn mới có quyền sửa danh mục giống cây trồng dùng chung',
                status: 403
            );
        }

        $crop = DB::table('crops')->where('id', $id)->first();
        if (!$crop) {
            return ApiResponse::error('CROP_NOT_FOUND', 'Không tìm thấy thông tin giống cây trồng', status: 404);
        }

        $validated = $request->validate([
            'crop_code' => 'sometimes|string|max:50|unique:crops,crop_code,'.$id,
            'name' => 'sometimes|string|max:255',
            'scientific_name' => 'nullable|string|max:255',
            'category' => 'sometimes|string|max:100',
            'description' => 'nullable|string',
            'growth_duration_days' => 'nullable|integer|min:1|max:3650',
            'days_to_first_harvest' => 'nullable|integer|min:1|max:3650',
            'standard_yield_ton_ha' => 'nullable|numeric|min:0|max:1000',
            'planting_density_per_sqm' => 'nullable|numeric|min:0|max:1000',
            'default_phi_days' => 'nullable|integer|min:0|max:365',
            'quality_standard' => 'nullable|string|max:255',
            'origin' => 'nullable|string|max:255',
            'status' => 'nullable|in:ACTIVE,INACTIVE',
        ]);

        $nextGrowth = (int) ($validated['growth_duration_days'] ?? ($crop->growth_duration_days ?? 120));
        $nextFirstHarvest = (int) ($validated['days_to_first_harvest'] ?? ($crop->days_to_first_harvest ?? 75));
        if ($nextFirstHarvest > $nextGrowth) {
            return ApiResponse::error(
                'INVALID_CROP_DURATION',
                'Số ngày thu bói không thể lớn hơn tổng chu kỳ sinh trưởng',
                status: 422
            );
        }

        DB::table('crops')->where('id', $id)->update([
            'crop_code' => $validated['crop_code'] ?? $crop->crop_code,
            'name' => $validated['name'] ?? $crop->name,
            'scientific_name' => array_key_exists('scientific_name', $validated) ? $validated['scientific_name'] : $crop->scientific_name,
            'category' => $validated['category'] ?? $crop->category,
            'description' => array_key_exists('description', $validated) ? $validated['description'] : $crop->description,
            'growth_duration_days' => $nextGrowth,
            'days_to_first_harvest' => $nextFirstHarvest,
            'standard_yield_ton_ha' => $validated['standard_yield_ton_ha'] ?? ($crop->standard_yield_ton_ha ?? 70),
            'planting_density_per_sqm' => array_key_exists('planting_density_per_sqm', $validated) ? $validated['planting_density_per_sqm'] : ($crop->planting_density_per_sqm ?? null),
            'default_phi_days' => $validated['default_phi_days'] ?? ($crop->default_phi_days ?? 7),
            'quality_standard' => array_key_exists('quality_standard', $validated) ? $validated['quality_standard'] : ($crop->quality_standard ?? null),
            'origin' => array_key_exists('origin', $validated) ? $validated['origin'] : ($crop->origin ?? null),
            'status' => $validated['status'] ?? ($crop->status ?? 'ACTIVE'),
            'updated_at' => now(),
        ]);

        $updated = DB::table('crops')->where('id', $id)->first();

        return ApiResponse::success(data: $updated, message: 'Cập nhật giống cây trồng thành công');
    }

    public function destroy(string $id): JsonResponse
    {
        $user = auth()->user();
        if (!Gate::allows('AGRICULTURE.DELETE') || !$this->isGlobalCatalogAdmin($user)) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Chỉ Quản trị viên hệ thống hoặc Quản trị danh mục chuẩn mới có quyền xóa danh mục giống cây trồng dùng chung',
                status: 403
            );
        }

        $crop = DB::table('crops')->where('id', $id)->first();
        if (!$crop) {
            return ApiResponse::error('CROP_NOT_FOUND', 'Không tìm thấy thông tin giống cây trồng', status: 404);
        }

        $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
        $inUse = DB::table('crop_seasons')
            ->where('crop', $likeOp, '%'.$crop->name.'%')
            ->exists();

        if ($inUse) {
            return ApiResponse::error(
                'CROP_IN_USE',
                'Không thể xóa giống cây trồng đang được sử dụng trong các mùa vụ. Vui lòng chuyển sang trạng thái INACTIVE.',
                status: 409
            );
        }

        DB::table('crops')->where('id', $id)->delete();

        return ApiResponse::success(data: null, message: 'Đã xóa giống cây trồng thành công');
    }

    private function resolveCooperativeIdForCatalog(Request $request): ?string
    {
        if ($this->tenantContext->hasTenant()) {
            return $this->tenantContext->getCooperativeId();
        }

        $authUser = $request->user('sanctum');
        if (!$authUser || ($authUser->status ?? null) !== 'ACTIVE') {
            return null;
        }

        if (!empty($authUser->cooperative_id)) {
            return (string) $authUser->cooperative_id;
        }

        $isGlobalViewer = $authUser->hasRole('SYSTEM_ADMIN')
            || $authUser->hasRole('CRITERIA_ADMIN')
            || $authUser->hasRole('AUTHORITY')
            || $authUser->hasRole('AUDITOR');

        if ($isGlobalViewer) {
            $headerCoop = trim((string) ($request->header('X-Cooperative-ID') ?: $request->header('X-Cooperative-Id') ?: ''));
            if ($headerCoop !== '' && Str::isUuid($headerCoop)) {
                return $headerCoop;
            }
        }

        return null;
    }

    private function isGlobalCatalogAdmin($user): bool
    {
        if (!$user) {
            return false;
        }

        return $user->hasRole('SYSTEM_ADMIN') || $user->hasRole('CRITERIA_ADMIN');
    }
}
