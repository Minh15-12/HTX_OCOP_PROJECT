<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;

class LotModel extends Model
{
    use HasUuids;

    protected $table = 'lots';

    protected $fillable = [
        'lot_code',
        'harvest_id',
        'source_information',
        'quantity',
        'unit',
        'status',
        'gtin',
        'expiry_date',
        'parent_lot_id',
        'transformation_type',
        'tare_loss_kg',
        'recalled_at',
        'recalled_by',
        'recall_reason',
    ];

    protected $casts = [
        'quantity' => 'decimal:4',
        'tare_loss_kg' => 'decimal:2',
        'expiry_date' => 'date:Y-m-d',
        'recalled_at' => 'datetime',
        'source_information' => 'array',
    ];

    public function harvest(): BelongsTo
    {
        return $this->belongsTo(HarvestModel::class, 'harvest_id');
    }

    public function parentLot(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_lot_id');
    }

    public function childLots(): HasMany
    {
        return $this->hasMany(self::class, 'parent_lot_id');
    }

    public function transformationsAsParent(): HasMany
    {
        return $this->hasMany(LotTransformationModel::class, 'parent_lot_id');
    }

    public function transformationsAsChild(): HasMany
    {
        return $this->hasMany(LotTransformationModel::class, 'child_lot_id');
    }

    public function products(): BelongsToMany
    {
        return $this->belongsToMany(ProductModel::class, 'product_lots', 'lot_id', 'product_id')
            ->withPivot('quantity', 'created_at');
    }
}
