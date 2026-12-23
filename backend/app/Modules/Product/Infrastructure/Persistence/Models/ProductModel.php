<?php

namespace Modules\Product\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

class ProductModel extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    protected $table = 'products';

    protected $fillable = [
        'cooperative_id',
        'product_code',
        'product_name',
        'category',
        'product_group_code',
        'specification',
        'brand',
        'puc_code',
        'production_unit_id',
        'production_unit_ids',
        'farm_plot_id',
        'farm_plot_ids',
        'gtin_barcode',
        'standard_applied',
        'product_story',
        'ocop_status',
        'decision_number',
        'decision_date',
        'expiry_date',
        'dossier_id',
        'quality_information',
        'status',
    ];

    protected $casts = [
        'specification' => 'array',
        'quality_information' => 'array',
        'production_unit_ids' => 'array',
        'farm_plot_ids' => 'array',
        'decision_date' => 'date:Y-m-d',
        'expiry_date' => 'date:Y-m-d',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function productionUnit(): BelongsTo
    {
        return $this->belongsTo(ProductionUnitModel::class, 'production_unit_id');
    }

    public function plot(): BelongsTo
    {
        return $this->belongsTo(FarmPlotModel::class, 'farm_plot_id');
    }

    public function dossier(): BelongsTo
    {
        return $this->belongsTo(OcopApplicationModel::class, 'dossier_id');
    }

    public function lots(): BelongsToMany
    {
        return $this->belongsToMany(LotModel::class, 'product_lots', 'product_id', 'lot_id')
            ->withPivot('quantity', 'created_at');
    }
}
