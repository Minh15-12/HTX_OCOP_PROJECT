<?php

namespace Modules\Finance\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class SurplusDistributionPlanModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'surplus_distribution_plans';

    protected $fillable = [
        'cooperative_id',
        'plan_code',
        'resolution_number',
        'resolution_date',
        'resolution_document_path',
        'resolution_document_name',
        'financial_year',
        'accounting_basis',
        'total_surplus',
        'system_computed_surplus',
        'is_manual_override',
        'adjustment_reason',
        'internal_service_surplus',
        'external_service_surplus',
        'corporate_tax_amount',
        'unallocated_common_fund_amount',
        'reserve_fund_rate',
        'development_fund_rate',
        'development_fund_amount',
        'welfare_fund_rate',
        'welfare_fund_amount',
        'distributable_surplus',
        'capital_weight',
        'service_usage_weight',
        'patronage_distribution_rate',
        'auto_deduct_overdue_debt',
        'source_result_reference',
        'status',
        'created_by',
        'approved_by',
        'rejected_by',
        'rejected_at',
        'rejection_reason',
        'cancelled_by',
        'cancelled_at',
        'cancellation_reason',
        'executed_by',
        'executed_at',
        'executed_fund_channel',
    ];

    protected $casts = [
        'financial_year' => 'integer',
        'resolution_date' => 'date:Y-m-d',
        'total_surplus' => 'decimal:2',
        'system_computed_surplus' => 'decimal:2',
        'is_manual_override' => 'boolean',
        'internal_service_surplus' => 'decimal:2',
        'external_service_surplus' => 'decimal:2',
        'corporate_tax_amount' => 'decimal:2',
        'unallocated_common_fund_amount' => 'decimal:2',
        'reserve_fund_rate' => 'decimal:2',
        'development_fund_rate' => 'decimal:2',
        'development_fund_amount' => 'decimal:2',
        'welfare_fund_rate' => 'decimal:2',
        'welfare_fund_amount' => 'decimal:2',
        'distributable_surplus' => 'decimal:2',
        'capital_weight' => 'decimal:2',
        'service_usage_weight' => 'decimal:2',
        'patronage_distribution_rate' => 'decimal:2',
        'auto_deduct_overdue_debt' => 'boolean',
        'source_result_reference' => 'array',
        'rejected_at' => 'datetime',
        'cancelled_at' => 'datetime',
        'executed_at' => 'datetime',
    ];

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'created_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'approved_by');
    }

    public function rejector(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'rejected_by');
    }

    public function canceller(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'cancelled_by');
    }

    public function executor(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'executed_by');
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(SurplusDistributionAllocationModel::class, 'plan_id');
    }
}
