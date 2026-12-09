<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;

class PesticideActiveIngredientModel extends Model
{
    use HasUuids;

    protected $table = 'pesticide_active_ingredients';

    protected $fillable = [
        'id',
        'catalog_version_id',
        'cooperative_id',
        'canonical_name',
        'normalized_name',
        'aliases',
        'regulatory_status',
        'category',
        'resistance_group',
        'formulation',
        'compatibility_tags',
        'default_phi_days',
        'recommended_dose_min',
        'recommended_dose_max',
        'dose_unit',
        'mrl_limits',
        'crop_scopes',
        'safety_notes',
        'is_active',
    ];

    protected $casts = [
        'aliases' => 'array',
        'compatibility_tags' => 'array',
        'mrl_limits' => 'array',
        'crop_scopes' => 'array',
        'default_phi_days' => 'integer',
        'recommended_dose_min' => 'decimal:4',
        'recommended_dose_max' => 'decimal:4',
        'is_active' => 'boolean',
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

    public function catalogVersion(): BelongsTo
    {
        return $this->belongsTo(PesticideCatalogVersionModel::class, 'catalog_version_id');
    }

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }
}
