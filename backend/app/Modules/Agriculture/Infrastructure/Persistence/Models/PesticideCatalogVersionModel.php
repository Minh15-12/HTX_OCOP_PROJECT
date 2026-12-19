<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class PesticideCatalogVersionModel extends Model
{
    use HasUuids;

    protected $table = 'pesticide_catalog_versions';

    protected $fillable = [
        'id',
        'version_code',
        'legal_document_no',
        'name',
        'effective_from',
        'effective_to',
        'status',
        'catalog_hash',
        'source_metadata',
        'published_by',
        'published_at',
    ];

    protected $casts = [
        'effective_from' => 'date:Y-m-d',
        'effective_to' => 'date:Y-m-d',
        'source_metadata' => 'array',
        'published_at' => 'datetime',
    ];

    protected $appends = [
        'source_url',
        'source_document',
    ];

    public function getSourceUrlAttribute(): ?string
    {
        $meta = is_array($this->source_metadata) ? $this->source_metadata : [];
        $url = $meta['source_url'] ?? null;

        return is_string($url) && trim($url) !== '' ? $url : null;
    }

    public function getSourceDocumentAttribute(): ?array
    {
        $meta = is_array($this->source_metadata) ? $this->source_metadata : [];
        $doc = $meta['source_document'] ?? null;
        if (!is_array($doc) || empty($doc['storage_path'])) {
            return null;
        }

        return [
            'original_name' => (string) ($doc['original_name'] ?? 'thong-tu-bvtv.pdf'),
            'mime_type' => (string) ($doc['mime_type'] ?? 'application/pdf'),
            'size_bytes' => (int) ($doc['size_bytes'] ?? 0),
            'sha256_hash' => (string) ($doc['sha256_hash'] ?? ''),
            'uploaded_at' => $doc['uploaded_at'] ?? null,
        ];
    }

    public function ingredients(): HasMany
    {
        return $this->hasMany(PesticideActiveIngredientModel::class, 'catalog_version_id');
    }

    public function publisher(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'published_by');
    }
}
