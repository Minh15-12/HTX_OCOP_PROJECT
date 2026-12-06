<?php

namespace Modules\Finance\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class JournalEntryModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'journal_entries';

    protected $fillable = [
        'cooperative_id',
        'fiscal_period_id',
        'entry_number',
        'posting_date',
        'source_type',
        'source_id',
        'description',
        'status',
        'created_by',
        'posted_by',
    ];

    protected $casts = [
        'posting_date' => 'date:Y-m-d',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(AccountingPeriodModel::class, 'fiscal_period_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(JournalLineModel::class, 'journal_entry_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'created_by');
    }

    public function poster(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'posted_by');
    }
}
