<?php

namespace Modules\Identity\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Modules\Audit\Application\Services\AuditService;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

/**
 * Pure-PHP RFC 6238 TOTP 2FA service (OWASP ASVS V2.8) with encrypted secret storage,
 * single-use OTP replay protection, and hashed one-time recovery codes.
 */
class TotpService
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    private const HIGH_PRIVILEGE_ROLES = ['SYSTEM_ADMIN', 'HTX_OWNER', 'ACCOUNTANT'];

    public function __construct(
        private readonly AuditService $auditService
    ) {}

    public function generateSecret(int $numBytes = 20): string
    {
        return $this->base32Encode(random_bytes($numBytes));
    }

    public function generateCode(string $base32Secret, ?int $timestamp = null): string
    {
        $period = max(1, (int) config('security.totp.period', 30));
        $digits = max(6, (int) config('security.totp.digits', 6));
        $timeSlice = (int) floor(($timestamp ?? time()) / $period);

        return $this->hotp($base32Secret, $timeSlice, $digits);
    }

    public function verifyCode(
        string $userId,
        string $base32Secret,
        string $code,
        bool $enforceReplayProtection = true,
        ?int $timestamp = null
    ): bool {
        $normalized = preg_replace('/[\s-]+/', '', trim($code)) ?? '';
        $digits = max(6, (int) config('security.totp.digits', 6));

        if (!preg_match('/^\d{'.$digits.'}$/', $normalized)) {
            return false;
        }

        $period = max(1, (int) config('security.totp.period', 30));
        $window = max(0, (int) config('security.totp.window', 1));
        $currentSlice = (int) floor(($timestamp ?? time()) / $period);

        for ($offset = -$window; $offset <= $window; $offset++) {
            $candidateSlice = $currentSlice + $offset;
            $expected = $this->hotp($base32Secret, $candidateSlice, $digits);

            if (hash_equals($expected, $normalized)) {
                if ($enforceReplayProtection) {
                    $replayKey = "totp_used:{$userId}:{$candidateSlice}";
                    $ttlSeconds = ($window + 2) * $period;
                    if (!Cache::add($replayKey, 1, $ttlSeconds)) {
                        return false;
                    }
                }

                return true;
            }
        }

        return false;
    }

    public function buildOtpAuthUri(string $accountName, string $base32Secret): string
    {
        $issuer = (string) config('security.totp.issuer', 'HTX-OCOP');
        $digits = max(6, (int) config('security.totp.digits', 6));
        $period = max(1, (int) config('security.totp.period', 30));
        $label = rawurlencode("{$issuer}:{$accountName}");

        return sprintf(
            'otpauth://totp/%s?secret=%s&issuer=%s&algorithm=SHA1&digits=%d&period=%d',
            $label,
            rawurlencode($base32Secret),
            rawurlencode($issuer),
            $digits,
            $period
        );
    }

    public function getStatus(UserModel $user): array
    {
        $user->loadMissing('roles');
        $recoveryHashes = $this->decodeRecoveryHashes($user->totp_recovery_codes);
        $roleCodes = $user->roles->pluck('code')->map(fn ($c) => strtoupper((string) $c))->all();

        return [
            'enabled' => $user->totp_enabled_at !== null && !empty($user->totp_secret),
            'enabled_at' => $user->totp_enabled_at?->toIso8601String(),
            'recovery_codes_remaining' => count($recoveryHashes),
            'recommended_for_role' => count(array_intersect($roleCodes, self::HIGH_PRIVILEGE_ROLES)) > 0,
            'issuer' => (string) config('security.totp.issuer', 'HTX-OCOP'),
        ];
    }

    /**
     * Begin 2FA enrollment by generating a new encrypted TOTP secret (not yet enabled until confirmed).
     */
    public function setupForUser(UserModel $user): array
    {
        if ($user->totp_enabled_at !== null && !empty($user->totp_secret)) {
            throw new DomainException(
                'Tài khoản đã bật xác thực 2 lớp (2FA). Vui lòng tắt 2FA hiện tại trước khi thiết lập lại.',
                'TWO_FACTOR_ALREADY_ENABLED',
                null,
                409
            );
        }

        $secret = $this->generateSecret();
        $user->update([
            'totp_secret' => Crypt::encryptString($secret),
            'totp_enabled_at' => null,
            'totp_recovery_codes' => null,
        ]);

        $accountName = $user->email ?: $user->username;

        return [
            'secret' => $secret,
            'otpauth_uri' => $this->buildOtpAuthUri($accountName, $secret),
            'issuer' => (string) config('security.totp.issuer', 'HTX-OCOP'),
            'account' => $accountName,
            'digits' => (int) config('security.totp.digits', 6),
            'period' => (int) config('security.totp.period', 30),
        ];
    }

    /**
     * Confirm 2FA enrollment with current password + valid 6-digit TOTP code and issue one-time recovery codes.
     */
    public function confirmForUser(UserModel $user, string $currentPassword, string $code): array
    {
        if (!Hash::check($currentPassword, $user->password)) {
            throw new DomainException('Mật khẩu hiện tại không chính xác.', 'INVALID_CURRENT_PASSWORD', null, 422);
        }

        if (empty($user->totp_secret)) {
            throw new DomainException(
                'Chưa khởi tạo mã bí mật 2FA. Vui lòng thực hiện bước thiết lập trước.',
                'TWO_FACTOR_NOT_INITIALIZED',
                null,
                422
            );
        }

        $plainSecret = $this->decryptSecret($user->totp_secret);
        if (!$this->verifyCode($user->id, $plainSecret, $code, true)) {
            throw new DomainException(
                'Mã xác thực 6 chữ số không hợp lệ hoặc đã hết hạn.',
                'INVALID_2FA_CODE',
                null,
                422
            );
        }

        $recoveryCount = max(4, (int) config('security.totp.recovery_code_count', 8));
        $plainRecoveryCodes = $this->generateRecoveryCodes($recoveryCount);
        $hashedRecoveryCodes = array_map(fn (string $c) => Hash::make($c), $plainRecoveryCodes);

        DB::transaction(function () use ($user, $hashedRecoveryCodes): void {
            $user->update([
                'totp_enabled_at' => now(),
                'totp_recovery_codes' => json_encode($hashedRecoveryCodes, JSON_THROW_ON_ERROR),
            ]);

            $this->auditService->log(
                action: 'AUTH_2FA_ENABLED',
                entityType: 'User',
                entityId: $user->id,
                after: ['totp_enabled_at' => $user->totp_enabled_at?->toIso8601String()],
                actorId: $user->id,
                cooperativeId: $user->cooperative_id
            );
        });

        return [
            'enabled' => true,
            'enabled_at' => $user->fresh()->totp_enabled_at?->toIso8601String(),
            'recovery_codes' => $plainRecoveryCodes,
        ];
    }

    /**
     * Disable 2FA after verifying current password and either a live TOTP code or a recovery code.
     */
    public function disableForUser(
        UserModel $user,
        string $currentPassword,
        ?string $totpCode = null,
        ?string $recoveryCode = null
    ): void {
        if (!Hash::check($currentPassword, $user->password)) {
            throw new DomainException('Mật khẩu hiện tại không chính xác.', 'INVALID_CURRENT_PASSWORD', null, 422);
        }

        if ($user->totp_enabled_at === null || empty($user->totp_secret)) {
            throw new DomainException('Tài khoản hiện chưa bật xác thực 2 lớp (2FA).', 'TWO_FACTOR_NOT_ENABLED', null, 422);
        }

        if (!$this->verifyUserChallenge($user, $totpCode, $recoveryCode)) {
            throw new DomainException(
                'Mã xác thực 2FA hoặc mã khôi phục không hợp lệ.',
                'INVALID_2FA_CODE',
                null,
                422
            );
        }

        DB::transaction(function () use ($user): void {
            $user->update([
                'totp_secret' => null,
                'totp_enabled_at' => null,
                'totp_recovery_codes' => null,
            ]);

            $this->auditService->log(
                action: 'AUTH_2FA_DISABLED',
                entityType: 'User',
                entityId: $user->id,
                actorId: $user->id,
                cooperativeId: $user->cooperative_id
            );
        });
    }

    /**
     * Verify a login/action 2FA challenge using either TOTP code or single-use recovery code.
     */
    public function verifyUserChallenge(
        UserModel $user,
        ?string $totpCode = null,
        ?string $recoveryCode = null
    ): bool {
        if ($user->totp_enabled_at === null || empty($user->totp_secret)) {
            return true;
        }

        if (is_string($totpCode) && trim($totpCode) !== '') {
            $plainSecret = $this->decryptSecret($user->totp_secret);

            return $this->verifyCode($user->id, $plainSecret, $totpCode, true);
        }

        if (is_string($recoveryCode) && trim($recoveryCode) !== '') {
            return $this->consumeRecoveryCode($user, $recoveryCode);
        }

        return false;
    }

    private function consumeRecoveryCode(UserModel $user, string $rawRecoveryCode): bool
    {
        $normalized = strtoupper(trim($rawRecoveryCode));
        $hashes = $this->decodeRecoveryHashes($user->totp_recovery_codes);
        if ($hashes === []) {
            return false;
        }

        foreach ($hashes as $index => $hash) {
            if (Hash::check($normalized, $hash)) {
                unset($hashes[$index]);
                $remaining = array_values($hashes);

                $user->update([
                    'totp_recovery_codes' => json_encode($remaining, JSON_THROW_ON_ERROR),
                ]);

                $this->auditService->log(
                    action: 'AUTH_2FA_RECOVERY_USED',
                    entityType: 'User',
                    entityId: $user->id,
                    after: ['recovery_codes_remaining' => count($remaining)],
                    actorId: $user->id,
                    cooperativeId: $user->cooperative_id
                );

                return true;
            }
        }

        return false;
    }

    /**
     * @return array<int, string>
     */
    private function generateRecoveryCodes(int $count): array
    {
        $codes = [];
        for ($i = 0; $i < $count; $i++) {
            $partA = strtoupper(bin2hex(random_bytes(2)));
            $partB = strtoupper(bin2hex(random_bytes(2)));
            $codes[] = "{$partA}-{$partB}";
        }

        return $codes;
    }

    /**
     * @return array<int, string>
     */
    private function decodeRecoveryHashes(?string $encoded): array
    {
        if (!is_string($encoded) || trim($encoded) === '') {
            return [];
        }

        $decoded = json_decode($encoded, true);

        return is_array($decoded) ? array_values(array_filter($decoded, 'is_string')) : [];
    }

    private function decryptSecret(string $encryptedSecret): string
    {
        try {
            return Crypt::decryptString($encryptedSecret);
        } catch (\Throwable) {
            throw new DomainException(
                'Không thể giải mã khóa bí mật 2FA của tài khoản.',
                'ERR_2FA_SECRET_CORRUPTED',
                null,
                500
            );
        }
    }

    private function hotp(string $base32Secret, int $counter, int $digits): string
    {
        $key = $this->base32Decode($base32Secret);
        $binCounter = pack('N*', 0).pack('N*', $counter);
        $hash = hash_hmac('sha1', $binCounter, $key, true);
        $offset = ord($hash[19]) & 0x0F;
        $truncated = (
            ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF)
        );
        $mod = 10 ** $digits;

        return str_pad((string) ($truncated % $mod), $digits, '0', STR_PAD_LEFT);
    }

    private function base32Encode(string $binary): string
    {
        $bits = '';
        $len = strlen($binary);
        for ($i = 0; $i < $len; $i++) {
            $bits .= str_pad(decbin(ord($binary[$i])), 8, '0', STR_PAD_LEFT);
        }

        $encoded = '';
        foreach (str_split($bits, 5) as $chunk) {
            $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            $encoded .= self::BASE32_ALPHABET[bindec($chunk)];
        }

        return $encoded;
    }

    private function base32Decode(string $base32): string
    {
        $clean = strtoupper(preg_replace('/[^A-Z2-7]/', '', $base32) ?? '');
        $bits = '';
        $len = strlen($clean);

        for ($i = 0; $i < $len; $i++) {
            $pos = strpos(self::BASE32_ALPHABET, $clean[$i]);
            if ($pos === false) {
                continue;
            }
            $bits .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
        }

        $binary = '';
        foreach (str_split($bits, 8) as $byte) {
            if (strlen($byte) === 8) {
                $binary .= chr(bindec($byte));
            }
        }

        return $binary;
    }
}
