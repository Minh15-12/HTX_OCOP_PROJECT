<?php

use App\Shared\Presentation\Http\Controllers\HealthController;
use Illuminate\Support\Facades\Route;
use Modules\Agriculture\Presentation\Http\Controllers\AgrochemicalCatalogController;
use Modules\Agriculture\Presentation\Http\Controllers\TankMixRecipeController;
use Modules\Agriculture\Presentation\Http\Controllers\CropController;
use Modules\Agriculture\Presentation\Http\Controllers\CropSeasonController;
use Modules\Agriculture\Presentation\Http\Controllers\FarmingLogController;
use Modules\Agriculture\Presentation\Http\Controllers\FarmPlotController;
use Modules\Agriculture\Presentation\Http\Controllers\HarvestController;
use Modules\Agriculture\Presentation\Http\Controllers\LotController;
use Modules\Agriculture\Presentation\Http\Controllers\MaterialUsageController;
use Modules\Agriculture\Presentation\Http\Controllers\PhiCalculationController;
use Modules\Agriculture\Presentation\Http\Controllers\ProductionUnitController;
use Modules\Agriculture\Presentation\Http\Controllers\PublicTraceabilityController;
use Modules\Agriculture\Presentation\Http\Controllers\SeasonReconciliationController;
use Modules\Audit\Presentation\Http\Controllers\AuditLogController;
use Modules\Cooperative\Presentation\Http\Controllers\CapitalContributionController;
use Modules\Cooperative\Presentation\Http\Controllers\CooperativeController;
use Modules\Cooperative\Presentation\Http\Controllers\LandContributionController;
use Modules\Cooperative\Presentation\Http\Controllers\MeetingController;
use Modules\Cooperative\Presentation\Http\Controllers\MemberController;
use Modules\Cooperative\Presentation\Http\Controllers\WorkflowController;
use Modules\Finance\Presentation\Http\Controllers\AccountingController;
use Modules\Finance\Presentation\Http\Controllers\CashTransactionController;
use Modules\Finance\Presentation\Http\Controllers\ReceivablePayableController;
use Modules\Finance\Presentation\Http\Controllers\SurplusDistributionController;
use Modules\Identity\Presentation\Http\Controllers\AuthController;
use Modules\Identity\Presentation\Http\Controllers\PermissionController;
use Modules\Identity\Presentation\Http\Controllers\RoleController;
use Modules\Identity\Presentation\Http\Controllers\SystemBackupController;
use Modules\Identity\Presentation\Http\Controllers\SystemSettingController;
use Modules\Identity\Presentation\Http\Controllers\UserController;
use Modules\Inventory\Presentation\Http\Controllers\MaterialBatchController;
use Modules\Inventory\Presentation\Http\Controllers\MaterialController;
use Modules\Inventory\Presentation\Http\Controllers\MaterialReconciliationController;
use Modules\Inventory\Presentation\Http\Controllers\StockCountController;
use Modules\Inventory\Presentation\Http\Controllers\StockIssueController;
use Modules\Inventory\Presentation\Http\Controllers\StockReceiptController;
use Modules\Inventory\Presentation\Http\Controllers\ToolTrackingController;
use Modules\Inventory\Presentation\Http\Controllers\WarehouseController;
use Modules\Notification\Presentation\Http\Controllers\NotificationController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\CouncilLevelController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\CriteriaFrameworkController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\CriteriaGroupController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\CriteriaVersionController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\CriterionController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\DocumentTemplateController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\IndicatorController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\MandatoryConditionController;
use Modules\Ocop\Criteria\Presentation\Http\Controllers\ScoringRuleController;
use Modules\Ocop\Dossier\Presentation\Http\Controllers\OcopApplicationController;
use Modules\Ocop\Dossier\Presentation\Http\Controllers\SelfAssessmentController;
use Modules\Ocop\Evaluation\Presentation\Http\Controllers\ConsolidatedResultController;
use Modules\Ocop\Evaluation\Presentation\Http\Controllers\EvaluationSessionController;
use Modules\Ocop\Evaluation\Presentation\Http\Controllers\EvaluatorScoreController;
use Modules\Ocop\Evaluation\Presentation\Http\Controllers\FinalDecisionController;
use Modules\Ocop\Evidence\Presentation\Http\Controllers\EvidenceController;
use Modules\Ocop\Evidence\Presentation\Http\Controllers\EvidenceLinkController;
use Modules\Ocop\Evidence\Presentation\Http\Controllers\EvidenceVersionController;
use Modules\Product\Presentation\Http\Controllers\ProductController;
use Modules\Report\Presentation\Http\Controllers\DocumentController;
use Modules\Report\Presentation\Http\Controllers\ReportController;

/*
|--------------------------------------------------------------------------
| API v1 Routes
|--------------------------------------------------------------------------
*/

// Health Check Endpoint (Public)
Route::get('/health', [HealthController::class, 'check'])->name('api.health');

// Public Traceability Routes (Public, outside auth:sanctum)
Route::middleware('throttle:public-trace')->group(function () {
    Route::get('/public/trace/{lotId}', [PublicTraceabilityController::class, 'show'])->name('api.public.trace');
    Route::get('/trace/{lotId}', [PublicTraceabilityController::class, 'show'])->name('api.trace');
    Route::get('/crops', [CropController::class, 'index'])->name('api.crops.public-index');
});

// Cryptographically Signed Evidence & Field Log Attachment Streaming (Protected via HMAC signature and expiration timestamp)
Route::get('/ocop/evidences/{id}/file-stream', [EvidenceController::class, 'fileStream'])
    ->name('api.ocop.evidences.file-stream')
    ->middleware('signed');

Route::get('/farming-logs/attachments/{id}/file-stream', [FarmingLogController::class, 'attachmentStream'])
    ->name('api.farming-logs.attachments.stream')
    ->middleware('signed:relative');

// Authentication Routes (Public / Protected)
Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('api.auth.login');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:password-reset')->name('api.auth.forgot-password');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:password-reset')->name('api.auth.reset-password');

    Route::middleware(['auth:sanctum', 'tenant.scope'])->group(function () {
        Route::get('/me', [AuthController::class, 'me'])->name('api.auth.me');
        Route::post('/logout', [AuthController::class, 'logout'])->name('api.auth.logout');
        Route::post('/refresh', [AuthController::class, 'refresh'])->name('api.auth.refresh');
        Route::post('/change-password', [AuthController::class, 'changePassword'])->name('api.auth.change-password');
        Route::get('/2fa/status', [AuthController::class, 'twoFactorStatus'])->name('api.auth.2fa.status');
        Route::post('/2fa/setup', [AuthController::class, 'twoFactorSetup'])->name('api.auth.2fa.setup');
        Route::post('/2fa/confirm', [AuthController::class, 'twoFactorConfirm'])->name('api.auth.2fa.confirm');
        Route::post('/2fa/disable', [AuthController::class, 'twoFactorDisable'])->name('api.auth.2fa.disable');
    });
});

// Protected Business Routes
Route::middleware(['auth:sanctum', 'tenant.scope', 'password.changed'])->group(function () {
    // Identity & User Management
    Route::get('/users', [UserController::class, 'index'])->name('api.users.index');
    Route::post('/users', [UserController::class, 'store'])->name('api.users.store');
    Route::get('/users/password-reset-requests', [UserController::class, 'passwordResetRequests'])->name('api.users.password-reset-requests.index');
    Route::patch('/users/password-reset-requests/{requestId}/dismiss', [UserController::class, 'dismissPasswordResetRequest'])->name('api.users.password-reset-requests.dismiss');
    Route::post('/users/{id}/reset-password', [UserController::class, 'resetPassword'])->name('api.users.reset-password');
    Route::put('/users/{id}', [UserController::class, 'update'])->name('api.users.update');
    Route::patch('/users/{id}/status', [UserController::class, 'toggleStatus'])->name('api.users.status');

    // Role & Permission Management APIs
    Route::get('/roles', [RoleController::class, 'index'])->name('api.roles.index');
    Route::post('/roles', [RoleController::class, 'store'])->name('api.roles.store');
    Route::get('/roles/{id}', [RoleController::class, 'show'])->name('api.roles.show');
    Route::put('/roles/{id}', [RoleController::class, 'update'])->name('api.roles.update');
    Route::put('/roles/{id}/permissions', [RoleController::class, 'updatePermissions'])->name('api.roles.permissions.update');

    Route::get('/permissions', [PermissionController::class, 'index'])->name('api.permissions.index');

    // System Settings & Security APIs
    Route::get('/system-settings', [SystemSettingController::class, 'show'])->name('api.system-settings.show');
    Route::put('/system-settings', [SystemSettingController::class, 'update'])->name('api.system-settings.update');

    // System Backup & Restore APIs (SYSTEM_ADMIN only)
    Route::get('/system/backups', [SystemBackupController::class, 'index'])->name('api.system.backups.index');
    Route::post('/system/backups', [SystemBackupController::class, 'store'])->name('api.system.backups.store');
    Route::get('/system/backups/{filename}/download', [SystemBackupController::class, 'download'])->name('api.system.backups.download');
    Route::post('/system/backups/{filename}/restore', [SystemBackupController::class, 'restore'])->name('api.system.backups.restore');

    // 4-Level Approval Workflow Engine APIs
    Route::get('/workflows', [WorkflowController::class, 'index'])->name('api.workflows.index');
    Route::get('/workflows/{entityType}/{entityId}', [WorkflowController::class, 'show'])->name('api.workflows.show');
    Route::post('/workflows/advance', [WorkflowController::class, 'advance'])->middleware('idempotency')->name('api.workflows.advance');
    Route::post('/workflows/reject', [WorkflowController::class, 'reject'])->middleware('idempotency')->name('api.workflows.reject');

    // Cooperative Master Data Management
    Route::get('/cooperatives/my-cooperative', [CooperativeController::class, 'showMyCooperative'])->name('api.cooperative.show');
    Route::put('/cooperatives/my-cooperative', [CooperativeController::class, 'updateMyCooperative'])->name('api.cooperative.update');

    // Member Management Module Routes (Section 10 of 12_API_SPECIFICATION.md)
    Route::get('/members', [MemberController::class, 'index'])->name('api.members.index');
    Route::post('/members', [MemberController::class, 'store'])->name('api.members.store');
    Route::get('/members/{id}', [MemberController::class, 'show'])->name('api.members.show');
    Route::patch('/members/{id}', [MemberController::class, 'update'])->name('api.members.update');
    Route::delete('/members/{id}', [MemberController::class, 'destroy'])->name('api.members.destroy');
    Route::post('/members/{id}/approve', [MemberController::class, 'approve'])->name('api.members.approve');
    Route::post('/members/{id}/status-transitions', [MemberController::class, 'transitionStatus'])->name('api.members.status-transition');
    Route::get('/members/{id}/suggested-credit-limit', [MemberController::class, 'suggestedCreditLimit'])->name('api.members.suggested-credit-limit');

    // Capital Contribution Routes (Section 11 of 12_API_SPECIFICATION.md)
    Route::get('/capital-contributions/summary', [CapitalContributionController::class, 'summary'])->name('api.contributions.summary');
    Route::get('/capital-contributions', [CapitalContributionController::class, 'indexAll'])->name('api.contributions.index-all');
    Route::get('/members/{member_id}/capital-contributions', [CapitalContributionController::class, 'index'])->name('api.members.contributions.index');
    Route::post('/members/{member_id}/capital-contributions', [CapitalContributionController::class, 'store'])->name('api.members.contributions.store');
    Route::get('/capital-contributions/{id}', [CapitalContributionController::class, 'show'])->name('api.contributions.show');

    // Land Contribution Routes (Góp vốn quyền sử dụng đất)
    Route::get('/land-contributions', [LandContributionController::class, 'indexAll'])->name('api.land-contributions.index-all');
    Route::get('/members/{member_id}/land-contributions', [LandContributionController::class, 'indexByMember'])->name('api.members.land-contributions.index');
    Route::post('/members/{member_id}/land-contributions', [LandContributionController::class, 'storeForMember'])->name('api.members.land-contributions.store');
    Route::get('/land-contributions/{id}', [LandContributionController::class, 'show'])->name('api.land-contributions.show');
    Route::delete('/land-contributions/{id}', [LandContributionController::class, 'destroy'])->name('api.land-contributions.destroy');

    // General Assembly of Members & Voting APIs (Đại hội thành viên & Biểu quyết)
    Route::get('/meetings', [MeetingController::class, 'index'])->name('api.meetings.index');
    Route::post('/meetings', [MeetingController::class, 'store'])->name('api.meetings.store');
    Route::get('/meetings/{id}', [MeetingController::class, 'show'])->name('api.meetings.show');
    Route::patch('/meetings/{id}', [MeetingController::class, 'update'])->name('api.meetings.update');
    Route::get('/meetings/{id}/votes', [MeetingController::class, 'listVotes'])->name('api.meetings.votes.index');
    Route::post('/meetings/{id}/votes', [MeetingController::class, 'castVote'])->name('api.meetings.votes.store');
    Route::get('/meetings/{id}/resolutions-summary', [MeetingController::class, 'resolutionsSummary'])->name('api.meetings.resolutions-summary');

    // Production Unit APIs (Section 13 of 12_API_SPECIFICATION.md)
    Route::get('/production-units', [ProductionUnitController::class, 'index'])->name('api.production-units.index');
    Route::post('/production-units', [ProductionUnitController::class, 'store'])->name('api.production-units.store');
    Route::get('/production-units/{id}', [ProductionUnitController::class, 'show'])->name('api.production-units.show');
    Route::patch('/production-units/{id}', [ProductionUnitController::class, 'update'])->name('api.production-units.update');

    // Farm Plot APIs (Section 14 of 12_API_SPECIFICATION.md)
    Route::get('/farm-plots', [FarmPlotController::class, 'index'])->name('api.farm-plots.index');
    Route::get('/members/{member_id}/plots', [FarmPlotController::class, 'indexByMember'])->name('api.members.plots.index');
    Route::get('/production-units/{unit_id}/plots', [FarmPlotController::class, 'indexByUnit'])->name('api.production-units.plots.index');
    Route::post('/production-units/{unit_id}/plots', [FarmPlotController::class, 'storeInUnit'])->name('api.production-units.plots.store');
    Route::get('/farm-plots/{plot_id}', [FarmPlotController::class, 'show'])->name('api.farm-plots.show');
    Route::patch('/farm-plots/{plot_id}', [FarmPlotController::class, 'update'])->name('api.farm-plots.update');
    Route::delete('/farm-plots/{plot_id}', [FarmPlotController::class, 'destroy'])->name('api.farm-plots.destroy');
    Route::get('/farm-plots/{plot_id}/member-assignments', [FarmPlotController::class, 'listAssignments'])->name('api.farm-plots.assignments.index');
    Route::post('/farm-plots/{plot_id}/member-assignments', [FarmPlotController::class, 'assignMember'])->name('api.farm-plots.assignments.store');

    // Crop Master Data APIs
    Route::get('/crops/{id}', [CropController::class, 'show'])->name('api.crops.show');
    Route::post('/crops', [CropController::class, 'store'])->name('api.crops.store');
    Route::patch('/crops/{id}', [CropController::class, 'update'])->name('api.crops.update');
    Route::delete('/crops/{id}', [CropController::class, 'destroy'])->name('api.crops.destroy');

    // Crop Season APIs (Section 15 of 12_API_SPECIFICATION.md)
    Route::get('/crop-seasons', [CropSeasonController::class, 'index'])->name('api.crop-seasons.index');
    Route::post('/crop-seasons', [CropSeasonController::class, 'store'])->name('api.crop-seasons.store');
    Route::get('/crop-seasons/bom-presets', [CropSeasonController::class, 'bomPresets'])->name('api.crop-seasons.bom-presets');
    Route::get('/crop-seasons/{id}', [CropSeasonController::class, 'show'])->name('api.crop-seasons.show');
    Route::patch('/crop-seasons/{id}', [CropSeasonController::class, 'update'])->name('api.crop-seasons.update');
    Route::delete('/crop-seasons/{id}', [CropSeasonController::class, 'destroy'])->name('api.crop-seasons.destroy');
    Route::post('/crop-seasons/{id}/close', [CropSeasonController::class, 'close'])->name('api.crop-seasons.close');
    Route::get('/crop-seasons/{id}/plots', [CropSeasonController::class, 'plots'])->name('api.crop-seasons.plots');
    Route::post('/crop-seasons/{id}/plots', [CropSeasonController::class, 'allocatePlot'])->name('api.crop-seasons.allocate-plot');
    Route::post('/crop-seasons/{id}/plots/bulk', [CropSeasonController::class, 'bulkAllocatePlots'])->name('api.crop-seasons.bulk-allocate-plot');
    Route::delete('/crop-seasons/{id}/plots/{plotId}', [CropSeasonController::class, 'removePlot'])->name('api.crop-seasons.remove-plot');
    Route::get('/crop-seasons/{id}/boms', [CropSeasonController::class, 'boms'])->name('api.crop-seasons.boms');
    Route::post('/crop-seasons/{id}/boms', [CropSeasonController::class, 'saveBom'])->name('api.crop-seasons.save-bom');
    Route::get('/crop-seasons/{id}/supply-demand', [CropSeasonController::class, 'supplyDemand'])->name('api.crop-seasons.supply-demand');
    Route::get('/crop-seasons/{id}/material-reconciliations', [SeasonReconciliationController::class, 'index'])->name('api.crop-seasons.reconciliations.index');
    Route::post('/crop-seasons/{id}/material-reconciliations', [SeasonReconciliationController::class, 'store'])->name('api.crop-seasons.reconciliations.store');
    Route::post('/crop-seasons/{id}/freeze-logbook', [SeasonReconciliationController::class, 'freeze'])->name('api.crop-seasons.freeze-logbook');

    // Farming Log APIs (Section 16 of 12_API_SPECIFICATION.md & Improvements)
    Route::get('/farming-logs', [FarmingLogController::class, 'index'])->name('api.farming-logs.index');
    Route::get('/farming-logs/pending-summary', [FarmingLogController::class, 'pendingSummary'])->name('api.farming-logs.pending-summary');
    Route::get('/farming-logs/member-issued-materials', [FarmingLogController::class, 'memberIssuedMaterials'])->name('api.farming-logs.member-issued-materials');
    Route::post('/farming-logs', [FarmingLogController::class, 'store'])->name('api.farming-logs.store');
    Route::get('/farming-logs/banned-pesticides', [FarmingLogController::class, 'bannedPesticides'])->name('api.farming-logs.banned-pesticides');
    Route::post('/farming-logs/check-compatibility', [FarmingLogController::class, 'checkCompatibility'])->name('api.farming-logs.check-compatibility');
    Route::post('/farming-logs/batch-verify', [FarmingLogController::class, 'batchVerify'])->name('api.farming-logs.batch-verify');
    Route::post('/farming-logs/batch-sync', [FarmingLogController::class, 'batchSync'])->name('api.farming-logs.batch-sync');
    Route::get('/farming-logs/{id}', [FarmingLogController::class, 'show'])->name('api.farming-logs.show');
    Route::patch('/farming-logs/{id}', [FarmingLogController::class, 'update'])->name('api.farming-logs.update');
    Route::delete('/farming-logs/{id}', [FarmingLogController::class, 'destroy'])->name('api.farming-logs.destroy');
    Route::post('/farming-logs/{id}/verify', [FarmingLogController::class, 'verify'])->name('api.farming-logs.verify');
    Route::post('/farming-logs/{id}/reject', [FarmingLogController::class, 'reject'])->name('api.farming-logs.reject');
    Route::post('/farming-logs/{id}/unverify', [FarmingLogController::class, 'unverify'])->name('api.farming-logs.unverify');
    Route::post('/farming-logs/{id}/correct', [FarmingLogController::class, 'correct'])->name('api.farming-logs.correct');
    Route::post('/farming-logs/{id}/void', [FarmingLogController::class, 'void'])->name('api.farming-logs.void');
    Route::post('/farming-logs/{id}/amendments', [FarmingLogController::class, 'amendments'])->name('api.farming-logs.amendments.store');

    // Material Usage APIs (Section 17 of 12_API_SPECIFICATION.md)
    Route::get('/farming-logs/{log_id}/material-usages', [MaterialUsageController::class, 'indexByLog'])->name('api.farming-logs.usages.index');
    Route::post('/farming-logs/{log_id}/material-usages', [MaterialUsageController::class, 'storeInLog'])->name('api.farming-logs.usages.store');
    Route::delete('/material-usages/{id}', [MaterialUsageController::class, 'destroy'])->name('api.material-usages.destroy');

    // PHI Calculation APIs (Section 18 of 12_API_SPECIFICATION.md)
    Route::get('/farming-logs/{log_id}/phi-calculations', [PhiCalculationController::class, 'indexByLog'])->name('api.farming-logs.phi.index');
    Route::post('/farming-logs/{log_id}/phi-calculations', [PhiCalculationController::class, 'calculate'])->name('api.farming-logs.phi.calculate');
    Route::get('/phi-calculations/{id}', [PhiCalculationController::class, 'show'])->name('api.phi-calculations.show');

    // Versioned Agrochemical Catalog & ICS Policy APIs
    Route::get('/agrochemical-catalog/bundle', [AgrochemicalCatalogController::class, 'bundle'])->name('api.agrochem.bundle');
    Route::get('/agrochemical-catalog/versions', [AgrochemicalCatalogController::class, 'versions'])->name('api.agrochem.versions.index');
    Route::post('/agrochemical-catalog/versions/import-preview', [AgrochemicalCatalogController::class, 'previewImport'])->name('api.agrochem.versions.preview');
    Route::post('/agrochemical-catalog/versions', [AgrochemicalCatalogController::class, 'createVersion'])->name('api.agrochem.versions.store');
    Route::patch('/agrochemical-catalog/versions/{id}', [AgrochemicalCatalogController::class, 'updateVersion'])->name('api.agrochem.versions.update');
    Route::delete('/agrochemical-catalog/versions/{id}', [AgrochemicalCatalogController::class, 'deleteVersion'])->name('api.agrochem.versions.destroy');
    Route::post('/agrochemical-catalog/versions/{id}/ingredients', [AgrochemicalCatalogController::class, 'upsertVersionIngredient'])->name('api.agrochem.versions.ingredients.upsert');
    Route::delete('/agrochemical-catalog/versions/{id}/ingredients/{ingredientId}', [AgrochemicalCatalogController::class, 'deleteVersionIngredient'])->name('api.agrochem.versions.ingredients.destroy');
    Route::post('/agrochemical-catalog/versions/{id}/document', [AgrochemicalCatalogController::class, 'uploadVersionDocument'])->name('api.agrochem.versions.document.upload');
    Route::get('/agrochemical-catalog/versions/{id}/document', [AgrochemicalCatalogController::class, 'downloadVersionDocument'])->name('api.agrochem.versions.document.download');
    Route::post('/agrochemical-catalog/versions/{id}/publish', [AgrochemicalCatalogController::class, 'publishVersion'])->name('api.agrochem.versions.publish');
    Route::get('/agrochemical-catalog/versions/{id}/diff', [AgrochemicalCatalogController::class, 'versionDiff'])->name('api.agrochem.versions.diff');
    Route::get('/agrochemical-catalog/warehouse-audit', [AgrochemicalCatalogController::class, 'warehouseAudit'])->name('api.agrochem.warehouse-audit');
    Route::get('/agrochemical-catalog/ingredients', [AgrochemicalCatalogController::class, 'ingredients'])->name('api.agrochem.ingredients.index');
    Route::post('/agrochemical-catalog/ingredients/promote', [AgrochemicalCatalogController::class, 'promoteIngredient'])->name('api.agrochem.ingredients.promote');
    Route::patch('/agrochemical-catalog/ingredients/{id}', [AgrochemicalCatalogController::class, 'updateIngredient'])->name('api.agrochem.ingredients.update');
    Route::delete('/agrochemical-catalog/ingredients/{id}', [AgrochemicalCatalogController::class, 'deactivateIngredient'])->name('api.agrochem.ingredients.deactivate');
    Route::get('/agrochemical-catalog/rules', [AgrochemicalCatalogController::class, 'rules'])->name('api.agrochem.rules.index');
    Route::post('/agrochemical-catalog/rules', [AgrochemicalCatalogController::class, 'createRule'])->name('api.agrochem.rules.store');
    Route::patch('/agrochemical-catalog/rules/{id}', [AgrochemicalCatalogController::class, 'toggleRule'])->name('api.agrochem.rules.toggle');
    Route::get('/agrochemical-catalog/recipes', [TankMixRecipeController::class, 'index'])->name('api.agrochem.recipes.index');
    Route::post('/agrochemical-catalog/recipes', [TankMixRecipeController::class, 'store'])->name('api.agrochem.recipes.store');
    Route::patch('/agrochemical-catalog/recipes/{id}/archive', [TankMixRecipeController::class, 'archive'])->name('api.agrochem.recipes.archive');
    Route::patch('/agrochemical-catalog/recipes/{id}/restore', [TankMixRecipeController::class, 'restore'])->name('api.agrochem.recipes.restore');
    Route::get('/agriculture/ics-policy', [AgrochemicalCatalogController::class, 'showIcsPolicy'])->name('api.agriculture.ics-policy.show');
    Route::get('/agriculture/ics-policy/history', [AgrochemicalCatalogController::class, 'icsPolicyHistory'])->name('api.agriculture.ics-policy.history');
    Route::put('/agriculture/ics-policy', [AgrochemicalCatalogController::class, 'updateIcsPolicy'])->name('api.agriculture.ics-policy.update');
    Route::post('/agriculture/ics-policy/recalculate-pending', [AgrochemicalCatalogController::class, 'recalculatePendingIcs'])->name('api.agriculture.ics-policy.recalculate');

    // Harvest & Lot APIs (Section 19 of 12_API_SPECIFICATION.md)
    Route::get('/harvests', [HarvestController::class, 'index'])->name('api.harvests.index');
    Route::post('/harvests', [HarvestController::class, 'store'])->name('api.harvests.store');
    Route::get('/harvests/harvest-window', [HarvestController::class, 'harvestWindow'])->name('api.harvests.harvest-window');
    Route::post('/harvests/settle-season', [HarvestController::class, 'settleSeason'])->middleware('idempotency')->name('api.harvests.settle-season');
    Route::post('/harvests/settle-season-batch', [HarvestController::class, 'settleSeasonBatch'])->middleware('idempotency')->name('api.harvests.settle-season-batch');
    Route::get('/harvests/settlements', [HarvestController::class, 'listSettlements'])->name('api.harvests.settlements.index');
    Route::get('/harvests/{id}', [HarvestController::class, 'show'])->name('api.harvests.show');
    Route::patch('/harvests/{id}', [HarvestController::class, 'update'])->name('api.harvests.update');
    Route::delete('/harvests/{id}', [HarvestController::class, 'destroy'])->name('api.harvests.destroy');
    Route::post('/harvests/{id}/kcs/gate-check', [HarvestController::class, 'gateCheck'])->name('api.harvests.gate-check');
    Route::post('/harvests/{id}/kcs/quick-lab', [HarvestController::class, 'quickLab'])->name('api.harvests.quick-lab');
    Route::post('/harvests/{id}/kcs/grading', [HarvestController::class, 'grading'])->name('api.harvests.grading');
    Route::post('/harvests/{id}/audit-quota', [HarvestController::class, 'auditQuota'])->name('api.harvests.audit-quota');
    Route::post('/harvests/{id}/settle-supplemental', [HarvestController::class, 'settleSupplemental'])->middleware('idempotency')->name('api.harvests.settle-supplemental');

    Route::get('/lots', [LotController::class, 'index'])->name('api.lots.index');
    Route::post('/lots', [LotController::class, 'store'])->name('api.lots.store');
    Route::get('/lots/{id}', [LotController::class, 'show'])->name('api.lots.show');
    Route::get('/lots/{id}/traceability', [LotController::class, 'traceability'])->name('api.lots.traceability');
    Route::post('/lots/{id}/recall', [LotController::class, 'recall'])->name('api.lots.recall');
    Route::post('/lots/{id}/split', [LotController::class, 'split'])->name('api.lots.split');

    // Product APIs (Section 20 of 12_API_SPECIFICATION.md)
    Route::get('/products', [ProductController::class, 'index'])->name('api.products.index');
    Route::post('/products', [ProductController::class, 'store'])->name('api.products.store');
    Route::get('/products/{id}', [ProductController::class, 'show'])->name('api.products.show');
    Route::patch('/products/{id}', [ProductController::class, 'update'])->name('api.products.update');
    Route::delete('/products/{id}', [ProductController::class, 'destroy'])->name('api.products.destroy');
    Route::get('/products/{product_id}/lots', [ProductController::class, 'listLots'])->name('api.products.lots.index');
    Route::post('/products/{product_id}/lots', [ProductController::class, 'attachLot'])->name('api.products.lots.attach');
    Route::delete('/products/{product_id}/lots/{lot_id}', [ProductController::class, 'detachLot'])->name('api.products.lots.detach');

    // Warehouse Management APIs (Multi-warehouse support)
    Route::get('/warehouses', [WarehouseController::class, 'index'])->name('api.warehouses.index');
    Route::post('/warehouses', [WarehouseController::class, 'store'])->name('api.warehouses.store');
    Route::get('/warehouses/{id}', [WarehouseController::class, 'show'])->name('api.warehouses.show');
    Route::patch('/warehouses/{id}', [WarehouseController::class, 'update'])->name('api.warehouses.update');
    Route::delete('/warehouses/{id}', [WarehouseController::class, 'destroy'])->name('api.warehouses.destroy');

    // Material Master Data APIs (Section 21 of 12_API_SPECIFICATION.md)
    Route::get('/materials', [MaterialController::class, 'index'])->name('api.materials.index');
    Route::post('/materials', [MaterialController::class, 'store'])->name('api.materials.store');
    Route::get('/materials/{id}', [MaterialController::class, 'show'])->name('api.materials.show');
    Route::patch('/materials/{id}', [MaterialController::class, 'update'])->name('api.materials.update');

    // Material Batches FEFO APIs
    Route::get('/material-batches', [MaterialBatchController::class, 'index'])->name('api.material-batches.index');
    Route::post('/material-batches/{id}/dispose', [MaterialBatchController::class, 'dispose'])->middleware('idempotency')->name('api.material-batches.dispose');

    // Stock Receipt APIs (Section 22 of 12_API_SPECIFICATION.md)
    Route::get('/stock-receipts', [StockReceiptController::class, 'index'])->name('api.stock-receipts.index');
    Route::post('/stock-receipts', [StockReceiptController::class, 'store'])->name('api.stock-receipts.store');
    Route::get('/stock-receipts/{id}', [StockReceiptController::class, 'show'])->name('api.stock-receipts.show');
    Route::patch('/stock-receipts/{id}', [StockReceiptController::class, 'update'])->name('api.stock-receipts.update');
    Route::delete('/stock-receipts/{id}', [StockReceiptController::class, 'destroy'])->name('api.stock-receipts.destroy');
    Route::post('/stock-receipts/{id}/submit', [StockReceiptController::class, 'submit'])->name('api.stock-receipts.submit');
    Route::post('/stock-receipts/{id}/approve', [StockReceiptController::class, 'approve'])->middleware('idempotency')->name('api.stock-receipts.approve');
    Route::post('/stock-receipts/{id}/cancel', [StockReceiptController::class, 'cancel'])->middleware('idempotency')->name('api.stock-receipts.cancel');

    // Stock Issue APIs (Section 23 of 12_API_SPECIFICATION.md)
    Route::get('/inventory/pending-summary', [StockIssueController::class, 'pendingSummary'])->name('api.inventory.pending-summary');
    Route::get('/stock-issues', [StockIssueController::class, 'index'])->name('api.stock-issues.index');
    Route::post('/stock-issues', [StockIssueController::class, 'store'])->name('api.stock-issues.store');
    Route::get('/stock-issues/{id}', [StockIssueController::class, 'show'])->name('api.stock-issues.show');
    Route::patch('/stock-issues/{id}', [StockIssueController::class, 'update'])->name('api.stock-issues.update');
    Route::delete('/stock-issues/{id}', [StockIssueController::class, 'destroy'])->name('api.stock-issues.destroy');
    Route::post('/stock-issues/{id}/submit', [StockIssueController::class, 'submit'])->name('api.stock-issues.submit');
    Route::post('/stock-issues/{id}/approve', [StockIssueController::class, 'approve'])->middleware('idempotency')->name('api.stock-issues.approve');
    Route::post('/stock-issues/{id}/cancel', [StockIssueController::class, 'cancel'])->middleware('idempotency')->name('api.stock-issues.cancel');
    Route::get('/stock-issues/{id}/voucher-02', [StockIssueController::class, 'printVoucher02'])->name('api.stock-issues.voucher-02');
    Route::post('/stock-issues/{id}/return-packaging', [StockIssueController::class, 'returnPackaging'])->name('api.stock-issues.return-packaging');

    // Off-balance Account 005 (Tool tracking) & Material Reconciliation
    Route::get('/tool-trackings', [ToolTrackingController::class, 'index'])->name('api.tool-trackings.index');
    Route::post('/tool-trackings', [ToolTrackingController::class, 'store'])->name('api.tool-trackings.store');
    Route::get('/tool-trackings/{id}', [ToolTrackingController::class, 'show'])->name('api.tool-trackings.show');
    Route::patch('/tool-trackings/{id}', [ToolTrackingController::class, 'update'])->name('api.tool-trackings.update');
    Route::patch('/tool-trackings/{id}/status', [ToolTrackingController::class, 'updateStatus'])->name('api.tool-trackings.status');
    Route::get('/inventory/reconciliation', [MaterialReconciliationController::class, 'reconcile'])->name('api.inventory.reconciliation');
    Route::get('/inventory/reconciliation/evidence', [MaterialReconciliationController::class, 'evidence'])->name('api.inventory.reconciliation.evidence');

    // Stock Count APIs (Section 24 of 12_API_SPECIFICATION.md)
    Route::get('/stock-counts', [StockCountController::class, 'index'])->name('api.stock-counts.index');
    Route::post('/stock-counts', [StockCountController::class, 'store'])->name('api.stock-counts.store');
    Route::get('/stock-counts/{id}', [StockCountController::class, 'show'])->name('api.stock-counts.show');
    Route::patch('/stock-counts/{id}', [StockCountController::class, 'update'])->name('api.stock-counts.update');
    Route::delete('/stock-counts/{id}', [StockCountController::class, 'destroy'])->name('api.stock-counts.destroy');
    Route::post('/stock-counts/{id}/complete', [StockCountController::class, 'complete'])->name('api.stock-counts.complete');
    Route::post('/stock-counts/{id}/approve', [StockCountController::class, 'approve'])->middleware('idempotency')->name('api.stock-counts.approve');
    Route::post('/stock-counts/{id}/cancel', [StockCountController::class, 'cancel'])->middleware('idempotency')->name('api.stock-counts.cancel');

    // Cash Transaction APIs (Section 25 of 12_API_SPECIFICATION.md)
    Route::get('/cash-transactions', [CashTransactionController::class, 'index'])->name('api.cash-transactions.index');
    Route::post('/cash-transactions', [CashTransactionController::class, 'store'])->name('api.cash-transactions.store');
    Route::get('/cash-transactions/{id}', [CashTransactionController::class, 'show'])->name('api.cash-transactions.show');
    Route::post('/cash-transactions/{id}/approve', [CashTransactionController::class, 'approve'])->middleware('idempotency')->name('api.cash-transactions.approve');
    Route::post('/cash-transactions/{id}/post', [CashTransactionController::class, 'post'])->middleware('idempotency')->name('api.cash-transactions.post');
    Route::post('/cash-transactions/{id}/reverse', [CashTransactionController::class, 'reverse'])->middleware('idempotency')->name('api.cash-transactions.reverse');

    // TT 71/2024 Accounting Periods & Double-Entry General Journal APIs
    Route::get('/accounting-periods', [AccountingController::class, 'listPeriods'])->name('api.accounting-periods.index');
    Route::post('/accounting-periods', [AccountingController::class, 'storePeriod'])->name('api.accounting-periods.store');
    Route::post('/accounting-periods/year-end-close', [AccountingController::class, 'yearEndClose'])->middleware('idempotency')->name('api.accounting-periods.year-end-close');
    Route::get('/accounting-periods/{id}/pre-close-check', [AccountingController::class, 'preCloseCheck'])->name('api.accounting-periods.pre-close-check');
    Route::get('/accounting-periods/{id}/balances', [AccountingController::class, 'periodBalances'])->name('api.accounting-periods.balances');
    Route::post('/accounting-periods/{id}/close', [AccountingController::class, 'closePeriod'])->middleware('idempotency')->name('api.accounting-periods.close');
    Route::post('/accounting-periods/{id}/reopen', [AccountingController::class, 'reopenPeriod'])->middleware('idempotency')->name('api.accounting-periods.reopen');
    Route::post('/accounting-periods/{id}/archive', [AccountingController::class, 'archivePeriod'])->middleware('idempotency')->name('api.accounting-periods.archive');
    Route::get('/accounting-periods/{id}/archive/download', [AccountingController::class, 'downloadArchive'])->name('api.accounting-periods.archive.download');
    Route::get('/journal-entries', [AccountingController::class, 'listJournalEntries'])->name('api.journal-entries.index');

    // TT 71/2024 Accounting Books (S05/S07 Cash & Bank Book, Account Ledger) & Season Financial Report
    Route::get('/accounting-books/cash-book', [AccountingController::class, 'cashBookLedger'])->name('api.accounting-books.cash-book');
    Route::get('/accounting-books/account-ledger', [AccountingController::class, 'accountLedger'])->name('api.accounting-books.account-ledger');
    Route::get('/accounting-books/season-financial', [AccountingController::class, 'seasonFinancialSummary'])->name('api.accounting-books.season-financial');

    // Receivable / Payable APIs (Section 26 of 12_API_SPECIFICATION.md)
    Route::get('/receivable-payables/summary', [ReceivablePayableController::class, 'summary'])->name('api.receivable-payables.summary');
    Route::get('/receivable-payables', [ReceivablePayableController::class, 'index'])->name('api.receivable-payables.index');
    Route::post('/receivable-payables', [ReceivablePayableController::class, 'store'])->name('api.receivable-payables.store');
    Route::get('/receivable-payables/{id}', [ReceivablePayableController::class, 'show'])->name('api.receivable-payables.show');
    Route::patch('/receivable-payables/{id}', [ReceivablePayableController::class, 'update'])->name('api.receivable-payables.update');

    // Debt Settlement APIs (Section 27 of 12_API_SPECIFICATION.md)
    Route::get('/receivable-payables/{debt_id}/settlements', [ReceivablePayableController::class, 'listSettlements'])->name('api.receivable-payables.settlements.index');
    Route::post('/receivable-payables/{debt_id}/settlements', [ReceivablePayableController::class, 'createSettlement'])->middleware('idempotency')->name('api.receivable-payables.settlements.store');
    Route::post('/receivable-payables/harvest-settlements', [ReceivablePayableController::class, 'processHarvestSettlement'])->middleware('idempotency')->name('api.receivable-payables.harvest-settlement');

    // Surplus Distribution Plan APIs (Section 28 of 12_API_SPECIFICATION.md)
    Route::get('/surplus-distribution-plans/preview', [SurplusDistributionController::class, 'preview'])->name('api.surplus.plans.preview');
    Route::get('/surplus-distribution-plans/my-allocations', [SurplusDistributionController::class, 'myAllocations'])->name('api.surplus.plans.my-allocations');
    Route::get('/surplus-distribution-plans', [SurplusDistributionController::class, 'index'])->name('api.surplus.plans.index');
    Route::post('/surplus-distribution-plans', [SurplusDistributionController::class, 'store'])->name('api.surplus.plans.store');
    Route::get('/surplus-distribution-plans/{id}', [SurplusDistributionController::class, 'show'])->name('api.surplus.plans.show');
    Route::put('/surplus-distribution-plans/{id}', [SurplusDistributionController::class, 'update'])->name('api.surplus.plans.update');
    Route::post('/surplus-distribution-plans/{id}/recalculate', [SurplusDistributionController::class, 'recalculate'])->name('api.surplus.plans.recalculate');
    Route::post('/surplus-distribution-plans/{id}/submit', [SurplusDistributionController::class, 'submit'])->name('api.surplus.plans.submit');
    Route::post('/surplus-distribution-plans/{id}/approve', [SurplusDistributionController::class, 'approve'])->middleware('idempotency')->name('api.surplus.plans.approve');
    Route::post('/surplus-distribution-plans/{id}/reject', [SurplusDistributionController::class, 'reject'])->name('api.surplus.plans.reject');
    Route::post('/surplus-distribution-plans/{id}/cancel', [SurplusDistributionController::class, 'cancel'])->name('api.surplus.plans.cancel');
    Route::post('/surplus-distribution-plans/{id}/execute', [SurplusDistributionController::class, 'execute'])->middleware('idempotency')->name('api.surplus.plans.execute');
    Route::post('/surplus-distribution-plans/{id}/resolution-document', [SurplusDistributionController::class, 'uploadResolutionDocument'])->name('api.surplus.plans.resolution.upload');
    Route::get('/surplus-distribution-plans/{id}/resolution-document', [SurplusDistributionController::class, 'downloadResolutionDocument'])->name('api.surplus.plans.resolution.download');

    // OCOP Criteria Engine APIs (Section 29 of 12_API_SPECIFICATION.md)
    Route::get('/ocop/council-levels', [CouncilLevelController::class, 'index'])->name('api.ocop.council-levels.index');
    Route::get('/ocop/criteria-frameworks', [CriteriaFrameworkController::class, 'index'])->name('api.ocop.criteria-frameworks.index');
    Route::post('/ocop/criteria-frameworks', [CriteriaFrameworkController::class, 'store'])->name('api.ocop.criteria-frameworks.store');
    Route::get('/ocop/criteria-frameworks/{id}', [CriteriaFrameworkController::class, 'show'])->name('api.ocop.criteria-frameworks.show');
    Route::patch('/ocop/criteria-frameworks/{id}', [CriteriaFrameworkController::class, 'update'])->name('api.ocop.criteria-frameworks.update');
    Route::post('/ocop/criteria-frameworks/{id}/publish', [CriteriaFrameworkController::class, 'publish'])->name('api.ocop.criteria-frameworks.publish');
    Route::post('/ocop/criteria-frameworks/{id}/archive', [CriteriaFrameworkController::class, 'archive'])->name('api.ocop.criteria-frameworks.archive');
    Route::delete('/ocop/criteria-frameworks/{id}', [CriteriaFrameworkController::class, 'destroy'])->name('api.ocop.criteria-frameworks.destroy');
    Route::get('/ocop/criteria-versions', [CriteriaVersionController::class, 'index'])->name('api.ocop.criteria-versions.index');
    Route::post('/ocop/criteria-versions', [CriteriaVersionController::class, 'store'])->name('api.ocop.criteria-versions.store');
    Route::post('/ocop/criteria-versions/import-document', [CriteriaVersionController::class, 'importDocument'])
        ->middleware('throttle:exports')
        ->name('api.ocop.criteria-versions.import-document');
    Route::post('/ocop/criteria-versions/import-document/preview', [CriteriaVersionController::class, 'previewImportDocument'])
        ->middleware('throttle:exports')
        ->name('api.ocop.criteria-versions.import-document.preview');
    Route::post('/ocop/criteria-versions/import-document/batch', [CriteriaVersionController::class, 'importBatchDocument'])
        ->middleware('throttle:exports')
        ->name('api.ocop.criteria-versions.import-document.batch');
    Route::get('/ocop/criteria-versions/{id}/source-document', [CriteriaVersionController::class, 'sourceDocument'])
        ->middleware('throttle:exports')
        ->name('api.ocop.criteria-versions.source-document');
    Route::get('/ocop/criteria-versions/{id}', [CriteriaVersionController::class, 'show'])->name('api.ocop.criteria-versions.show');
    Route::patch('/ocop/criteria-versions/{id}', [CriteriaVersionController::class, 'update'])->name('api.ocop.criteria-versions.update');
    Route::post('/ocop/criteria-versions/{id}/publish', [CriteriaVersionController::class, 'publish'])->name('api.ocop.criteria-versions.publish');
    Route::post('/ocop/criteria-versions/{id}/clone', [CriteriaVersionController::class, 'clone'])->name('api.ocop.criteria-versions.clone');
    Route::get('/ocop/criteria-versions/{id}/document-templates', [DocumentTemplateController::class, 'index'])
        ->name('api.ocop.criteria-versions.document-templates.index');
    Route::post('/ocop/criteria-versions/{id}/document-templates', [DocumentTemplateController::class, 'store'])
        ->middleware('throttle:exports')
        ->name('api.ocop.criteria-versions.document-templates.store');
    Route::delete('/ocop/criteria-versions/{id}/document-templates/{templateId}', [DocumentTemplateController::class, 'destroy'])
        ->name('api.ocop.criteria-versions.document-templates.destroy');
    Route::post('/ocop/criteria-versions/{id}/archive', [CriteriaVersionController::class, 'archive'])->name('api.ocop.criteria-versions.archive');
    Route::delete('/ocop/criteria-versions/{id}', [CriteriaVersionController::class, 'destroy'])->name('api.ocop.criteria-versions.destroy');
    Route::get('/ocop/criteria-versions/{versionId}/groups', [CriteriaGroupController::class, 'indexByVersion'])->name('api.ocop.criteria-versions.groups.index');
    Route::post('/ocop/criteria-versions/{versionId}/groups', [CriteriaGroupController::class, 'storeInVersion'])->name('api.ocop.criteria-versions.groups.store');
    Route::patch('/ocop/criteria-groups/{id}', [CriteriaGroupController::class, 'update'])->name('api.ocop.criteria-groups.update');
    Route::delete('/ocop/criteria-groups/{id}', [CriteriaGroupController::class, 'destroy'])->name('api.ocop.criteria-groups.destroy');
    Route::get('/ocop/criteria-groups/{groupId}/criteria', [CriterionController::class, 'indexByGroup'])->name('api.ocop.criteria-groups.criteria.index');
    Route::post('/ocop/criteria-groups/{groupId}/criteria', [CriterionController::class, 'storeInGroup'])->name('api.ocop.criteria-groups.criteria.store');
    Route::patch('/ocop/criteria/{id}', [CriterionController::class, 'update'])->name('api.ocop.criteria.update');
    Route::delete('/ocop/criteria/{id}', [CriterionController::class, 'destroy'])->name('api.ocop.criteria.destroy');
    Route::get('/ocop/criteria/{criterionId}/indicators', [IndicatorController::class, 'indexByCriterion'])->name('api.ocop.criteria.indicators.index');
    Route::post('/ocop/criteria/{criterionId}/indicators', [IndicatorController::class, 'storeInCriterion'])->name('api.ocop.criteria.indicators.store');
    Route::patch('/ocop/indicators/{id}', [IndicatorController::class, 'update'])->name('api.ocop.indicators.update');
    Route::delete('/ocop/indicators/{id}', [IndicatorController::class, 'destroy'])->name('api.ocop.indicators.destroy');
    Route::patch('/ocop/criteria-versions/{versionId}/groups/{groupId}', [CriteriaGroupController::class, 'updateInVersion'])->name('api.ocop.criteria-versions.groups.update');
    Route::delete('/ocop/criteria-versions/{versionId}/groups/{groupId}', [CriteriaGroupController::class, 'destroyInVersion'])->name('api.ocop.criteria-versions.groups.destroy');
    Route::patch('/ocop/criteria-groups/{groupId}/criteria/{criterionId}', [CriterionController::class, 'updateInGroup'])->name('api.ocop.criteria-groups.criteria.update');
    Route::delete('/ocop/criteria-groups/{groupId}/criteria/{criterionId}', [CriterionController::class, 'destroyInGroup'])->name('api.ocop.criteria-groups.criteria.destroy');

    // Quy tắc chấm điểm & điều kiện bắt buộc của phiên bản tiêu chí (Version Builder)
    Route::get('/ocop/criteria-versions/{versionId}/scoring-rules', [ScoringRuleController::class, 'index'])->name('api.ocop.criteria-versions.scoring-rules.index');
    Route::post('/ocop/criteria-versions/{versionId}/scoring-rules', [ScoringRuleController::class, 'store'])->name('api.ocop.criteria-versions.scoring-rules.store');
    Route::patch('/ocop/scoring-rules/{id}', [ScoringRuleController::class, 'update'])->name('api.ocop.scoring-rules.update');
    Route::delete('/ocop/scoring-rules/{id}', [ScoringRuleController::class, 'destroy'])->name('api.ocop.scoring-rules.destroy');
    Route::get('/ocop/criteria-versions/{versionId}/mandatory-conditions', [MandatoryConditionController::class, 'index'])->name('api.ocop.criteria-versions.mandatory-conditions.index');
    Route::post('/ocop/criteria-versions/{versionId}/mandatory-conditions', [MandatoryConditionController::class, 'store'])->name('api.ocop.criteria-versions.mandatory-conditions.store');
    Route::patch('/ocop/mandatory-conditions/{id}', [MandatoryConditionController::class, 'update'])->name('api.ocop.mandatory-conditions.update');
    Route::delete('/ocop/mandatory-conditions/{id}', [MandatoryConditionController::class, 'destroy'])->name('api.ocop.mandatory-conditions.destroy');

    // OCOP Application & Self-Assessment APIs (Section 30 of 12_API_SPECIFICATION.md)
    Route::get('/ocop/applications', [OcopApplicationController::class, 'index'])->name('api.ocop.applications.index');
    Route::post('/ocop/applications', [OcopApplicationController::class, 'store'])->name('api.ocop.applications.store');
    Route::get('/ocop/applications/{id}', [OcopApplicationController::class, 'show'])->name('api.ocop.applications.show');
    Route::patch('/ocop/applications/{id}', [OcopApplicationController::class, 'update'])->name('api.ocop.applications.update');
    Route::get('/ocop/applications/{id}/score-suggestions', [OcopApplicationController::class, 'scoreSuggestions'])->name('api.ocop.applications.score-suggestions');
    Route::get('/ocop/applications/{id}/self-assessments', [SelfAssessmentController::class, 'index'])->name('api.ocop.applications.self-assessments.index');
    Route::post('/ocop/applications/{id}/self-assessments', [SelfAssessmentController::class, 'store'])->name('api.ocop.applications.self-assessments.store');
    Route::post('/ocop/applications/{id}/ready-for-submission', [OcopApplicationController::class, 'readyForSubmission'])->name('api.ocop.applications.ready-for-submission');
    Route::post('/ocop/applications/{id}/submit', [OcopApplicationController::class, 'submit'])
        ->middleware('idempotency')
        ->name('api.ocop.applications.submit');
    Route::post('/ocop/applications/{id}/sync-snapshots', [OcopApplicationController::class, 'syncSnapshots'])->name('api.ocop.applications.sync-snapshots');
    Route::patch('/ocop/applications/{id}/checklist', [OcopApplicationController::class, 'updateChecklist'])->name('api.ocop.applications.checklist');
    Route::get('/ocop/applications/{applicationId}/documents/export', [DocumentController::class, 'exportDocument'])
        ->middleware('throttle:exports')
        ->name('api.ocop.documents.export');
    Route::delete('/ocop/applications/{id}', [OcopApplicationController::class, 'destroy'])->name('api.ocop.applications.destroy');

    // OCOP Evidence Management APIs (Section 31 of 12_API_SPECIFICATION.md)
    Route::get('/ocop/evidences', [EvidenceController::class, 'index'])->name('api.ocop.evidences.index');
    Route::get('/ocop/evidences/summary', [EvidenceController::class, 'summary'])->name('api.ocop.evidences.summary');
    Route::post('/ocop/evidences', [EvidenceController::class, 'store'])->name('api.ocop.evidences.store');
    Route::put('/ocop/criteria-versions/{versionId}/evidence-checklist-schema', [EvidenceController::class, 'updateChecklistSchema'])->name('api.ocop.criteria-versions.evidence-schema.update');
    Route::get('/ocop/applications/{applicationId}/evidences', [EvidenceController::class, 'indexByApplication'])->name('api.ocop.applications.evidences.index');
    Route::post('/ocop/applications/{applicationId}/evidences', [EvidenceController::class, 'storeInApplication'])->name('api.ocop.applications.evidences.store');
    Route::post('/ocop/applications/{applicationId}/evidences/attach', [EvidenceController::class, 'attachFromVault'])->name('api.ocop.applications.evidences.attach');
    Route::post('/ocop/applications/{applicationId}/extract-evidence', [EvidenceController::class, 'extractInternal'])->name('api.ocop.applications.evidences.extract');
    Route::get('/ocop/evidences/{id}', [EvidenceController::class, 'show'])->name('api.ocop.evidences.show');
    Route::patch('/ocop/evidences/{id}', [EvidenceController::class, 'updateMetadata'])->name('api.ocop.evidences.update');
    Route::get('/ocop/evidences/{id}/download', [EvidenceController::class, 'downloadUrl'])->name('api.ocop.evidences.download');
    Route::post('/ocop/evidences/{id}/versions', [EvidenceVersionController::class, 'replaceVersion'])->name('api.ocop.evidences.versions.store');
    Route::post('/ocop/evidences/{id}/links', [EvidenceLinkController::class, 'linkToIndicator'])->name('api.ocop.evidences.links.store');
    Route::delete('/ocop/evidences/{id}/links/{indicatorId}', [EvidenceLinkController::class, 'unlinkFromIndicator'])->name('api.ocop.evidences.links.destroy');
    Route::post('/ocop/evidences/{id}/verify', [EvidenceController::class, 'verify'])->name('api.ocop.evidences.verify');
    Route::delete('/ocop/evidences/{id}', [EvidenceController::class, 'destroy'])->name('api.ocop.evidences.destroy');

    // OCOP Evaluation Sessions, Scoring & Decisions (Section 32 of 12_API_SPECIFICATION.md)
    Route::get('/ocop/evaluation-sessions', [EvaluationSessionController::class, 'index'])->name('api.ocop.evaluation-sessions.index');
    Route::post('/ocop/evaluation-sessions', [EvaluationSessionController::class, 'store'])->name('api.ocop.evaluation-sessions.store');
    Route::get('/ocop/evaluation-sessions/{id}', [EvaluationSessionController::class, 'show'])->name('api.ocop.evaluation-sessions.show');
    Route::patch('/ocop/evaluation-sessions/{id}', [EvaluationSessionController::class, 'update'])->name('api.ocop.evaluation-sessions.update');
    Route::post('/ocop/evaluation-sessions/{id}/assignments', [EvaluationSessionController::class, 'assignEvaluators'])->name('api.ocop.evaluation-sessions.assignments.store');
    Route::get('/ocop/evaluation-sessions/{id}/assignments', [EvaluationSessionController::class, 'listAssignments'])->name('api.ocop.evaluation-sessions.assignments.index');
    Route::get('/ocop/evaluation-sessions/{sessionId}/scores', [EvaluatorScoreController::class, 'index'])->name('api.ocop.evaluation-sessions.scores.index');
    Route::post('/ocop/evaluation-sessions/{sessionId}/scores', [EvaluatorScoreController::class, 'store'])->name('api.ocop.evaluation-sessions.scores.store');
    Route::post('/ocop/evaluation-scores/{id}/lock', [EvaluatorScoreController::class, 'lock'])->name('api.ocop.evaluation-scores.lock');
    Route::post('/ocop/evaluation-sessions/{id}/consolidate', [ConsolidatedResultController::class, 'consolidate'])->name('api.ocop.evaluation-sessions.consolidate');
    Route::get('/ocop/evaluation-sessions/{id}/consolidation', [ConsolidatedResultController::class, 'show'])->name('api.ocop.evaluation-sessions.consolidation');
    Route::get('/ocop/decisions', [FinalDecisionController::class, 'index'])->name('api.ocop.decisions.index');
    Route::get('/ocop/applications/{applicationId}/decision', [FinalDecisionController::class, 'show'])->name('api.ocop.applications.decision.show');
    Route::post('/ocop/applications/{applicationId}/approve', [FinalDecisionController::class, 'approve'])
        ->middleware('idempotency')
        ->name('api.ocop.applications.approve');
    Route::post('/ocop/applications/{applicationId}/reject', [FinalDecisionController::class, 'reject'])
        ->middleware('idempotency')
        ->name('api.ocop.applications.reject');

    // Audit Query & Traceability APIs (Section 33 of 12_API_SPECIFICATION.md)
    Route::get('/audit-logs', [AuditLogController::class, 'index'])->name('api.audit-logs.index');
    Route::get('/audit-logs/summary', [AuditLogController::class, 'summary'])->name('api.audit-logs.summary');
    Route::get('/audit-logs/verify/hash-chain', [AuditLogController::class, 'verifyHashChain'])->name('api.audit-logs.verify.hash-chain');
    Route::get('/audit-logs/trace/entity', [AuditLogController::class, 'traceEntity'])->name('api.audit-logs.trace.entity');
    Route::get('/audit-logs/trace/ocop/{applicationId}', [AuditLogController::class, 'traceOcop'])->name('api.audit-logs.trace.ocop');
    Route::get('/audit-logs/trace/member/{id}', [AuditLogController::class, 'traceMember'])->name('api.audit-logs.trace.member');
    Route::get('/audit-logs/{id}', [AuditLogController::class, 'show'])->name('api.audit-logs.show');

    // Reports & Dashboard APIs (Section 34 of 12_API_SPECIFICATION.md)
    Route::get('/reports/dashboard', [ReportController::class, 'dashboard'])->name('api.reports.dashboard');
    Route::get('/reports/financial-statements', [ReportController::class, 'financialStatements'])->name('api.reports.financial-statements');
    Route::get('/reports/ocop-analytics', [ReportController::class, 'ocopAnalytics'])->name('api.reports.ocop-analytics');
    Route::get('/reports/ocop-readiness/{applicationId}', [ReportController::class, 'ocopReadiness'])->name('api.reports.ocop-readiness');
    Route::middleware('throttle:exports')->group(function () {
        Route::get('/reports/export/members', [ReportController::class, 'exportMembers'])->name('api.reports.export.members');
        Route::get('/reports/export/cash-book', [ReportController::class, 'exportCashBook'])->name('api.reports.export.cash-book');
        Route::get('/reports/export/receivables-payables', [ReportController::class, 'exportReceivablesPayables'])->name('api.reports.export.receivables-payables');
        Route::get('/reports/export/inventory-stock', [ReportController::class, 'exportInventoryStock'])->name('api.reports.export.inventory-stock');
        Route::get('/reports/export/farming-logs', [ReportController::class, 'exportFarmingLogs'])->name('api.reports.export.farming-logs');

        // Document Generation & Certificate APIs (Section 35 of 12_API_SPECIFICATION.md)
        Route::post('/documents/generate/ocop-dossier/{applicationId}', [DocumentController::class, 'generateDossier'])->name('api.documents.generate.dossier');
        Route::post('/documents/generate/certificate/{applicationId}', [DocumentController::class, 'generateCertificate'])->name('api.documents.generate.certificate');
        Route::post('/documents/generate/form-01/{applicationId}', [DocumentController::class, 'generateForm01'])->name('api.documents.generate.form-01');
        Route::post('/documents/generate/form-02/{applicationId}', [DocumentController::class, 'generateForm02'])->name('api.documents.generate.form-02');
        Route::post('/documents/generate/form-03/{applicationId}', [DocumentController::class, 'generateForm03'])->name('api.documents.generate.form-03');
        Route::get('/documents/export-form-docx/{applicationId}/{formType}', [DocumentController::class, 'exportFormDocx'])
            ->name('api.documents.export-form-docx');
    });

    Route::get('/documents/preview/form-01/{applicationId}', [DocumentController::class, 'previewForm01'])->name('api.documents.preview.form-01');
    Route::get('/documents/preview/form-02/{applicationId}', [DocumentController::class, 'previewForm02'])->name('api.documents.preview.form-02');
    Route::get('/documents/preview/form-03/{applicationId}', [DocumentController::class, 'previewForm03'])->name('api.documents.preview.form-03');
    Route::get('/documents/{id}/download', [DocumentController::class, 'download'])->name('api.documents.download');

    // Notifications
    Route::get('/notifications', [NotificationController::class, 'index'])->name('api.notifications.index');
    Route::post('/notifications/sync-system', [NotificationController::class, 'syncSystemNotifications'])->name('api.notifications.sync-system');
    Route::post('/notifications/{id}/mark-as-read', [NotificationController::class, 'markAsRead'])->name('api.notifications.mark-as-read');
    Route::post('/notifications/mark-all-read', [NotificationController::class, 'markAllAsRead'])->name('api.notifications.mark-all-read');
});
