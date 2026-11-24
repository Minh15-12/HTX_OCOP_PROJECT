<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LotTransformationModel extends Model
{
    use HasUuids;

    protected $table = 'lot_transformations';

    protected $fillable = [
        'parent_lot_id',
        'child_lot_id',
        'allocated_quantity',
        'notes',
    ];

    protected $casts = [
        'allocated_quantity' => 'decimal:4',
    ];

    public function parentLot(): BelongsTo
    {
        return $this->belongsTo(LotModel::class, 'parent_lot_id');
    }

    public function childLot(): BelongsTo
    {
        return $this->belongsTo(LotModel::class, 'child_lot_id');
    }
}
