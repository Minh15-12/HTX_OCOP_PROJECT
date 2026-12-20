<?php

namespace Modules\Ocop\Evidence\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

class EvidenceModel extends Model
{
    protected $table = 'evidences';

    protected static function booted(): void
    {
        static::addGlobalScope('tenant', function (Builder $builder): void {
            if (!app()->bound(TenantContext::class)) {
                return;
            }
            $tenantContext = app(TenantContext::class);
            if ($tenantContext->hasTenant()) {
                $tenantId = $tenantContext->getCooperativeId();
                $builder->where(function (Builder $q) use ($tenantId): void {
                    $q->where('evidences.cooperative_id', $tenantId)
                        ->orWhere(function (Builder $sub) use ($tenantId): void {
                            $sub->whereNull('evidences.cooperative_id')
                                ->whereHas('application', fn (Builder $aq) => $aq->withoutGlobalScope('tenant')->where('cooperative_id', $tenantId));
                        });
                });
            }
        });

        static::creating(function (self $model): void {
            if (empty($model->cooperative_id)) {
                if (!empty($model->application_id)) {
                    $model->cooperative_id = OcopApplicationModel::withoutGlobalScope('tenant')
                        ->where('id', $model->application_id)
                        ->value('cooperative_id');
                }
                if (empty($model->cooperative_id) && app()->bound(TenantContext::class)) {
                    $model->cooperative_id = app(TenantContext::class)->getCooperativeId();
                }
            }
        });
    }

    public function scopeWithoutTenantScope(Builder $query): Builder
    {
        return $query->withoutGlobalScope('tenant');
    }

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'cooperative_id',
        'application_id',
        'source_evidence_id',
        'title',
        'evidence_type',
        'semantic_tag',
        'legal_reference',
        'metadata',
        'source_type',
        'status',
        'current_version_id',
        'verified_by',
        'verified_at',
        'valid_from',
        'valid_to',
        'rejection_reason',
        'uploaded_by',
    ];

    protected $casts = [
        'verified_at' => 'datetime',
        'valid_from' => 'date',
        'valid_to' => 'date',
        'metadata' => 'array',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function application(): BelongsTo
    {
        return $this->belongsTo(OcopApplicationModel::class, 'application_id');
    }

    public function sourceEvidence(): BelongsTo
    {
        return $this->belongsTo(self::class, 'source_evidence_id');
    }

    public function reusedCopies(): HasMany
    {
        return $this->hasMany(self::class, 'source_evidence_id');
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'uploaded_by');
    }

    public function versions(): HasMany
    {
        return $this->hasMany(EvidenceVersionModel::class, 'evidence_id')->orderBy('version_number', 'asc');
    }

    public function currentVersion(): BelongsTo
    {
        return $this->belongsTo(EvidenceVersionModel::class, 'current_version_id');
    }

    public function verifiedUser(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'verified_by');
    }

    public function indicators(): BelongsToMany
    {
        return $this->belongsToMany(
            IndicatorModel::class,
            'evidence_links',
            'evidence_id',
            'indicator_id'
        )->withPivot(['relevance', 'note', 'created_by', 'created_at']);
    }

    public function links(): HasMany
    {
        return $this->hasMany(EvidenceLinkModel::class, 'evidence_id');
    }
}
