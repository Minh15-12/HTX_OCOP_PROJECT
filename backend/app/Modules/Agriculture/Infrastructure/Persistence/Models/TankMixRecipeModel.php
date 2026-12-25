<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class TankMixRecipeModel extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    protected $table = 'tank_mix_recipes';

    protected $fillable = [
        'id',
        'cooperative_id',
        'recipe_code',
        'name',
        'target_pest',
        'crop_name',
        'tank_capacity_liters',
        'items',
        'overall_severity',
        'max_phi_days',
        'catalog_version_code',
        'notes',
        'status',
        'created_by',
        'updated_by',
    ];

    protected $casts = [
        'tank_capacity_liters' => 'float',
        'items' => 'array',
        'max_phi_days' => 'integer',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'updated_by');
    }
}
