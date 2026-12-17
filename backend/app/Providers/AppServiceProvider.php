<?php

namespace App\Providers;

use App\Shared\Domain\Contracts\MalwareScannerInterface;
use App\Shared\Infrastructure\Security\ClamAvInstreamScanner;
use App\Shared\Infrastructure\Security\EicarPatternScanner;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Modules\Audit\Domain\Events\AuditEventCreated;
use Modules\Notification\Application\Listeners\AuditEventListener;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(MalwareScannerInterface::class, function () {
            $driver = (string) config('security.malware_scan.driver', 'clamav');

            if ($driver === 'eicar_pattern') {
                return new EicarPatternScanner;
            }

            return new ClamAvInstreamScanner(
                host: (string) config('security.malware_scan.clamav.host', '127.0.0.1'),
                port: (int) config('security.malware_scan.clamav.port', 3310),
                timeoutSeconds: (int) config('security.malware_scan.clamav.timeout_seconds', 15),
                chunkBytes: (int) config('security.malware_scan.clamav.chunk_bytes', 65536),
            );
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Schema::defaultStringLength(191);

        Gate::define('viewApiDocs', function ($user = null) {
            if (app()->environment('local', 'testing')) {
                return true;
            }

            return $user !== null && method_exists($user, 'hasRole') && $user->hasRole('SYSTEM_ADMIN');
        });

        Event::listen(
            AuditEventCreated::class,
            AuditEventListener::class
        );

        RateLimiter::for('public-trace', function (Request $request) {
            return Limit::perMinute(60)->by($request->ip())->response(function () {
                return response()->json([
                    'success' => false,
                    'error' => [
                        'code' => 'TOO_MANY_REQUESTS',
                        'message' => 'Bạn đã truy vấn truy xuất nguồn gốc quá nhanh. Vui lòng thử lại sau 1 phút.',
                    ],
                    'data' => null,
                ], 429);
            });
        });

        RateLimiter::for('exports', function (Request $request) {
            $key = $request->user()?->id ? ('user:'.$request->user()->id) : ('ip:'.$request->ip());

            return Limit::perMinute(20)->by($key)->response(function () {
                return response()->json([
                    'success' => false,
                    'error' => [
                        'code' => 'TOO_MANY_EXPORT_REQUESTS',
                        'message' => 'Bạn đã gửi quá nhiều yêu cầu kết xuất báo cáo/tài liệu. Vui lòng đợi 1 phút.',
                    ],
                    'data' => null,
                ], 429);
            });
        });

        // Enterprise rate limiting for login attempts
        RateLimiter::for('login', function (Request $request) {
            $username = (string) $request->input('username');
            $throttleKey = Str::transliterate(Str::lower($username).'|'.$request->ip());

            return [
                Limit::perMinute(5)->by($throttleKey)->response(function () {
                    return response()->json([
                        'success' => false,
                        'code' => 'TOO_MANY_LOGIN_ATTEMPTS',
                        'message' => 'Bạn đã thử đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 1 phút.',
                        'data' => null,
                    ], 429);
                }),
                Limit::perMinute(20)->by($request->ip())->response(function () {
                    return response()->json([
                        'success' => false,
                        'code' => 'TOO_MANY_REQUESTS',
                        'message' => 'Địa chỉ IP của bạn đã gửi quá nhiều yêu cầu xác thực. Vui lòng thử lại sau.',
                        'data' => null,
                    ], 429);
                }),
            ];
        });

        RateLimiter::for('password-reset', function (Request $request) {
            $identifier = (string) ($request->input('identifier') ?? $request->input('email') ?? '');
            $throttleKey = Str::transliterate(Str::lower($identifier).'|'.$request->ip());

            return [
                Limit::perMinute(5)->by($throttleKey)->response(function () {
                    return response()->json([
                        'success' => false,
                        'error' => [
                            'code' => 'TOO_MANY_REQUESTS',
                            'message' => 'Bạn đã gửi quá nhiều yêu cầu khôi phục mật khẩu. Vui lòng thử lại sau 1 phút.',
                        ],
                        'message' => 'Bạn đã gửi quá nhiều yêu cầu khôi phục mật khẩu. Vui lòng thử lại sau 1 phút.',
                        'data' => null,
                    ], 429);
                }),
                Limit::perMinute(15)->by($request->ip())->response(function () {
                    return response()->json([
                        'success' => false,
                        'error' => [
                            'code' => 'TOO_MANY_REQUESTS',
                            'message' => 'Địa chỉ IP của bạn đã gửi quá nhiều yêu cầu khôi phục mật khẩu. Vui lòng thử lại sau.',
                        ],
                        'message' => 'Địa chỉ IP của bạn đã gửi quá nhiều yêu cầu khôi phục mật khẩu. Vui lòng thử lại sau.',
                        'data' => null,
                    ], 429);
                }),
            ];
        });
    }
}
