<?php

namespace Modules\Cooperative\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class MemberModel extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    protected $table = 'members';

    protected $fillable = [
        'cooperative_id',
        'member_code',
        'user_id',
        'identity_information',
        'member_type',
        'is_foreign_investor',
        'committed_capital',
        'commitment_deadline',
        'credit_limit',
        'status',
        'admission_date',
        'termination_date',
    ];

    protected $casts = [
        'identity_information' => 'array',
        'is_foreign_investor' => 'boolean',
        'committed_capital' => 'decimal:2',
        'credit_limit' => 'decimal:2',
        'commitment_deadline' => 'date:Y-m-d',
        'admission_date' => 'date:Y-m-d',
        'termination_date' => 'date:Y-m-d',
    ];

    public function capitalContributions()
    {
        return $this->hasMany(CapitalContributionModel::class, 'member_id');
    }

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'user_id');
    }

    public function getFullNameAttribute(): ?string
    {
        $info = is_array($this->identity_information) ? $this->identity_information : [];

        return $info['full_name'] ?? $info['name'] ?? null;
    }

    public function getIdCardNumberAttribute(): ?string
    {
        $info = is_array($this->identity_information) ? $this->identity_information : [];

        return $info['id_card_number'] ?? $info['cccd'] ?? $info['id_number'] ?? null;
    }

    public function getAddressAttribute(): ?string
    {
        $info = is_array($this->identity_information) ? $this->identity_information : [];

        return $info['address'] ?? $info['permanent_address'] ?? null;
    }
}
