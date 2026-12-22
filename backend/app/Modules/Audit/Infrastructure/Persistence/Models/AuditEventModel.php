<?php

namespace Modules\Audit\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class AuditEventModel extends Model
{
    use HasUuids;

    protected $table = 'audit_events';

    public $timestamps = false;

    protected $fillable = [
        'actor_id',
        'action',
        'entity_type',
        'entity_id',
        'before_reference',
        'after_reference',
        'cooperative_id',
        'ip_address',
        'request_id',
        'prev_hash',
        'current_hash',
        'created_at',
    ];

    public function newUniqueId(): string
    {
        return (string) Str::uuid7();
    }

    protected $casts = [
        'before_reference' => 'array',
        'after_reference' => 'array',
        'created_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        // Read-only tenant global scope: NEVER mutate cooperative_id during creating,
        // because AuditService hashes cooperative_id BEFORE persisting into the SHA-256 chain.
        static::addGlobalScope('tenant', function (Builder $builder): void {
            if (!app()->bound(TenantContext::class)) {
                return;
            }

            $tenantContext = app(TenantContext::class);
            if ($tenantContext->hasTenant()) {
                $table = $builder->getModel()->getTable();
                $builder->where("{$table}.cooperative_id", $tenantContext->getCooperativeId());
            }
        });
    }

    public function scopeWithoutTenantScope(Builder $query): Builder
    {
        return $query->withoutGlobalScope('tenant');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'actor_id');
    }

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }
}
