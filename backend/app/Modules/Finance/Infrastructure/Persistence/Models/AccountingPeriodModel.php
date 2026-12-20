<?php

namespace Modules\Finance\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class AccountingPeriodModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'accounting_periods';

    protected $fillable = [
        'cooperative_id',
        'period_code',
        'start_date',
        'end_date',
        'status',
        'closed_by',
        'closed_at',
        'snapshot_hash',
        'reopened_by',
        'reopened_at',
        'reopen_reason',
        'closing_journal_entry_id',
        'archive_disk',
        'archive_path',
        'archive_hash',
        'archived_at',
    ];

    protected $casts = [
        'start_date' => 'date:Y-m-d',
        'end_date' => 'date:Y-m-d',
        'closed_at' => 'datetime',
        'reopened_at' => 'datetime',
        'archived_at' => 'datetime',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function closer(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'closed_by');
    }

    public function reopener(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'reopened_by');
    }

    public function balances(): HasMany
    {
        return $this->hasMany(AccountingPeriodBalanceModel::class, 'accounting_period_id');
    }
}
