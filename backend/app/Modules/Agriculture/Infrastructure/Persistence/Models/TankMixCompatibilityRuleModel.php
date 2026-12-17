<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;

class TankMixCompatibilityRuleModel extends Model
{
    use HasUuids;

    protected $table = 'tank_mix_compatibility_rules';

    protected $fillable = [
        'id',
        'cooperative_id',
        'rule_code',
        'match_type',
        'left_key',
        'right_key',
        'window_days',
        'severity',
        'reason',
        'recommendation',
        'source_reference',
        'is_active',
        'is_system_locked',
    ];

    protected $casts = [
        'window_days' => 'integer',
        'is_active' => 'boolean',
        'is_system_locked' => 'boolean',
    ];

    public function scopeForCooperative(Builder $query, ?string $cooperativeId): Builder
    {
        return $query->where(function (Builder $q) use ($cooperativeId) {
            $q->whereNull('cooperative_id');
            if ($cooperativeId) {
                $q->orWhere('cooperative_id', $cooperativeId);
            }
        });
    }

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }
}
