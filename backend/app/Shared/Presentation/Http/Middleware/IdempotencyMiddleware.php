<?php

namespace App\Shared\Presentation\Http\Middleware;

use App\Shared\Infrastructure\Models\IdempotencyKeyModel;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Cooperative\Application\Services\TenantContext;
use Symfony\Component\HttpFoundation\Response;

class IdempotencyMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $idempotencyKey = $request->header('Idempotency-Key') ?? $request->header('X-Idempotency-Key');

        if (!$idempotencyKey) {
            return $next($request);
        }

        $user = $request->user();
        $tenantId = app()->bound(TenantContext::class)
            ? app(TenantContext::class)->getCooperativeId()
            : $user?->cooperative_id;
        $userId = $user?->id;

        $scopeKey = hash('sha256', implode('|', [
            $tenantId ?? 'global',
            $userId ?? 'anon',
            strtoupper($request->method()),
            $request->path(),
        ]));

        DB::beginTransaction();

        try {
            $record = IdempotencyKeyModel::where('scope_key', $scopeKey)
                ->where('idempotency_key', $idempotencyKey)
                ->lockForUpdate()
                ->first();

            if ($record) {
                if ($record->expires_at && $record->expires_at->isPast()) {
                    $record->delete();
                } elseif (is_null($record->response_code)) {
                    DB::rollBack();

                    return response()->json([
                        'error' => 'ERR_CONCURRENT_MODIFICATION',
                        'message' => 'Request is already being processed.',
                    ], 409);
                } else {
                    DB::rollBack();

                    return response()->json($record->response_body, $record->response_code);
                }
            }

            IdempotencyKeyModel::create([
                'id' => (string) Str::uuid(),
                'scope_key' => $scopeKey,
                'idempotency_key' => $idempotencyKey,
                'cooperative_id' => $tenantId,
                'user_id' => $userId,
                'request_method' => strtoupper($request->method()),
                'request_path' => $request->path(),
                'expires_at' => Carbon::now()->addHours(24),
            ]);

            DB::commit();
        } catch (\Throwable $e) {
            DB::rollBack();
            throw $e;
        }

        try {
            $response = $next($request);
        } catch (\Throwable $e) {
            IdempotencyKeyModel::where('scope_key', $scopeKey)
                ->where('idempotency_key', $idempotencyKey)
                ->delete();
            throw $e;
        }

        $statusCode = $response->getStatusCode();
        if ($statusCode >= 200 && $statusCode < 500) {
            IdempotencyKeyModel::where('scope_key', $scopeKey)
                ->where('idempotency_key', $idempotencyKey)
                ->update([
                    'response_code' => $statusCode,
                    'response_body' => json_decode($response->getContent(), true) ?? $response->getContent(),
                ]);
        } else {
            IdempotencyKeyModel::where('scope_key', $scopeKey)
                ->where('idempotency_key', $idempotencyKey)
                ->delete();
        }

        return $response;
    }
}
