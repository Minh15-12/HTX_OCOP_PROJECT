<?php

use App\Shared\Infrastructure\Exceptions\GlobalExceptionHandler;
use App\Shared\Presentation\Http\Middleware\AttachAuthCookieToken;
use App\Shared\Presentation\Http\Middleware\IdempotencyMiddleware;
use App\Shared\Presentation\Http\Middleware\RequestIdMiddleware;
use App\Shared\Presentation\Http\Middleware\SecurityHeadersMiddleware;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Modules\Cooperative\Presentation\Http\Middleware\EnforceTenantScope;
use Modules\Identity\Presentation\Http\Middleware\EnsurePasswordChanged;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        apiPrefix: 'api/v1',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $trustedProxiesEnv = (string) env('TRUSTED_PROXIES', '');
        $trustedProxies = $trustedProxiesEnv === '*'
            ? '*'
            : array_values(array_filter(array_map('trim', explode(',', $trustedProxiesEnv))));

        $middleware->trustProxies(
            at: $trustedProxies,
            headers: Request::HEADER_X_FORWARDED_FOR
                | Request::HEADER_X_FORWARDED_PORT
                | Request::HEADER_X_FORWARDED_PROTO
                | Request::HEADER_X_FORWARDED_AWS_ELB
        );

        $middleware->prepend(AttachAuthCookieToken::class);
        $middleware->append(RequestIdMiddleware::class);
        $middleware->append(SecurityHeadersMiddleware::class);

        $middleware->redirectGuestsTo(function (Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return null;
            }

            return '/';
        });

        $middleware->alias([
            'tenant.scope' => EnforceTenantScope::class,
            'idempotency' => IdempotencyMiddleware::class,
            'password.changed' => EnsurePasswordChanged::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        GlobalExceptionHandler::register($exceptions);
    })->create();
