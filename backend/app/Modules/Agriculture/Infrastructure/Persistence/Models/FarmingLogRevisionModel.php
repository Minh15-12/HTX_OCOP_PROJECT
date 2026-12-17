<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class FarmingLogRevisionModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'farming_log_revisions';

    protected $fillable = [
        'id',
        'cooperative_id',
        'farming_log_id',
        'version_no',
        'snapshot_before',
        'snapshot_after',
        'diff_summary',
        'rejection_reason',
        'correction_reason',
        'corrected_by',
        'prev_hash',
        'hash_sha256',
    ];

    protected $casts = [
        'version_no' => 'integer',
        'snapshot_before' => 'array',
        'snapshot_after' => 'array',
        'diff_summary' => 'array',
    ];

    public function farmingLog(): BelongsTo
    {
        return $this->belongsTo(FarmingLogModel::class, 'farming_log_id');
    }

    public function corrector(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'corrected_by');
    }
}
