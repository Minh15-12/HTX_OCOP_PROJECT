<?php

namespace Modules\Agriculture\Infrastructure\Persistence\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

class FarmingLogModel extends Model
{
    use HasUuids;

    protected $table = 'farming_logs';

    protected $attributes = [
        'status' => 'SUBMITTED',
    ];

    protected $fillable = [
        'id',
        'crop_season_id',
        'catalog_version_id',
        'plot_id',
        'activity_type',
        'fertigation_method',
        'ec_solution',
        'ec_drain',
        'ph_solution',
        'tank_composition',
        'pest_target',
        'pest_density',
        'active_ingredient',
        'resistance_group',
        'material_lot_number',
        'material_export_slip_code',
        'biocontrol_agent_name',
        'biocontrol_release_rate',
        'water_volume_liters',
        'application_equipment',
        'is_phi_cleared',
        'requires_kcs_lab',
        'activity_date',
        'client_captured_at',
        'description',
        'performed_by',
        'attachment_reference',
        'material_id',
        'material_batch_number',
        'quantity_applied',
        'unit',
        'phi_days',
        'is_external_purchase',
        'gps_latitude',
        'gps_longitude',
        'client_uuid',
        'status',
        'compatibility_status',
        'compatibility_warnings',
        'conflict_acknowledged_at',
        'conflict_acknowledgement_note',
        'ics_risk_tier',
        'precheck_results',
        'ics_policy_snapshot',
        'ics_review_metadata',
        'revision_count',
        'void_reason',
        'voided_by',
        'voided_at',
        'is_backdated',
        'verified_by',
        'verified_at',
        'batch_verify_id',
        'rejection_reason',
        'hash_sha256',
        'prev_hash',
        'gps_distance_to_edge_meters',
        'is_gps_verified',
        'voice_raw_text',
        'growth_stage',
    ];

    protected $casts = [
        'activity_date' => 'date:Y-m-d',
        'client_captured_at' => 'datetime',
        'attachment_reference' => 'array',
        'tank_composition' => 'array',
        'compatibility_warnings' => 'array',
        'precheck_results' => 'array',
        'ics_policy_snapshot' => 'array',
        'ics_review_metadata' => 'array',
        'quantity_applied' => 'decimal:4',
        'ec_solution' => 'decimal:2',
        'ec_drain' => 'decimal:2',
        'ph_solution' => 'decimal:2',
        'water_volume_liters' => 'decimal:2',
        'phi_days' => 'integer',
        'revision_count' => 'integer',
        'is_phi_cleared' => 'boolean',
        'requires_kcs_lab' => 'boolean',
        'is_external_purchase' => 'boolean',
        'gps_latitude' => 'decimal:8',
        'gps_longitude' => 'decimal:8',
        'is_backdated' => 'boolean',
        'is_gps_verified' => 'boolean',
        'gps_distance_to_edge_meters' => 'decimal:2',
        'verified_at' => 'datetime',
        'conflict_acknowledged_at' => 'datetime',
        'voided_at' => 'datetime',
    ];

    public function items(): HasMany
    {
        return $this->hasMany(FarmingLogItemModel::class, 'farming_log_id');
    }

    public function catalogVersion(): BelongsTo
    {
        return $this->belongsTo(PesticideCatalogVersionModel::class, 'catalog_version_id');
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(FarmingLogRevisionModel::class, 'farming_log_id')->orderBy('version_no', 'desc');
    }

    public function amendments(): HasMany
    {
        return $this->hasMany(FarmingLogAmendmentModel::class, 'farming_log_id')->orderBy('created_at', 'desc');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(FarmingLogAttachmentModel::class, 'farming_log_id');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'verified_by');
    }

    public function voidedBy(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'voided_by');
    }

    public function cropSeason(): BelongsTo
    {
        return $this->belongsTo(CropSeasonModel::class, 'crop_season_id');
    }

    public function plot(): BelongsTo
    {
        return $this->belongsTo(FarmPlotModel::class, 'plot_id');
    }

    public function performer(): BelongsTo
    {
        return $this->belongsTo(UserModel::class, 'performed_by');
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(MaterialModel::class, 'material_id');
    }

    public function materialUsages(): HasMany
    {
        return $this->hasMany(MaterialUsageModel::class, 'farming_log_id');
    }

    public function phiCalculations(): HasMany
    {
        return $this->hasMany(PhiCalculationModel::class, 'farming_log_id');
    }
}
