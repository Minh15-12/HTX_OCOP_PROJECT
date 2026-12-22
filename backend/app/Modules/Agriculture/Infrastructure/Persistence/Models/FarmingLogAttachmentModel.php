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
        'dhash_64',
        'exif_captured_at',
        'mime_type',
        'file_size_bytes',
        'attachment_role',
        'is_duplicate_hash',
        'is_near_duplicate_phash',
        'phash_hamming_distance',
        'duplicate_of_log_id',
    ];

    protected $casts = [
        'file_size_bytes' => 'integer',
        'is_duplicate_hash' => 'boolean',
        'is_near_duplicate_phash' => 'boolean',
        'phash_hamming_distance' => 'integer',
        'exif_captured_at' => 'datetime',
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
