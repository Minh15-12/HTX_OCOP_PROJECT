<?php

namespace App\Shared\Domain\Constants;

class ProhibitedPesticides
{
    /**
     * Danh mục 31 hoạt chất thuốc BVTV CẤM SỬ DỤNG tại Việt Nam theo Thông tư 75/2025/TT-BNNMT
     */
    public const BANNED_ACTIVE_INGREDIENTS = [
        'carbosulfan',
        'benfuracarb',
        'chlorpyrifos',
        'chlorpyrifos ethyl',
        'chlorpyrifos methyl',
        'paraquat',
        '2,4-d',
        'fipronil',
        'carbofuran',
        'endosulfan',
        'methomyl',
        'diazinon',
        'trichlorfon',
        'monocrotophos',
        'phosphamidon',
        'parathion',
        'methyl parathion',
        'aldicarb',
        'chlordimeform',
        'dicrotophos',
        'lindane',
        'ddt',
        'arsenic',
        'cadmium',
        'lead',
        'mercury',
        'hexachlorobenzene',
        'dieldrin',
        'aldrin',
        'heptachlor',
        'mirex',
    ];

    /**
     * Legacy / supplementary agricultural chemical identifiers blocked at cooperative inventory level
     */
    public const EXTRA_PROHIBITED_MARKERS = [
        'glyphosate',
        'methamidophos',
        'chlordane',
        'hoat_chat_cam',
    ];

    public static function detectMatch(string $rawText): ?string
    {
        $normalized = mb_strtolower($rawText);

        foreach (array_merge(self::BANNED_ACTIVE_INGREDIENTS, self::EXTRA_PROHIBITED_MARKERS) as $banned) {
            if (str_contains($normalized, $banned)) {
                return strtoupper($banned);
            }
        }

        return null;
    }
}
