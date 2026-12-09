<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Cooperative\Application\Traits\BelongsToTenant;

class FarmingLogAttachmentModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'farming_log_attachments';

    protected $fillable = [
        'id',
        'cooperative_id',
        'farming_log_id',
        'storage_disk',
        'storage_path',
        'sha256_hash',
        'mime_type',
        'file_size_bytes',
        'attachment_role',
        'is_duplicate_hash',
        'duplicate_of_log_id',
    ];

    protected $casts = [
        'file_size_bytes' => 'integer',
        'is_duplicate_hash' => 'boolean',
    ];

    public function farmingLog(): BelongsTo
    {
        return $this->belongsTo(FarmingLogModel::class, 'farming_log_id');
    }

    public function duplicateOfLog(): BelongsTo
    {
        return $this->belongsTo(FarmingLogModel::class, 'duplicate_of_log_id');
    }
}
