<?php

namespace Modules\Audit\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Audit\Domain\Support\AuditMetadataClassifier;

class AuditLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $actor = $this->relationLoaded('actor') ? $this->actor : null;
        $actorRoles = [];
        if ($actor && $actor->relationLoaded('roles')) {
            $actorRoles = $actor->roles
                ->map(fn ($role) => [
                    'code' => $role->code ?? $role->name,
                    'name' => $role->name ?? $role->code,
                ])
                ->values()
                ->all();
        }

        $action = (string) $this->action;
        $entityType = (string) $this->entity_type;

        $payload = [
            'id' => $this->id,
            'actor_id' => $this->actor_id,
            'actor_name' => $actor?->full_name,
            'actor_username' => $actor?->username,
            'actor_roles' => $actorRoles,
            'actor' => $actor ? [
                'id' => $actor->id,
                'full_name' => $actor->full_name,
                'username' => $actor->username,
                'email' => $actor->email,
                'roles' => $actorRoles,
            ] : null,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $this->entity_id,
            'module' => AuditMetadataClassifier::classifyModule($entityType, $action),
            'severity' => AuditMetadataClassifier::classifySeverity($action),
            'is_critical' => AuditMetadataClassifier::isCriticalAction($action),
            'before_reference' => AuditMetadataClassifier::sanitizePayload($this->before_reference),
            'after_reference' => AuditMetadataClassifier::sanitizePayload($this->after_reference),
            'cooperative_id' => $this->cooperative_id,
            'ip_address' => $this->ip_address,
            'request_id' => $this->request_id,
            'prev_hash' => $this->prev_hash,
            'current_hash' => $this->current_hash,
            'created_at' => $this->created_at?->toIso8601String(),
        ];

        if (isset($this->chain_neighbors)) {
            $payload['chain_neighbors'] = $this->chain_neighbors;
        }

        return $payload;
    }
}
