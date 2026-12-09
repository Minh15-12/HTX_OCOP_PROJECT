<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

class FarmingLogItemModel extends Model
{
    use HasUuids;

    protected $table = 'farming_log_items';

    protected $fillable = [
        'id',
        'farming_log_id',
        'material_id',
        'ingredient_id',
        'material_name',
        'item_type',
        'active_ingredient',
        'resistance_group',
        'compatibility_tags_snapshot',
        'quantity_applied',
        'dose_per_tank',
        'tank_capacity_liters',
        'tank_count',
        'unit',
        'phi_days',
        'is_external_purchase',
        'is_unknown_material',
        'material_lot_number',
        'material_export_slip_code',
    ];

    protected $casts = [
        'quantity_applied' => 'decimal:4',
        'dose_per_tank' => 'decimal:4',
        'tank_capacity_liters' => 'decimal:2',
        'tank_count' => 'decimal:2',
        'phi_days' => 'integer',
        'is_external_purchase' => 'boolean',
        'is_unknown_material' => 'boolean',
        'compatibility_tags_snapshot' => 'array',
    ];

    public function farmingLog(): BelongsTo
    {
        return $this->belongsTo(FarmingLogModel::class, 'farming_log_id');
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(MaterialModel::class, 'material_id');
    }

    public function ingredient(): BelongsTo
    {
        return $this->belongsTo(PesticideActiveIngredientModel::class, 'ingredient_id');
    }
}
