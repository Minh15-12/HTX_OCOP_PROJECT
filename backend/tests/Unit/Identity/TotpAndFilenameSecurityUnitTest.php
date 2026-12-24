<?php

namespace Tests\Unit\Identity;

use App\Shared\Infrastructure\Security\UploadedFileSecurityValidator;
use Illuminate\Support\Facades\Cache;
use Modules\Audit\Application\Services\AuditService;
use Modules\Identity\Application\Services\TotpService;
use Tests\TestCase;

/**
 * Pure unit boundary tests for RFC 6238 TOTP (time-slice tolerance, replay blocking,
 * malformed codes) and extreme Unicode/adversarial filename sanitization.
 */
class TotpAndFilenameSecurityUnitTest extends TestCase
{
    public function test_rfc6238_totp_matches_standard_sha1_test_vector_and_enforces_replay_window(): void
    {
        Cache::flush();
        $totp = new TotpService(app(AuditService::class));

        // RFC 6238 / RFC 4226 standard 20-byte ASCII test key "12345678901234567890" -> Base32: GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
        $rfcSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
        // At timestamp 59 (time-step = 1), 6-digit SHA1 TOTP must be 287082 (RFC 6238 Appendix B: 94287082 mod 10^6)
        $this->assertSame('287082', $totp->generateCode($rfcSecret, 59));
        // At timestamp 1111111109, 8-digit vector is 07081804 -> 6-digit is 081804
        $this->assertSame('081804', $totp->generateCode($rfcSecret, 1111111109));

        $secret = $totp->generateSecret();
        $this->assertGreaterThanOrEqual(32, strlen($secret));

        $fixedTs = 1700000100;
        $validCode = $totp->generateCode($secret, $fixedTs);

        // First verification within ±1 period (30s) succeeds
        $this->assertTrue($totp->verifyCode('user-unit-1', $secret, $validCode, true, $fixedTs + 29));
        // Immediate replay of the same code in the same time slice MUST fail (ASVS V2.8)
        $this->assertFalse($totp->verifyCode('user-unit-1', $secret, $validCode, true, $fixedTs + 29));
        // Non-numeric / wrong length codes always fail
        $this->assertFalse($totp->verifyCode('user-unit-2', $secret, 'abcdef', false, $fixedTs));
        $this->assertFalse($totp->verifyCode('user-unit-2', $secret, '12345', false, $fixedTs));
    }

    public function test_filename_sanitizer_handles_300_char_vietnamese_unicode_and_crlf_traversal(): void
    {
        $validator = new UploadedFileSecurityValidator;

        $longVietnamese = str_repeat('Phân_bón_hữu_cơ_vi_sinh_Đà_Lạt_Lâm_Đồng_', 9).'hồ_sơ.pdf';
        $this->assertGreaterThan(300, mb_strlen($longVietnamese));

        $sanitizedLong = $validator->sanitizeFilename($longVietnamese, 'pdf');
        $this->assertLessThanOrEqual(184, mb_strlen($sanitizedLong));
        $this->assertStringEndsWith('.pdf', $sanitizedLong);

        $adversarial = "..\\..\\etc/passwd\"\r\nSet-Cookie: evil=1\x00.php";
        $sanitizedAdv = $validator->sanitizeFilename($adversarial, 'docx');
        $this->assertStringNotContainsString('..', $sanitizedAdv);
        $this->assertStringNotContainsString("\r", $sanitizedAdv);
        $this->assertStringNotContainsString("\n", $sanitizedAdv);
        $this->assertStringNotContainsString("\x00", $sanitizedAdv);
        $this->assertStringNotContainsString('/', $sanitizedAdv);
        $this->assertStringNotContainsString('\\', $sanitizedAdv);
        $this->assertStringEndsWith('.docx', $sanitizedAdv);
    }
}
