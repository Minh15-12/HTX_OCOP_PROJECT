<?php

namespace Modules\Finance\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ChartOfAccountModel extends Model
{
    use HasUuids;

    protected $table = 'chart_of_accounts';

    protected $fillable = [
        'cooperative_id',
        'account_code',
        'account_name',
        'account_type',
        'normal_balance',
        'is_off_balance',
        'track_member',
        'track_internal_external',
        'is_active',
    ];

    protected $casts = [
        'is_off_balance' => 'boolean',
        'track_member' => 'boolean',
        'track_internal_external' => 'boolean',
        'is_active' => 'boolean',
    ];
}
