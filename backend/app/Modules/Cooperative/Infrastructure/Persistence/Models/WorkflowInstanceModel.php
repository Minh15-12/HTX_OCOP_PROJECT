<?php

namespace Modules\Cooperative\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Cooperative\Application\Traits\BelongsToTenant;

class WorkflowInstanceModel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'workflow_instances';

    protected $fillable = [
        'cooperative_id',
        'entity_type',
        'entity_id',
        'title',
        'current_state',
        'submitted_by',
        'started_at',
        'completed_at',
    ];

    protected $casts = [
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    public function transitions(): HasMany
    {
        return $this->hasMany(WorkflowTransitionModel::class, 'workflow_instance_id')->orderBy('created_at', 'asc');
    }
}
