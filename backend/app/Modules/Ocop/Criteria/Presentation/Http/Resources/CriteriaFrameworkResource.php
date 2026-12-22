<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CriteriaFrameworkResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $versions = $this->relationLoaded('versions') ? $this->versions : collect();

        $publishedCount = 0;
        $draftCount = 0;
        $archivedCount = 0;
        $coveredProductGroups = [];
        $versionSummaries = [];

        foreach ($versions as $ver) {
            if (in_array($ver->status, ['PUBLISHED', 'ACTIVE'], true)) {
                $publishedCount++;
            } elseif ($ver->status === 'DRAFT') {
                $draftCount++;
            } else {
                $archivedCount++;
            }

            if (!empty($ver->product_group_code) && !in_array($ver->product_group_code, $coveredProductGroups, true)) {
                $coveredProductGroups[] = $ver->product_group_code;
            }

            $totalScore = null;
            if ($ver->relationLoaded('groups')) {
                $sum = 0.0;
                foreach ($ver->groups as $g) {
                    if ($g->relationLoaded('criteria')) {
                        foreach ($g->criteria as $c) {
                            if ($c->relationLoaded('indicators')) {
                                foreach ($c->indicators as $ind) {
                                    $sum += (float) $ind->max_score;
                                }
                            }
                        }
                    }
                }
                $totalScore = round($sum, 2);
            }

            $versionSummaries[] = [
                'id' => $ver->id,
                'framework_id' => $ver->framework_id,
                'version_code' => $ver->version_code,
                'name' => $ver->name,
                'product_group_code' => $ver->product_group_code,
                'status' => $ver->status,
                'total_score' => $totalScore,
                'effective_from' => $ver->effective_from?->format('Y-m-d'),
                'effective_to' => $ver->effective_to?->format('Y-m-d'),
                'updated_at' => $ver->updated_at?->toIso8601String(),
            ];
        }

        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'legal_document_number' => $this->legal_document_number,
            'description' => $this->description,
            'effective_from' => $this->effective_from?->format('Y-m-d'),
            'effective_to' => $this->effective_to?->format('Y-m-d'),
            'status' => $this->status,
            'source_reference' => $this->source_reference,
            'version_count' => count($versionSummaries),
            'published_count' => $publishedCount,
            'draft_count' => $draftCount,
            'archived_count' => $archivedCount,
            'covered_product_groups' => $coveredProductGroups,
            'versions' => $versionSummaries,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
