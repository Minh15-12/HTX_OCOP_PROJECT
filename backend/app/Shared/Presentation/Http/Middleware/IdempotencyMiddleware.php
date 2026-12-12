<?php

namespace App\Shared\Presentation\Http\Middleware;

use App\Shared\Infrastructure\Models\IdempotencyKeyModel;
use Closure;
use Illuminate\Database\QueryException;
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
        $rawKey = $request->header('Idempotency-Key') ?? $request->header('X-Idempotency-Key');
        $idempotencyKey = is_string($rawKey) ? trim($rawKey) : '';

        if ($idempotencyKey === '') {
            return $next($request);
        }

        if (mb_strlen($idempotencyKey) > 128) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'INVALID_IDEMPOTENCY_KEY',
                    'message' => 'Idempotency-Key không được vượt quá 128 ký tự.',
                ],
            ], 422);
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

        $normalizedBody = $request->all();
        $this->ksortRecursive($normalizedBody);
        $requestHash = hash('sha256', json_encode($normalizedBody, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '');

        DB::beginTransaction();

        try {
            $record = IdempotencyKeyModel::where('scope_key', $scopeKey)
                ->where('idempotency_key', $idempotencyKey)
                ->lockForUpdate()
                ->first();

            if ($record) {
                if ($record->expires_at && $record->expires_at->isPast()) {
                    $record->delete();
                } elseif (!empty($record->request_hash) && !hash_equals($record->request_hash, $requestHash)) {
                    DB::rollBack();

                    return response()->json([
                        'success' => false,
                        'error' => [
                            'code' => 'ERR_IDEMPOTENCY_PAYLOAD_MISMATCH',
                            'message' => 'Idempotency-Key đã được sử dụng với dữ liệu (payload) khác.',
                        ],
                    ], 422);
                } elseif (is_null($record->response_code)) {
                    DB::rollBack();

                    return response()->json([
                        'success' => false,
                        'error' => [
                            'code' => 'ERR_CONCURRENT_MODIFICATION',
                            'message' => 'Request is already being processed.',
                        ],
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
                'request_hash' => $requestHash,
                'expires_at' => Carbon::now()->addHours(24),
            ]);

            DB::commit();
        } catch (QueryException $e) {
            DB::rollBack();

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'ERR_CONCURRENT_MODIFICATION',
                    'message' => 'Request is already being processed concurrently.',
                ],
            ], 409);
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

    private function ksortRecursive(array &$array): void
    {
        foreach ($array as &$value) {
            if (is_array($value)) {
                $this->ksortRecursive($value);
            }
        }
        if (!array_is_list($array)) {
            ksort($array);
        }
    }
}
