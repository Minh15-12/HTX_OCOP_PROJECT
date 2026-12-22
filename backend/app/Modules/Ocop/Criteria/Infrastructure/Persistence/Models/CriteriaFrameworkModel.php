<?php

namespace Modules\Ocop\Criteria\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CriteriaFrameworkModel extends Model
{
    protected $table = 'criteria_frameworks';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'code',
        'name',
        'legal_document_number',
        'description',
        'effective_from',
        'effective_to',
        'status',
        'source_reference',
    ];

    protected $casts = [
        'source_reference' => 'array',
        'effective_from' => 'date',
        'effective_to' => 'date',
    ];

    public function versions(): HasMany
    {
        return $this->hasMany(CriteriaVersionModel::class, 'framework_id')
            ->orderBy('product_group_code')
            ->orderBy('version_code');
    }
}
