<?php

namespace App\Shared\Presentation\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Authenticates browser SPAs using an HttpOnly + SameSite cookie (OWASP ASVS V3.4)
 * while preserving explicit Authorization: Bearer headers for API clients/tests.
 *
 * State-changing cookie-authenticated requests must include X-Requested-With
 * and a same-origin / allowed-origin header (CSRF defense-in-depth).
 */
class AttachAuthCookieToken
{
    private const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->is('api/*') && !$request->headers->has('Authorization')) {
            $cookieName = (string) config('security.auth_cookie.name', 'htx_ocop_auth');
            $cookieToken = $request->cookie($cookieName);

            if (is_string($cookieToken) && trim($cookieToken) !== '') {
                if (!$this->passesCsrfGuard($request)) {
                    return response()->json([
                        'success' => false,
                        'error' => [
                            'code' => 'ERR_CSRF_VALIDATION_FAILED',
                            'message' => 'Yêu cầu xác thực bằng cookie không vượt qua kiểm tra chống giả mạo CSRF.',
                        ],
                        'data' => null,
                    ], 403);
                }

                $request->headers->set('Authorization', 'Bearer '.trim($cookieToken));
            }
        }

        return $next($request);
    }

    private function passesCsrfGuard(Request $request): bool
    {
        if (in_array(strtoupper($request->getMethod()), self::SAFE_METHODS, true)) {
            return true;
        }

        $csrfHeader = (string) config('security.auth_cookie.csrf_header', 'X-Requested-With');
        if (trim((string) $request->header($csrfHeader, '')) === '') {
            return false;
        }

        $origin = trim((string) $request->header('Origin', ''));
        if ($origin !== '') {
            return $this->isTrustedOrigin($request, $origin);
        }

        $referer = trim((string) $request->header('Referer', ''));
        if ($referer !== '') {
            $parsed = parse_url($referer);
            if (is_array($parsed) && isset($parsed['scheme'], $parsed['host'])) {
                $refOrigin = $parsed['scheme'].'://'.$parsed['host'].(isset($parsed['port']) ? ':'.$parsed['port'] : '');

                return $this->isTrustedOrigin($request, $refOrigin);
            }

            return false;
        }

        return true;
    }

    private function isTrustedOrigin(Request $request, string $origin): bool
    {
        $normalizedOrigin = rtrim(strtolower($origin), '/');
        $requestOrigin = rtrim(strtolower($request->getSchemeAndHttpHost()), '/');

        if ($normalizedOrigin === $requestOrigin) {
            return true;
        }

        $allowedOrigins = (array) config('cors.allowed_origins', []);
        foreach ($allowedOrigins as $allowed) {
            if (is_string($allowed) && rtrim(strtolower(trim($allowed)), '/') === $normalizedOrigin) {
                return true;
            }
        }

        return false;
    }
}
