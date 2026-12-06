<?php

namespace Modules\Cooperative\Application\Traits;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Modules\Cooperative\Application\Services\TenantContext;

trait BelongsToTenant
{
    public static function bootBelongsToTenant(): void
    {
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

        static::creating(function (Model $model): void {
            if (!app()->bound(TenantContext::class)) {
                return;
            }

            $tenantContext = app(TenantContext::class);
            if ($tenantContext->hasTenant() && empty($model->getAttribute('cooperative_id'))) {
                $model->setAttribute('cooperative_id', $tenantContext->getCooperativeId());
            }
        });
    }

    public function scopeWithoutTenantScope(Builder $query): Builder
    {
        return $query->withoutGlobalScope('tenant');
    }
}
