<?php

namespace Modules\Audit\Application\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Modules\Audit\Domain\Events\AuditEventCreated;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;

class AuditService
{
    private const CRITICAL_TRANSACTIONAL_ACTIONS = [
        'STOCK_RECEIPT_APPROVED',
        'STOCK_ISSUE_APPROVED',
        'STOCK_COUNT_APPROVED',
        'CASH_TRANSACTION_APPROVED',
        'CASH_TRANSACTION_POSTED',
        'CASH_TRANSACTION_REVERSED',
        'ACCOUNTING_PERIOD_CLOSED',
        'DEBT_SETTLEMENT_CREATED',
        'SEASON_HARVEST_SETTLEMENT_COMPLETED',
        'CAPITAL_CONTRIBUTION_CREATED',
        'SURPLUS_DISTRIBUTION_EXECUTED',
        'OCOP_APPLICATION_SUBMITTED',
        'FINAL_DECISION_APPROVED',
        'ROLE_PERMISSIONS_UPDATED',
        'SYSTEM_BACKUP_RESTORED',
    ];

    public function log(
        string $action,
        string $entityType,
        ?string $entityId = null,
        ?array $before = null,
        ?array $after = null,
        ?string $actorId = null,
        ?string $cooperativeId = null
    ): void {
        try {
            $user = auth()->user();
            $currentActorId = $actorId ?: ($user ? $user->id : null);
            $currentCoopId = $cooperativeId ?: ($user ? $user->cooperative_id : null);
            $rawRequestId = request()->header('X-Request-ID');
            $requestId = is_string($rawRequestId) && $rawRequestId !== ''
                ? substr($rawRequestId, 0, 100)
                : null;
            $ipAddress = request()->ip();

            // Append-only audit record creation (scoped by cooperative_id or isolated GLOBAL chain, concurrency-locked)
            if (Schema::hasTable('audit_events')) {
                $persistAudit = function () use ($action, $entityType, $entityId, $before, $after, $currentActorId, $currentCoopId, $requestId, $ipAddress) {
                    if (DB::connection()->getDriverName() === 'pgsql') {
                        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$currentCoopId ?: 'GLOBAL_AUDIT_CHAIN']);
                    }

                    $query = AuditEventModel::withoutGlobalScopes();
                    if ($currentCoopId) {
                        $query->where('cooperative_id', $currentCoopId);
                    } else {
                        $query->whereNull('cooperative_id');
                    }

                    $lastEvent = $query->orderBy('created_at', 'desc')->orderBy('id', 'desc')->lockForUpdate()->first();
                    $prevHash = $lastEvent?->current_hash ?: str_repeat('0', 64);

                    $eventTimestamp = now();
                    if ($lastEvent?->created_at && $eventTimestamp->lt($lastEvent->created_at)) {
                        $eventTimestamp = $lastEvent->created_at->copy();
                    }

                    $payloadData = [
                        'action' => $action,
                        'entity_type' => $entityType,
                        'entity_id' => $entityId,
                        'before' => $before,
                        'after' => $after,
                        'actor_id' => $currentActorId,
                        'cooperative_id' => $currentCoopId,
                        'request_id' => $requestId,
                    ];

                    $currentHash = self::computeEventHash($payloadData, $prevHash);

                    return AuditEventModel::create([
                        'actor_id' => $currentActorId,
                        'action' => $action,
                        'entity_type' => $entityType,
                        'entity_id' => $entityId,
                        'before_reference' => $before,
                        'after_reference' => $after,
                        'cooperative_id' => $currentCoopId,
                        'ip_address' => $ipAddress,
                        'request_id' => $requestId,
                        'prev_hash' => $prevHash,
                        'current_hash' => $currentHash,
                        'created_at' => $eventTimestamp,
                    ]);
                };

                $event = DB::transactionLevel() > 0
                    ? $persistAudit()
                    : DB::transaction($persistAudit);

                event(new AuditEventCreated($event));
            }

            Log::info("AUDIT EVENT: [{$action}] on [{$entityType}:{$entityId}] by User [{$currentActorId}]", [
                'action' => $action,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'actor_id' => $currentActorId,
                'cooperative_id' => $currentCoopId,
                'request_id' => $requestId,
            ]);
        } catch (\Throwable $e) {
            Log::error('AUDIT LOG ERROR: '.$e->getMessage(), ['exception' => $e]);
            // If in active transaction for critical financial/approval/RBAC actions, rethrow to prevent un-audited state mutation
            if (DB::transactionLevel() > 0 && in_array($action, self::CRITICAL_TRANSACTIONAL_ACTIONS, true)) {
                throw $e;
            }
        }
    }

    public static function computeEventHash(array $payloadData, string $prevHash): string
    {
        $canonical = self::canonicalizeValue($payloadData);
        $encoded = json_encode($canonical, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        return hash('sha256', ($encoded ?: '{}').$prevHash);
    }

    private static function canonicalizeValue(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }

        if (array_is_list($value)) {
            return array_map(fn ($item) => self::canonicalizeValue($item), $value);
        }

        ksort($value);
        foreach ($value as $k => $v) {
            $value[$k] = self::canonicalizeValue($v);
        }

        return $value;
    }
}
