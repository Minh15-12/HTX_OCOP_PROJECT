<?php

namespace Modules\Ocop\Criteria\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DocumentTemplateModel extends Model
{
    protected $table = 'ocop_document_templates';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'criteria_version_id',
        'form_type',
        'template_version',
        'name',
        'file_disk',
        'file_reference',
        'original_filename',
        'checksum_sha256',
        'placeholder_schema',
        'status',
        'uploaded_by',
    ];

    protected $casts = [
        'placeholder_schema' => 'array',
    ];

    public function criteriaVersion(): BelongsTo
    {
        return $this->belongsTo(CriteriaVersionModel::class, 'criteria_version_id');
    }
}
