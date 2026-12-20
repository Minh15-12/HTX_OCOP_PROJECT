<?php

namespace Modules\Audit\Domain\Support;

final class AuditMetadataClassifier
{
    /**
     * Critical financial, inventory, OCOP legal submission, RBAC & recovery actions.
     * Shared single source of truth between AuditService (transactional rethrow) and AuditQueryService/Resource.
     */
    public const CRITICAL_TRANSACTIONAL_ACTIONS = [
        'STOCK_RECEIPT_APPROVED',
        'STOCK_ISSUE_APPROVED',
        'STOCK_COUNT_APPROVED',
        'CASH_TRANSACTION_APPROVED',
        'CASH_TRANSACTION_POSTED',
        'CASH_TRANSACTION_REVERSED',
        'ACCOUNTING_PERIOD_CLOSED',
        'ACCOUNTING_PERIOD_REOPENED',
        'DEBT_SETTLEMENT_CREATED',
        'SEASON_HARVEST_SETTLEMENT_COMPLETED',
        'CAPITAL_CONTRIBUTION_CREATED',
        'SURPLUS_DISTRIBUTION_EXECUTED',
        'OCOP_APPLICATION_SUBMITTED',
        'FINAL_DECISION_APPROVED',
        'ROLE_PERMISSIONS_UPDATED',
        'SYSTEM_BACKUP_RESTORED',
    ];

    public const SECURITY_ACTIONS = [
        'SECURITY_ALERT_TENANT_TAMPERING',
        'AUTH_LOGIN_FAILED',
        'AUTH_PASSWORD_CHANGED',
        'AUTH_PASSWORD_RESET_REQUESTED',
        'AUTH_PASSWORD_RESET_COMPLETED',
        'AUTH_PASSWORD_RESET_EMAIL_SENT',
        'USER_PASSWORD_RESET_BY_ADMIN',
        'ROLE_PERMISSIONS_UPDATED',
        'SYSTEM_BACKUP_RESTORED',
    ];

    /**
     * Authoritative mapping from entity_type to business module.
     */
    private const ENTITY_MODULE_MAP = [
        // Agriculture
        'CropSeason' => 'Agriculture',
        'CropSeasonBom' => 'Agriculture',
        'CropSeasonPlot' => 'Agriculture',
        'FarmPlot' => 'Agriculture',
        'FarmingLog' => 'Agriculture',
        'FarmingLogAmendment' => 'Agriculture',
        'FarmingLogBatch' => 'Agriculture',
        'Harvest' => 'Agriculture',
        'Lot' => 'Agriculture',
        'MaterialUsage' => 'Agriculture',
        'MemberPlotAssignment' => 'Agriculture',
        'PesticideActiveIngredient' => 'Agriculture',
        'PesticideCatalogVersion' => 'Agriculture',
        'PhiCalculation' => 'Agriculture',
        'ProductionUnit' => 'Agriculture',
        'TankMixCompatibilityRule' => 'Agriculture',

        // OCOP
        'ConsolidatedResult' => 'Ocop',
        'CriteriaGroup' => 'Ocop',
        'CriteriaVersion' => 'Ocop',
        'Criterion' => 'Ocop',
        'EvaluationSession' => 'Ocop',
        'EvaluatorAssignment' => 'Ocop',
        'Evidence' => 'Ocop',
        'EvidenceLink' => 'Ocop',
        'FinalDecision' => 'Ocop',
        'Indicator' => 'Ocop',
        'MandatoryCondition' => 'Ocop',
        'OcopApplication' => 'Ocop',
        'ScoringRule' => 'Ocop',
        'SelfAssessment' => 'Ocop',

        // Inventory
        'Material' => 'Inventory',
        'MaterialBatch' => 'Inventory',
        'MemberToolTracking' => 'Inventory',
        'StockCount' => 'Inventory',
        'StockIssue' => 'Inventory',
        'StockReceipt' => 'Inventory',
        'Warehouse' => 'Inventory',

        // Finance
        'AccountingPeriod' => 'Finance',
        'CashTransaction' => 'Finance',
        'DebtSettlement' => 'Finance',
        'JournalEntry' => 'Finance',
        'ReceivablePayable' => 'Finance',
        'SurplusDistributionPlan' => 'Finance',

        // Cooperative
        'CapitalContribution' => 'Cooperative',
        'Cooperative' => 'Cooperative',
        'LandContribution' => 'Cooperative',
        'Meeting' => 'Cooperative',
        'Member' => 'Cooperative',
        'Vote' => 'Cooperative',

        // Identity & System
        'PasswordResetRequest' => 'Identity',
        'Role' => 'Identity',
        'SystemBackup' => 'Identity',
        'SystemSetting' => 'Identity',
        'User' => 'Identity',

        // Product
        'Product' => 'Product',

        // Report
        'GeneratedDocument' => 'Report',
    ];

    private const SENSITIVE_KEY_PATTERNS = [
        'password',
        'secret',
        'access_token',
        'refresh_token',
        'remember_token',
        'api_key',
        'private_key',
        'temporary_password',
        'plain_text_token',
    ];

    public static function isCriticalAction(string $action): bool
    {
        return in_array(strtoupper($action), self::CRITICAL_TRANSACTIONAL_ACTIONS, true);
    }

    public static function classifySeverity(string $action): string
    {
        $normalized = strtoupper($action);

        if (
            str_starts_with($normalized, 'SECURITY_ALERT') ||
            in_array($normalized, self::SECURITY_ACTIONS, true)
        ) {
            return 'SECURITY';
        }

        if (in_array($normalized, self::CRITICAL_TRANSACTIONAL_ACTIONS, true)) {
            return 'CRITICAL';
        }

        foreach (['REVERSED', 'VOIDED', 'AMENDED', 'REJECTED', 'SUSPENDED', 'TERMINATED', 'DELETED', 'VIOLATION', 'EXCEEDED', 'RETURNED', 'CANCELLED', 'LOCKED', 'FORCED', 'DEACTIVATED'] as $warnToken) {
            if (str_contains($normalized, $warnToken)) {
                return 'WARNING';
            }
        }

        return 'INFO';
    }

    public static function classifyModule(string $entityType, string $action = ''): string
    {
        if (isset(self::ENTITY_MODULE_MAP[$entityType])) {
            return self::ENTITY_MODULE_MAP[$entityType];
        }

        $act = strtoupper($action);
        if (str_starts_with($act, 'SECURITY_') || str_starts_with($act, 'AUTH_') || str_starts_with($act, 'ROLE_') || str_starts_with($act, 'USER_') || str_starts_with($act, 'SYSTEM_')) {
            return 'Identity';
        }
        if (str_starts_with($act, 'OCOP_') || str_starts_with($act, 'EVIDENCE_') || str_starts_with($act, 'CRITERIA_') || str_starts_with($act, 'EVALUAT')) {
            return 'Ocop';
        }
        if (str_starts_with($act, 'CASH_') || str_starts_with($act, 'JOURNAL_') || str_starts_with($act, 'ACCOUNTING_') || str_starts_with($act, 'DEBT_') || str_starts_with($act, 'SURPLUS_')) {
            return 'Finance';
        }
        if (str_starts_with($act, 'STOCK_') || str_starts_with($act, 'MATERIAL_') || str_starts_with($act, 'WAREHOUSE_')) {
            return 'Inventory';
        }
        if (str_starts_with($act, 'FARM') || str_starts_with($act, 'HARVEST') || str_starts_with($act, 'LOT_') || str_starts_with($act, 'PHI_') || str_starts_with($act, 'CROP_') || str_starts_with($act, 'AGROCHEM_')) {
            return 'Agriculture';
        }
        if (str_starts_with($act, 'MEMBER_') || str_starts_with($act, 'CAPITAL_') || str_starts_with($act, 'LAND_') || str_starts_with($act, 'COOPERATIVE_')) {
            return 'Cooperative';
        }
        if (str_starts_with($act, 'PRODUCT_')) {
            return 'Product';
        }
        if (str_starts_with($act, 'DOCUMENT_') || str_starts_with($act, 'CERTIFICATE_') || str_starts_with($act, 'REPORT_')) {
            return 'Report';
        }

        return 'System';
    }

    /**
     * @return array<int, string>
     */
    public static function entityTypesForModule(string $module): array
    {
        $matched = [];
        foreach (self::ENTITY_MODULE_MAP as $entityType => $mappedModule) {
            if (strcasecmp($mappedModule, $module) === 0) {
                $matched[] = $entityType;
            }
        }

        return $matched;
    }

    /**
     * @return array<int, string>
     */
    public static function allModules(): array
    {
        return ['Agriculture', 'Ocop', 'Finance', 'Inventory', 'Cooperative', 'Identity', 'Product', 'Report'];
    }

    /**
     * Recursively redact credentials, tokens, and secrets before exposing audit payloads.
     */
    public static function sanitizePayload(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }

        $sanitized = [];
        foreach ($value as $key => $item) {
            if (is_string($key) && self::isSensitiveKey($key)) {
                $sanitized[$key] = '[REDACTED]';
                continue;
            }
            $sanitized[$key] = is_array($item) ? self::sanitizePayload($item) : $item;
        }

        return $sanitized;
    }

    private static function isSensitiveKey(string $key): bool
    {
        $lower = strtolower($key);
        foreach (self::SENSITIVE_KEY_PATTERNS as $pattern) {
            if (str_contains($lower, $pattern)) {
                return true;
            }
        }

        return false;
    }
}
