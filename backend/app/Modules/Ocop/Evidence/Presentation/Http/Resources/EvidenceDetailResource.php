<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Resources;

use Illuminate\Http\Request;

class EvidenceDetailResource extends EvidenceResource
{
    public function toArray(Request $request): array
    {
        $base = parent::toArray($request);

        $base['reused_applications'] = $this->whenLoaded('reusedCopies', function () {
            return $this->reusedCopies
                ->filter(fn ($copy) => $copy->application !== null)
                ->map(fn ($copy) => [
                    'evidence_id' => $copy->id,
                    'application_id' => $copy->application->id,
                    'application_number' => $copy->application->application_number,
                    'status' => $copy->application->status,
                ])
                ->values()
                ->all();
        });

        return $base;
    }
}
