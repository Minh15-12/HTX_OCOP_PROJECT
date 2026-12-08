<?php

namespace Modules\Inventory\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class StockIssueModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'stock_issues';

    protected $fillable = [
        'cooperative_id',
        'warehouse_id',
        'issue_number',
        'issue_date',
        'member_id',
        'crop_season_id',
        'is_credit',
        'issue_type',
        'fund_channel',
        'purpose',
        'status',
        'packaging_returned_status',
        'empty_bottles_expected',
        'empty_bottles_returned',
        'packaging_proof_url',
        'packaging_returned_at',
        'packaging_returned_by',
        'total_amount',
        'created_by',
        'approved_by',
    ];

    protected $casts = [
        'issue_date' => 'date:Y-m-d',
        'total_amount' => 'decimal:2',
        'is_credit' => 'boolean',
        'empty_bottles_expected' => 'integer',
        'empty_bottles_returned' => 'integer',
        'packaging_returned_at' => 'datetime',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(WarehouseModel::class, 'warehouse_id');
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(MemberModel::class, 'member_id');
    }

    public function cropSeason(): BelongsTo
    {
        return $this->belongsTo(CropSeasonModel::class, 'crop_season_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'created_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'approved_by');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(StockIssueLineModel::class, 'stock_issue_id');
    }
}
