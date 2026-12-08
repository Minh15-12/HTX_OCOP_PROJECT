<?php

namespace App\Shared\Support;

class VietnameseNumberConverter
{
    private const DIGITS = [
        0 => 'không',
        1 => 'một',
        2 => 'hai',
        3 => 'ba',
        4 => 'bốn',
        5 => 'năm',
        6 => 'sáu',
        7 => 'bảy',
        8 => 'tám',
        9 => 'chín',
    ];

    private const SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

    public static function toCurrencyWords(float $amount): string
    {
        $rounded = (int) round(abs($amount));
        if ($rounded === 0) {
            return 'Không đồng chẵn';
        }

        $prefix = $amount < 0 ? 'Âm ' : '';
        $words = self::readInteger($rounded);
        $sentence = mb_strtoupper(mb_substr($words, 0, 1)).mb_substr($words, 1);

        return $prefix.$sentence.' đồng chẵn';
    }

    private static function readInteger(int $number): string
    {
        $groups = [];
        $n = $number;
        while ($n > 0) {
            $groups[] = $n % 1000;
            $n = intdiv($n, 1000);
        }

        $parts = [];
        $hasHigher = false;
        for ($i = count($groups) - 1; $i >= 0; $i--) {
            $group = $groups[$i];
            if ($group === 0) {
                continue;
            }
            $text = self::readThreeDigits($group, $hasHigher);
            $scale = self::SCALES[$i] ?? '';
            $parts[] = trim($text.($scale ? ' '.$scale : ''));
            $hasHigher = true;
        }

        return implode(' ', $parts);
    }

    private static function readThreeDigits(int $num, bool $readZeroHundreds): string
    {
        $hundreds = intdiv($num, 100);
        $tens = intdiv($num % 100, 10);
        $ones = $num % 10;

        $parts = [];

        if ($hundreds > 0 || $readZeroHundreds) {
            $parts[] = self::DIGITS[$hundreds].' trăm';
        }

        if ($tens > 1) {
            $parts[] = self::DIGITS[$tens].' mươi';
            if ($ones === 1) {
                $parts[] = 'mốt';
            } elseif ($ones === 4) {
                $parts[] = 'tư';
            } elseif ($ones === 5) {
                $parts[] = 'lăm';
            } elseif ($ones > 0) {
                $parts[] = self::DIGITS[$ones];
            }
        } elseif ($tens === 1) {
            $parts[] = 'mười';
            if ($ones === 5) {
                $parts[] = 'lăm';
            } elseif ($ones > 0) {
                $parts[] = self::DIGITS[$ones];
            }
        } elseif ($ones > 0) {
            if ($hundreds > 0 || $readZeroHundreds) {
                $parts[] = 'lẻ';
            }
            $parts[] = self::DIGITS[$ones];
        }

        return implode(' ', $parts);
    }
}
