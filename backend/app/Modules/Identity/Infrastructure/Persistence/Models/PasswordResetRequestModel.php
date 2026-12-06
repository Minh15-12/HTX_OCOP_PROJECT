<?php

namespace Modules\Identity\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Cooperative\Application\Traits\BelongsToTenant;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;

class PasswordResetRequestModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'password_reset_requests';

    protected $fillable = [
        'user_id',
        'cooperative_id',
        'identifier_input',
        'status',
        'requested_ip',
        'resolved_by',
        'resolved_at',
    ];

    protected $casts = [
        'resolved_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'user_id');
    }

    public function cooperative(): BelongsTo
    {
        return $this->belongsTo(CooperativeModel::class, 'cooperative_id');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'resolved_by');
    }
}
