<?php

namespace Modules\Finance\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class JournalLineModel extends Model
{
    use HasUuids;

    protected $table = 'journal_lines';

    protected $fillable = [
        'journal_entry_id',
        'account_code',
        'debit_amount',
        'credit_amount',
        'member_id',
        'partner_scope',
        'material_id',
    ];

    protected $casts = [
        'debit_amount' => 'decimal:2',
        'credit_amount' => 'decimal:2',
    ];

    public function entry(): BelongsTo
    {
        return $this->belongsTo(JournalEntryModel::class, 'journal_entry_id');
    }
}
