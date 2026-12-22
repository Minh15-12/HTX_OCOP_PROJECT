<?php

namespace Modules\Ocop\Criteria\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CriteriaVersionModel extends Model
{
    protected $table = 'criteria_versions';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'framework_id',
        'version_code',
        'name',
        'effective_from',
        'effective_to',
        'source_reference',
        'product_group_code',
        'star_thresholds',
        'evidence_checklist_schema',
        'custom_fields_schema',
        'status',
    ];

    protected $casts = [
        'source_reference' => 'array',
        'star_thresholds' => 'array',
        'evidence_checklist_schema' => 'array',
        'custom_fields_schema' => 'array',
        'effective_from' => 'date',
        'effective_to' => 'date',
    ];

    public function framework(): BelongsTo
    {
        return $this->belongsTo(CriteriaFrameworkModel::class, 'framework_id');
    }

    public function groups(): HasMany
    {
        return $this->hasMany(CriteriaGroupModel::class, 'criteria_version_id')->orderBy('display_order');
    }

    public function scoringRules(): HasMany
    {
        return $this->hasMany(ScoringRuleModel::class, 'criteria_version_id');
    }

    public function mandatoryConditions(): HasMany
    {
        return $this->hasMany(MandatoryConditionModel::class, 'criteria_version_id');
    }

    public function documentTemplates(): HasMany
    {
        return $this->hasMany(DocumentTemplateModel::class, 'criteria_version_id');
    }
}
