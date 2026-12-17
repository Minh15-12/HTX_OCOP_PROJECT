<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class FarmingLogAmendmentModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'farming_log_amendments';

    protected $fillable = [
        'id',
        'cooperative_id',
        'farming_log_id',
        'amendment_type',
        'reason',
        'corrected_fields',
        'phi_impact_detected',
        'triggered_recall_lot_ids',
        'created_by',
        'approved_by',
        'approved_at',
        'hash_sha256',
    ];

    protected $casts = [
        'corrected_fields' => 'array',
        'phi_impact_detected' => 'boolean',
        'triggered_recall_lot_ids' => 'array',
        'approved_at' => 'datetime',
    ];

    public function farmingLog(): BelongsTo
    {
        return $this->belongsTo(FarmingLogModel::class, 'farming_log_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'created_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'approved_by');
    }
}
