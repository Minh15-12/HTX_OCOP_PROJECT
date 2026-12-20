<?php

namespace Modules\Finance\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;

class ReceivablePayableModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'receivable_payables';

    protected $fillable = [
        'cooperative_id',
        'debt_code',
        'debt_type',
        'counterparty_type',
        'counterparty_id',
        'counterparty_name',
        'member_id',
        'source_transaction_id',
        'crop_season_id',
        'original_amount',
        'outstanding_amount',
        'incurred_date',
        'due_date',
        'status',
        'description',
    ];

    protected $casts = [
        'incurred_date' => 'date:Y-m-d',
        'due_date' => 'date:Y-m-d',
        'original_amount' => 'decimal:2',
        'outstanding_amount' => 'decimal:2',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(MemberModel::class, 'member_id');
    }

    public function cropSeason(): BelongsTo
    {
        return $this->belongsTo(CropSeasonModel::class, 'crop_season_id');
    }

    public function settlements(): HasMany
    {
        return $this->hasMany(DebtSettlementModel::class, 'debt_id');
    }
}
