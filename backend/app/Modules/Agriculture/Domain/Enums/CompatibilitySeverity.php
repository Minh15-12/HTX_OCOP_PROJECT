<?php

namespace Modules\Agriculture\Domain\Enums;

enum CompatibilitySeverity: string
{
    case SAFE = 'SAFE';
    case CAUTION = 'CAUTION';
    case CRITICAL_CONFLICT = 'CRITICAL_CONFLICT';
    case PROHIBITED = 'PROHIBITED';

    public function rank(): int
    {
        return match ($this) {
            self::SAFE => 0,
            self::CAUTION => 1,
            self::CRITICAL_CONFLICT => 2,
            self::PROHIBITED => 3,
        };
    }

    public static function max(self $a, self $b): self
    {
        return $a->rank() >= $b->rank() ? $a : $b;
    }

    public static function fromString(?string $value): self
    {
        return match (strtoupper(trim((string) $value))) {
            'PROHIBITED' => self::PROHIBITED,
            'CRITICAL_CONFLICT' => self::CRITICAL_CONFLICT,
            'CAUTION' => self::CAUTION,
            default => self::SAFE,
        };
    }
}
