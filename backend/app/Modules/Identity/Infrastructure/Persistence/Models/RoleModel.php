<?php

namespace Modules\Identity\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class RoleModel extends Model
{
    use HasUuids;

    protected $table = 'roles';

    /**
     * Platform-wide oversight and independent OCOP council roles that must only
     * be assigned or managed by SYSTEM_ADMIN (prevents tenant privilege escalation
     * and preserves OCOP Separation of Duties).
     */
    public const PRIVILEGED_GLOBAL_OR_COUNCIL_ROLES = [
        'SYSTEM_ADMIN',
        'CRITERIA_ADMIN',
        'AUTHORITY',
        'AUDITOR',
        'CHAIRMAN',
        'COUNCIL_CHAIR',
        'COUNCIL_SECRETARY',
        'COUNCIL_MEMBER',
        'EVALUATOR',
        'RECEIVING_REVIEWER',
        'EVIDENCE_REVIEWER',
    ];

    /**
     * Business-decision / financial-approval abilities permanently denied to
     * SYSTEM_ADMIN under Separation of Duties (15_AUTHORIZATION_MATRIX.md §24).
     */
    public const SYSTEM_ADMIN_FORBIDDEN_BUSINESS_PERMISSIONS = [
        'OCOP_DECISION.APPROVE',
        'OCOP_EVALUATION.SCORE',
        'OCOP_EVALUATION.LOCK',
        'FINANCE.TRANSACTION.APPROVE',
        'STOCK.APPROVE',
    ];

    protected $fillable = [
        'code',
        'name',
        'description',
    ];

    public function permissions(): BelongsToMany
    {
        return $this->belongsToMany(
            PermissionModel::class,
            'role_permissions',
            'role_id',
            'permission_id'
        );
    }
}
