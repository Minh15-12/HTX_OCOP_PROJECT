<?php

namespace Modules\Ocop\Dossier\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Domain\Entities\OcopApplication;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\FinalDecisionModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;

class OcopApplicationModel extends Model
{
    use BelongsToTenant;

    protected $table = 'ocop_applications';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'cooperative_id',
        'product_id',
        'criteria_version_id',
        'application_number',
        'application_type',
        'status',
        'target_star',
        'eval_year',
        'eval_batch',
        'eval_level',
        'submission_deadline',
        'revision_deadline',
        'commune_confirmation_status',
        'commune_confirmed_at',
        'commune_evidence_id',
        'subject_snapshot',
        'product_snapshot',
        'raw_material_info',
        'checklist_state',
        'extra_fields',
        'submitted_at',
        'submitted_by',
        'completed_at',
    ];

    protected $casts = [
        'target_star' => 'integer',
        'eval_year' => 'integer',
        'submission_deadline' => 'date:Y-m-d',
        'revision_deadline' => 'date:Y-m-d',
        'commune_confirmed_at' => 'datetime',
        'subject_snapshot' => 'array',
        'product_snapshot' => 'array',
        'raw_material_info' => 'array',
        'checklist_state' => 'array',
        'extra_fields' => 'array',
        'submitted_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(ProductModel::class, 'product_id');
    }

    public function criteriaVersion(): BelongsTo
    {
        return $this->belongsTo(CriteriaVersionModel::class, 'criteria_version_id');
    }

    public function selfAssessments(): HasMany
    {
        return $this->hasMany(SelfAssessmentModel::class, 'application_id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(ApplicationReviewModel::class, 'application_id');
    }

    public function evidences(): HasMany
    {
        return $this->hasMany(EvidenceModel::class, 'application_id');
    }

    public function finalDecision(): HasOne
    {
        return $this->hasOne(FinalDecisionModel::class, 'application_id');
    }

    public function toDomainEntity(): OcopApplication
    {
        return new OcopApplication(
            id: $this->id,
            cooperativeId: $this->cooperative_id,
            productId: $this->product_id,
            criteriaVersionId: $this->criteria_version_id,
            applicationNumber: $this->application_number,
            applicationType: $this->application_type ?? 'NEW',
            status: $this->status ?? 'DRAFT',
            submittedAt: $this->submitted_at?->toIso8601String(),
            completedAt: $this->completed_at?->toIso8601String()
        );
    }
}
