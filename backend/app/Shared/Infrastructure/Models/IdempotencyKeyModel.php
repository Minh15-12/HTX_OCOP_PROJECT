<?php

namespace App\Shared\Infrastructure\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class IdempotencyKeyModel extends Model
{
    use HasUuids;

    protected $table = 'idempotency_keys';

    protected $fillable = [
        'id',
        'scope_key',
        'idempotency_key',
        'cooperative_id',
        'user_id',
        'request_method',
        'request_path',
        'request_hash',
        'response_code',
        'response_body',
        'expires_at',
    ];

    protected $casts = [
        'response_body' => 'array',
        'expires_at' => 'datetime',
    ];
}
