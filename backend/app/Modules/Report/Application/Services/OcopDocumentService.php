<?php

namespace Modules\Report\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Dompdf\Dompdf;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Ocop\Criteria\Application\Services\DocumentTemplateService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\DocumentTemplateModel;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\FinalDecisionModel;
use Modules\Report\Infrastructure\Persistence\Models\GeneratedDocumentModel;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Settings;
use PhpOffice\PhpWord\TemplateProcessor;

class OcopDocumentService
{
    public function __construct(
        private readonly AuditService $auditService
    ) {}

    public function generateOcopDossierPdf(string $applicationId, string $requestedBy = 'SYSTEM'): GeneratedDocumentModel
    {
        $application = $this->getApplicationWithRelations($applicationId);
        $htmlContent = $this->buildDossierHtmlContent($application);

        return $this->storeGeneratedDocument(
            $application,
            'OCOP_DOSSIER',
            'OCOP-TEMPLATE-2026.V1',
            $htmlContent,
            $requestedBy
        );
    }

    public function generateForm01Html(string $applicationId, string $requestedBy = 'SYSTEM'): GeneratedDocumentModel
    {
        $application = $this->getApplicationWithRelations($applicationId);
        $htmlContent = $this->buildForm01HtmlContent($application);

        return $this->storeGeneratedDocument(
            $application,
            'OCOP_FORM_01',
            'OCOP-FORM-01-QD148.V1',
            $htmlContent,
            $requestedBy
        );
    }

    public function generateForm02Html(string $applicationId, string $requestedBy = 'SYSTEM'): GeneratedDocumentModel
    {
        $application = $this->getApplicationWithRelations($applicationId);
        $htmlContent = $this->buildForm02HtmlContent($application);

        return $this->storeGeneratedDocument(
            $application,
            'OCOP_FORM_02',
            'OCOP-FORM-02-QD148.V1',
            $htmlContent,
            $requestedBy
        );
    }

    public function generateForm03Html(string $applicationId, string $requestedBy = 'SYSTEM'): GeneratedDocumentModel
    {
        $application = $this->getApplicationWithRelations($applicationId);
        $htmlContent = $this->buildForm03HtmlContent($application);

        return $this->storeGeneratedDocument(
            $application,
            'OCOP_FORM_03',
            'OCOP-FORM-03-QD148.V1',
            $htmlContent,
            $requestedBy
        );
    }

    public function getForm01PreviewHtml(string $applicationId): string
    {
        $application = $this->getApplicationWithRelations($applicationId);

        return $this->buildForm01HtmlContent($application);
    }

    public function getForm02PreviewHtml(string $applicationId): string
    {
        $application = $this->getApplicationWithRelations($applicationId);

        return $this->buildForm02HtmlContent($application);
    }

    public function getForm03PreviewHtml(string $applicationId): string
    {
        $application = $this->getApplicationWithRelations($applicationId);

        return $this->buildForm03HtmlContent($application);
    }

    public function generateCertificatePdf(string $applicationId, string $requestedBy = 'SYSTEM'): GeneratedDocumentModel
    {
        $application = OcopApplicationModel::withoutTenantScope()
            ->with(['product', 'cooperative'])
            ->find($applicationId);

        if (!$application) {
            throw new DomainException(
                "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                'APPLICATION_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertTenantAccess($application->cooperative_id);

        $decision = FinalDecisionModel::where('application_id', $applicationId)
            ->latest('decision_date')
            ->first();

        if (!$decision || $application->status !== 'APPROVED') {
            throw new DomainException(
                'Hồ sơ OCOP chưa được cấp thẩm quyền phê duyệt chính thức (Trạng thái phải là APPROVED)',
                'APPLICATION_NOT_APPROVED',
                null,
                400
            );
        }

        // Calculate Expiration Date (36 months)
        $effectiveDate = $decision->effective_date ?? $decision->decision_date;
        $expirationDate = $effectiveDate ? $effectiveDate->addMonths(36)->format('d/m/Y') : '36 tháng';

        // Generate Certificate HTML / PDF Content
        $htmlContent = $this->buildCertificateHtmlContent($application, $decision, $expirationDate);

        $fileName = "certificate_{$application->id}_".Str::random(6).'.html';
        $storagePath = "documents/certificates/{$application->id}/{$fileName}";

        Storage::disk('local')->put($storagePath, $htmlContent);

        $checksum = hash('sha256', $htmlContent);

        $document = GeneratedDocumentModel::create([
            'id' => (string) Str::uuid(),
            'document_type' => 'OCOP_CERTIFICATE',
            'source_entity_type' => 'FinalDecision',
            'source_entity_id' => $decision->id,
            'template_version' => 'CERTIFICATE-TEMPLATE-2026.V1',
            'source_data_version' => '1.0',
            'file_reference' => $storagePath,
            'checksum' => $checksum,
            'generated_at' => now(),
        ]);

        $this->auditService->log(
            action: 'CERTIFICATE_GENERATED',
            entityType: 'GeneratedDocument',
            entityId: $document->id,
            after: $document->toArray(),
            actorId: $requestedBy,
            cooperativeId: $application->cooperative_id
        );

        return $document;
    }

    public function downloadDocument(string $documentId): array
    {
        $document = GeneratedDocumentModel::find($documentId);

        if (!$document) {
            throw new DomainException(
                "Không tìm thấy tài liệu với ID: {$documentId}",
                'DOCUMENT_NOT_FOUND',
                null,
                404
            );
        }

        $ownerCooperativeId = $this->resolveDocumentCooperativeId($document);
        $this->assertTenantAccess($ownerCooperativeId);

        $ref = (string) $document->file_reference;
        if ($ref === '' || str_contains($ref, '..') || str_starts_with($ref, '/') || str_starts_with($ref, '\\')) {
            throw new DomainException(
                'Đường dẫn tệp tài liệu không hợp lệ',
                'INVALID_DOCUMENT_PATH',
                null,
                400
            );
        }

        $disk = config('filesystems.evidence_disk', 'local');
        if (!Storage::disk($disk)->exists($ref)) {
            if (Storage::disk('local')->exists($ref)) {
                $disk = 'local';
            } else {
                throw new DomainException(
                    'Tệp tài liệu không tồn tại trên hệ thống lưu trữ',
                    'DOCUMENT_FILE_NOT_FOUND',
                    null,
                    404
                );
            }
        }

        $fullPath = $disk === 'local' ? Storage::disk('local')->path($ref) : null;
        $content = Storage::disk($disk)->get($ref);

        if (!empty($document->checksum) && preg_match('/^[a-f0-9]{64}$/i', (string) $document->checksum) === 1) {
            $actualHash = hash('sha256', (string) $content);
            if (!hash_equals(strtolower((string) $document->checksum), $actualHash)) {
                throw new DomainException(
                    'Tệp tài liệu không khớp mã băm SHA-256 toàn vẹn',
                    'DOCUMENT_CHECKSUM_MISMATCH',
                    null,
                    409
                );
            }
        }

        return [
            'document' => $document,
            'file_path' => $fullPath,
            'content' => $content,
            'mime_type' => 'text/html',
            'file_name' => basename($ref),
        ];
    }

    private function getApplicationWithRelations(string $applicationId): OcopApplicationModel
    {
        $application = OcopApplicationModel::withoutTenantScope()->with([
            'product',
            'cooperative',
            'criteriaVersion.groups.criteria.indicators',
            'selfAssessments.indicator',
            'evidences.currentVersion',
            'evidences.versions',
        ])->find($applicationId);

        if (!$application) {
            throw new DomainException(
                "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                'APPLICATION_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertTenantAccess($application->cooperative_id);

        return $application;
    }

    private function assertTenantAccess(?string $cooperativeId): void
    {
        $tenantContext = app(TenantContext::class);
        if ($tenantContext->hasTenant() && $cooperativeId !== $tenantContext->getCooperativeId()) {
            throw new DomainException(
                'Bạn không có quyền truy cập tài liệu của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }
    }

    private function resolveDocumentCooperativeId(GeneratedDocumentModel $document): ?string
    {
        if ($document->source_entity_type === 'OcopApplication') {
            return OcopApplicationModel::withoutTenantScope()
                ->where('id', $document->source_entity_id)
                ->value('cooperative_id');
        }

        if ($document->source_entity_type === 'FinalDecision') {
            $decision = FinalDecisionModel::with([
                'application' => fn ($q) => $q->withoutTenantScope(),
            ])->find($document->source_entity_id);

            return $decision?->application?->cooperative_id;
        }

        return null;
    }

    private function storeGeneratedDocument(
        OcopApplicationModel $application,
        string $documentType,
        string $templateVersion,
        string $htmlContent,
        string $requestedBy
    ): GeneratedDocumentModel {
        $prefix = strtolower(str_replace('_', '-', $documentType));
        $fileName = "{$prefix}_{$application->id}_".Str::random(6).'.html';
        $storagePath = "documents/{$prefix}/{$application->id}/{$fileName}";

        Storage::disk('local')->put($storagePath, $htmlContent);

        $checksum = hash('sha256', $htmlContent);

        $document = GeneratedDocumentModel::create([
            'id' => (string) Str::uuid(),
            'document_type' => $documentType,
            'source_entity_type' => 'OcopApplication',
            'source_entity_id' => $application->id,
            'template_version' => $templateVersion,
            'source_data_version' => '1.0',
            'file_reference' => $storagePath,
            'checksum' => $checksum,
            'generated_at' => now(),
        ]);

        $this->auditService->log(
            action: 'DOCUMENT_GENERATED',
            entityType: 'GeneratedDocument',
            entityId: $document->id,
            after: $document->toArray(),
            actorId: $requestedBy,
            cooperativeId: $application->cooperative_id
        );

        return $document;
    }

    private function gatherLiveOperationalContext(OcopApplicationModel $app): array
    {
        $coop = $app->cooperative;
        $coopId = $coop?->id ?? $app->cooperative_id;
        $legal = is_array($coop?->legal_information) ? $coop->legal_information : [];
        $contact = is_array($coop?->contact_information) ? $coop->contact_information : [];

        $areaHa = 0.0;
        $plotCount = 0;
        if ($coopId) {
            $units = ProductionUnitModel::where('cooperative_id', $coopId)->get();
            if ($units->isNotEmpty()) {
                $unitIds = $units->pluck('id');
                $plots = FarmPlotModel::whereIn('production_unit_id', $unitIds)->get();
                $plotCount = $plots->count();
                $plotArea = (float) $plots->sum('area');
                $areaHa = $plotArea > 0 ? round($plotArea, 2) : round((float) $units->sum('area'), 2);
            }
        }

        $memberCount = $coopId
            ? MemberModel::where('cooperative_id', $coopId)->where('status', 'ACTIVE')->count()
            : 0;

        $harvestKg = $coopId
            ? (float) HarvestModel::whereHas('plot.productionUnit', fn ($q) => $q->where('cooperative_id', $coopId))->sum('quantity')
            : 0.0;
        $harvestTons = round($harvestKg / 1000, 2);

        $cashIncomeVnd = $coopId
            ? (float) CashTransactionModel::withoutTenantScope()
                ->where('cooperative_id', $coopId)
                ->where('status', 'POSTED')
                ->whereIn('transaction_type', ['INCOME', 'RECEIPT', 'THU'])
                ->sum('amount')
            : 0.0;

        $address = (string) ($contact['address'] ?? '');
        $province = 'Tỉnh Lâm Đồng';
        if (preg_match('/(Tỉnh|Thành phố|TP\.?)\s+([^,]+)/ui', $address, $m)) {
            $province = trim($m[0]);
        }
        $commune = 'Xã / Phường địa phương';
        if (preg_match('/(Phường|Xã|Thị trấn)\s+([^,]+)/ui', $address, $cm)) {
            $commune = trim($cm[0]);
        }

        return [
            'coop_name' => $coop?->legal_name ?? 'Chưa cập nhật',
            'coop_short' => $coop?->display_name ?? $coop?->cooperative_code ?? 'Chưa cập nhật',
            'address' => $address ?: 'Chưa cập nhật địa chỉ',
            'province' => $province,
            'commune' => $commune,
            'phone' => $contact['phone'] ?? $contact['phone_number'] ?? 'Chưa cập nhật',
            'email' => $contact['email'] ?? 'Chưa cập nhật',
            'tax_code' => $legal['tax_code'] ?? $coop?->cooperative_code ?? 'Chưa cập nhật',
            'rep_name' => $legal['representative_name'] ?? 'Người đại diện theo pháp luật',
            'rep_title' => $legal['representative_title'] ?? 'Giám đốc Hợp tác xã',
            'license_no' => $legal['license_no'] ?? $legal['tax_code'] ?? $coop?->cooperative_code ?? 'Chưa cập nhật',
            'area_ha' => $areaHa,
            'area_display' => $areaHa > 0 ? number_format($areaHa, 2, ',', '.').' ha' : 'Chưa cập nhật vùng trồng',
            'plot_count' => $plotCount,
            'member_count' => $memberCount,
            'harvest_tons' => $harvestTons,
            'harvest_display' => $harvestTons > 0 ? number_format($harvestTons, 2, ',', '.').' tấn' : 'Chưa phát sinh sản lượng thu hoạch',
            'revenue_vnd' => $cashIncomeVnd,
            'revenue_display' => $cashIncomeVnd > 0 ? number_format($cashIncomeVnd, 0, ',', '.').' đồng' : 'Theo báo cáo tài chính TT 71/2024/TT-BTC',
        ];
    }

    private function build14EvidenceAppendixRows(OcopApplicationModel $app): array
    {
        $validEvidences = ($app->evidences ?? collect())->whereNotIn('status', ['REJECTED', 'SUPERSEDED']);
        $usedIds = [];
        $rows = [];

        // Danh mục minh chứng có thể tùy biến theo phiên bản tiêu chí (source_reference.checklist_definitions)
        $definitions = OcopReadinessService::CHECKLIST_DEFINITIONS;
        $sourceRef = is_array($app->criteriaVersion?->source_reference) ? $app->criteriaVersion->source_reference : [];
        if (!empty($sourceRef['checklist_definitions']) && is_array($sourceRef['checklist_definitions'])) {
            $definitions = array_values($sourceRef['checklist_definitions']);
        }

        foreach ($definitions as $def) {
            $matched = $validEvidences->first(function ($ev) use ($def, $usedIds) {
                if (in_array($ev->id, $usedIds, true)) {
                    return false;
                }
                if (strtoupper((string) ($ev->evidence_type ?? '')) === $def['code']) {
                    return true;
                }
                if (!empty($ev->semantic_tag) && strtoupper((string) $ev->semantic_tag) === $def['code']) {
                    return true;
                }
                $titleLower = mb_strtolower((string) ($ev->title ?? ''));
                $fileLower = mb_strtolower((string) ($ev->currentVersion?->file_name ?? ''));
                foreach ($def['keywords'] as $kw) {
                    if (str_contains($titleLower, $kw) || str_contains($fileLower, $kw)) {
                        return true;
                    }
                }

                return false;
            });

            if ($matched) {
                $usedIds[] = $matched->id;
                $checksum = (string) ($matched->currentVersion?->checksum ?? '');
                $shortHash = strlen($checksum) >= 14
                    ? substr($checksum, 0, 8).'...'.substr($checksum, -6)
                    : ($checksum ?: 'Đang kiểm chứng');
                $rows[] = [
                    'stt' => $def['stt'],
                    'code' => $def['code'],
                    'short_code' => sprintf('MC%02d', $def['stt']),
                    'label' => $def['label'],
                    'file_name' => $matched->currentVersion?->file_name ?: $matched->title,
                    'status_label' => 'ĐÃ SỐ HÓA',
                    'status_color' => 'green',
                    'hash_display' => $shortHash,
                    'full_hash' => $checksum,
                ];
            } else {
                $isOptional = $def['code'] === 'MC_14_AWARDS';
                $rows[] = [
                    'stt' => $def['stt'],
                    'code' => $def['code'],
                    'short_code' => sprintf('MC%02d', $def['stt']),
                    'label' => $def['label'],
                    'file_name' => $isOptional ? 'Không áp dụng / Chưa phát sinh' : 'Chưa đính kèm',
                    'status_label' => $isOptional ? 'TÙY CHỌN' : 'CHƯA ĐÍNH KÈM',
                    'status_color' => '#b45309',
                    'hash_display' => '-',
                    'full_hash' => '',
                ];
            }
        }

        return $rows;
    }

    public function buildForm01HtmlContent($app): string
    {
        $ctx = $this->gatherLiveOperationalContext($app);
        $coopName = htmlspecialchars($ctx['coop_name']);
        $coopShort = htmlspecialchars($ctx['coop_short']);
        $address = htmlspecialchars($ctx['address']);
        $province = htmlspecialchars($ctx['province']);
        $phone = htmlspecialchars($ctx['phone']);
        $email = htmlspecialchars($ctx['email']);
        $repName = htmlspecialchars($ctx['rep_name']);
        $repTitle = htmlspecialchars($ctx['rep_title']);
        $licenseNo = htmlspecialchars($ctx['license_no']);

        $prodName = htmlspecialchars($app->product?->product_name ?? 'Chưa cập nhật sản phẩm');
        $prodCategory = htmlspecialchars($app->product?->category ?? 'Rau, củ, quả, hạt tươi');
        $appNumber = htmlspecialchars($app->application_number ?? ('HS-OCOP-'.date('Y').'-'.substr($app->id, 0, 6)));
        $targetStar = (int) ($app->target_star ?? 4);
        $appType = strtoupper((string) ($app->application_type ?? 'NEW'));
        $dateStr = date('d/m/Y');

        $isFirst = $appType === 'NEW' ? '<strong>X</strong>' : '&nbsp;';
        $isReEval = $appType === 'RE_EVALUATION' ? '<strong>X</strong>' : '&nbsp;';
        $isUpgrade = $appType === 'UPGRADE' ? '<strong>X</strong>' : '&nbsp;';
        $is3Star = $targetStar === 3 ? '<strong>X</strong>' : '&nbsp;';
        $is4Star = $targetStar === 4 ? '<strong>X</strong>' : '&nbsp;';
        $is5Star = $targetStar >= 5 ? '<strong>X</strong>' : '&nbsp;';

        return <<<HTML
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Biểu số 01: Phiếu đăng ký đánh giá phân hạng OCOP - {$appNumber}</title>
    <style>
        body { font-family: "DejaVu Sans", "Times New Roman", serif; font-size: 13pt; line-height: 1.45; color: #111; margin: 35px 45px; }
        .header-box { display: flex; justify-content: space-between; text-align: center; margin-bottom: 25px; }
        .header-left { width: 45%; font-size: 12pt; text-transform: uppercase; font-weight: bold; }
        .header-right { width: 50%; }
        .country-title { font-size: 12pt; font-weight: bold; text-transform: uppercase; }
        .motto { font-size: 13pt; font-weight: bold; font-style: italic; border-bottom: 1px solid #111; display: inline-block; padding-bottom: 3px; margin-bottom: 5px; }
        .form-code { font-size: 11pt; font-weight: bold; color: #333; margin-top: 5px; }
        .main-title { text-align: center; font-size: 16pt; font-weight: bold; text-transform: uppercase; margin: 25px 0 10px 0; color: #004d40; }
        .sub-title { text-align: center; font-style: italic; font-size: 11pt; margin-bottom: 20px; }
        .section-title { font-weight: bold; font-size: 13pt; margin: 15px 0 8px 0; color: #1b5e20; }
        .field-row { margin: 6px 0; }
        .field-label { font-weight: bold; display: inline-block; min-width: 200px; }
        .checkbox-group { margin: 8px 0 8px 30px; }
        .checkbox-item { margin-right: 25px; }
        .boxed-list { border: 1px solid #ccc; padding: 12px 18px; margin: 10px 0; background: #fafafa; }
        .sign-table { width: 100%; margin-top: 35px; border-collapse: collapse; }
        .sign-table td { width: 50%; text-align: center; vertical-align: top; padding: 10px; }
        .receipt-box { border: 2px dashed #004d40; padding: 15px; margin-top: 30px; background: #e0f2f1; }
        .qr-badge { font-size: 10pt; color: #555; text-align: right; margin-top: 10px; }
    </style>
</head>
<body>
    <div class="header-box">
        <div class="header-left">
            {$coopName}<br>
            <strong>CHỦ THỂ THAM GIA OCOP</strong>
        </div>
        <div class="header-right">
            <div class="country-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div class="motto">Độc lập - Tự do - Hạnh phúc</div>
            <div class="form-code">Biểu số 01 (QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg)</div>
        </div>
    </div>

    <div class="main-title">PHIẾU ĐĂNG KÝ ĐÁNH GIÁ, PHÂN HẠNG SẢN PHẨM OCOP</div>
    <div class="sub-title">(Áp dụng nộp trực tiếp lên Hội đồng đánh giá, phân hạng sản phẩm OCOP cấp Tỉnh theo Quyết định 1489/QĐ-TTg)</div>

    <div style="text-align: center; font-weight: bold; margin-bottom: 20px;">
        Kính gửi: Hội đồng đánh giá, phân hạng sản phẩm OCOP {$province}
    </div>

    <div class="section-title">1. Thông tin về chủ thể đăng ký:</div>
    <div class="field-row"><span class="field-label">- Tên chủ thể kinh tế:</span> <strong>{$coopName}</strong></div>
    <div class="field-row"><span class="field-label">- Tên giao dịch viết tắt:</span> {$coopShort}</div>
    <div class="field-row"><span class="field-label">- Người đại diện theo pháp luật:</span> <strong>{$repName}</strong> - Chức vụ: {$repTitle}</div>
    <div class="field-row"><span class="field-label">- Địa chỉ trụ sở chính:</span> {$address}</div>
    <div class="field-row"><span class="field-label">- Điện thoại liên hệ:</span> {$phone} &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Email:</strong> {$email}</div>
    <div class="field-row"><span class="field-label">- Giấy chứng nhận ĐK HTX:</span> Số {$licenseNo}</div>

    <div class="section-title">2. Tên sản phẩm đăng ký đánh giá, phân hạng:</div>
    <div class="field-row" style="font-size: 14pt; color: #b71c1c; font-weight: bold; padding-left: 30px;">
        {$prodName}
    </div>

    <div class="section-title">3. Nhóm ngành sản phẩm (theo QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg):</div>
    <div class="field-row">- Ngành: <strong>Thực phẩm</strong></div>
    <div class="field-row">- Phân nhóm sản phẩm: <strong>{$prodCategory}</strong></div>

    <div class="section-title">4. Lần đăng ký:</div>
    <div class="checkbox-group">
        <span class="checkbox-item">[ {$isFirst} ] Đăng ký lần đầu</span>
        <span class="checkbox-item">[ {$isReEval} ] Đánh giá lại (hết hạn 36 tháng)</span>
        <span class="checkbox-item">[ {$isUpgrade} ] Đăng ký nâng hạng sao</span>
    </div>

    <div class="section-title">5. Mức sao mục tiêu phấn đấu:</div>
    <div class="checkbox-group">
        <span class="checkbox-item">[ {$is3Star} ] 3 Sao OCOP</span>
        <span class="checkbox-item">[ {$is4Star} ] <strong>4 Sao OCOP</strong></span>
        <span class="checkbox-item">[ {$is5Star} ] 5 Sao Quốc gia</span>
    </div>

    <div class="section-title">6. Danh mục hồ sơ và sản phẩm mẫu gửi kèm:</div>
    <div class="boxed-list">
        <div>1. Báo cáo tự đánh giá về sản phẩm theo Bộ tiêu chí OCOP (Biểu số 02) (01 bản in + 01 bản số hóa).</div>
        <div>2. Báo cáo đánh giá của UBND cấp xã xác nhận 4 nội dung thực tế gửi UBND cấp Tỉnh (Biểu số 03) (01 bản gốc).</div>
        <div>3. Bộ 14 tài liệu minh chứng chuẩn (MC01–MC14, bao gồm Báo cáo tài chính TT 71/2024/TT-BTC và Tem QR GS1 TCVN 12850:2019).</div>
        <div>4. Sản phẩm mẫu hoàn chỉnh đúng quy cách lưu thông trên thị trường.</div>
    </div>

    <div class="section-title">7. Cam kết của chủ thể:</div>
    <p style="text-align: justify; text-indent: 30px;">
        Chủ thể cam đoan các thông tin kê khai trong Phiếu đăng ký này và toàn bộ tài liệu hồ sơ minh chứng gửi kèm là hoàn toàn trung thực, chính xác và chịu mọi trách nhiệm trước pháp luật.
    </p>

    <table class="sign-table">
        <tr>
            <td>
                <em>{$province}, ngày {$dateStr}</em><br>
                <strong>CƠ QUAN THƯỜNG TRỰC TIẾP NHẬN (CẤP TỈNH)</strong><br>
                <em>(Ký, ghi rõ họ tên)</em><br><br><br><br>
                <strong>Sở Nông nghiệp và Môi trường {$province}</strong>
            </td>
            <td>
                <em>{$province}, ngày {$dateStr}</em><br>
                <strong>ĐẠI DIỆN HỢP TÁC XÃ</strong><br>
                <em>(Ký tên, đóng dấu)</em><br><br><br><br>
                <strong>{$repName}</strong><br>
                {$repTitle}
            </td>
        </tr>
    </table>

    <div class="receipt-box">
        <strong>PHẦN GHI NHẬN CỦA CƠ QUAN THƯỜNG TRỰC OCOP CẤP TỈNH TIẾP NHẬN:</strong><br>
        - Số hiệu tiếp nhận hồ sơ: <strong>{$appNumber}</strong><br>
        - Ngày nhận hồ sơ: {$dateStr}<br>
        - Tình trạng hồ sơ: <em>Tiếp nhận theo quy trình QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg.</em>
    </div>

    <div class="qr-badge">Mã định danh hồ sơ điện tử: {$appNumber}</div>
</body>
</html>
HTML;
    }

    public function buildForm02HtmlContent($app): string
    {
        $ctx = $this->gatherLiveOperationalContext($app);
        $coopName = htmlspecialchars($ctx['coop_name']);
        $address = htmlspecialchars($ctx['address']);
        $province = htmlspecialchars($ctx['province']);
        $repName = htmlspecialchars($ctx['rep_name']);
        $repTitle = htmlspecialchars($ctx['rep_title']);
        $licenseNo = htmlspecialchars($ctx['license_no']);
        $prodName = htmlspecialchars($app->product?->product_name ?? 'Chưa cập nhật sản phẩm');
        $prodStandard = htmlspecialchars($app->product?->standard_applied ?? 'Tiêu chuẩn cơ sở (TCCS)');
        $appNumber = htmlspecialchars($app->application_number ?? ('HS-OCOP-'.date('Y').'-'.substr($app->id, 0, 6)));
        $targetStar = (int) ($app->target_star ?? 4);
        $dateStr = date('d/m/Y');

        $assessments = ($app->selfAssessments ?? collect())->keyBy('indicator_id');

        // Rows động đọc từ đúng phiên bản tiêu chí của hồ sơ; fallback bảng 11 chỉ tiêu legacy khi bộ tiêu chí trống.
        $criteriaRows = $this->buildDynamicForm02Rows($app);
        if (empty($criteriaRows)) {
            $criteriaRows = $this->legacyForm02Rows();
        }
        $groupLetters = ($app->criteriaVersion?->groups ?? collect())
            ->sortBy('display_order')
            ->map(fn ($g) => htmlspecialchars((string) preg_replace('/^G(?=.)/', '', (string) $g->code), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'))
            ->values()
            ->all();
        $partsLabel = count($groupLetters) > 0
            ? implode(' + ', array_map(fn ($l, $i) => ($i === 0 ? 'PHẦN ' : '').$l, $groupLetters, array_keys($groupLetters)))
            : 'PHẦN A + B + C';

        $tableRowsHtml = '';
        $totalSelfScore = 0.0;
        $totalMaxScore = 0.0;
        $idx = 1;

        foreach ($criteriaRows as $row) {
            $k = $row['key'];
            $sa = $assessments->get($k) ?? $assessments->get($row['ind'] ?? '');
            $actualScore = $sa ? (float) $sa->score : 0.0;
            $actualExpl = ($sa && !empty($sa->explanation))
                ? htmlspecialchars((string) $sa->explanation)
                : 'Chưa cập nhật thuyết minh tự đánh giá';

            $totalSelfScore += $actualScore;
            $totalMaxScore += $row['max'];

            $codeSafe = htmlspecialchars((string) $row['code'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $nameSafe = htmlspecialchars((string) $row['name'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $indSafe = htmlspecialchars((string) $row['ind'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $mandSafe = htmlspecialchars((string) $row['mand'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

            $tableRowsHtml .= "<tr>
                <td style='text-align: center;'>{$idx}</td>
                <td style='font-weight: bold;'>{$codeSafe}</td>
                <td><strong>{$nameSafe}</strong><br><small style='color: #555;'>Mã CT: {$indSafe}</small></td>
                <td style='text-align: center; color: #1b5e20; font-weight: bold;'>{$mandSafe}</td>
                <td style='text-align: center;'>{$row['max']}</td>
                <td style='text-align: center; font-weight: bold; color: #b71c1c;'>{$actualScore}</td>
                <td style='font-size: 11pt; word-break: break-word;'>{$actualExpl}</td>
            </tr>";
            $idx++;
        }

        $evidenceRowsHtml = '';
        foreach ($this->build14EvidenceAppendixRows($app) as $evRow) {
            $shortCodeSafe = htmlspecialchars((string) $evRow['short_code'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $evCodeSafe = htmlspecialchars((string) $evRow['code'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $fileSafe = htmlspecialchars((string) $evRow['file_name'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $labelSafe = htmlspecialchars((string) $evRow['label'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $statusLabelSafe = htmlspecialchars((string) $evRow['status_label'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $statusColorSafe = htmlspecialchars((string) $evRow['status_color'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $hashSafe = htmlspecialchars((string) $evRow['hash_display'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $evidenceRowsHtml .= "<tr>
                <td><strong>{$shortCodeSafe}</strong><br><small style='color:#666;'>{$evCodeSafe}</small></td>
                <td>{$labelSafe}</td>
                <td style='word-break: break-word;'>{$fileSafe}</td>
                <td style='color: {$statusColorSafe}; font-weight: bold;'>{$statusLabelSafe}</td>
                <td><code>{$hashSafe}</code></td>
            </tr>";
        }

        return <<<HTML
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Biểu số 02: Báo cáo tự đánh giá sản phẩm OCOP - {$appNumber}</title>
    <style>
        body { font-family: "DejaVu Sans", "Times New Roman", serif; font-size: 12pt; line-height: 1.45; color: #111; margin: 35px 45px; }
        .header-box { display: flex; justify-content: space-between; text-align: center; margin-bottom: 20px; }
        .header-left { width: 45%; font-size: 12pt; font-weight: bold; }
        .header-right { width: 50%; }
        .country-title { font-size: 12pt; font-weight: bold; text-transform: uppercase; }
        .motto { font-size: 12.5pt; font-weight: bold; font-style: italic; border-bottom: 1px solid #111; display: inline-block; padding-bottom: 3px; }
        .form-code { font-size: 11pt; font-weight: bold; color: #444; margin-top: 5px; }
        .main-title { text-align: center; font-size: 16pt; font-weight: bold; text-transform: uppercase; margin: 20px 0 5px 0; color: #1b5e20; }
        .sub-title { text-align: center; font-style: italic; margin-bottom: 25px; }
        .part-header { font-size: 13.5pt; font-weight: bold; color: #0d47a1; text-transform: uppercase; margin: 25px 0 10px 0; border-left: 5px solid #0d47a1; padding-left: 10px; background: #e3f2fd; }
        .field-row { margin: 6px 0; }
        .field-label { font-weight: bold; }
        table.data-table { width: 100%; border-collapse: collapse; margin: 15px 0; font-size: 11.5pt; }
        table.data-table th, table.data-table td { border: 1px solid #777; padding: 7px 8px; vertical-align: middle; }
        table.data-table th { background: #e8f5e9; font-weight: bold; text-align: center; }
        .total-row { font-weight: bold; background: #fff9c4; }
        .sign-table { width: 100%; margin-top: 35px; border-collapse: collapse; }
        .sign-table td { width: 50%; text-align: center; vertical-align: top; padding: 10px; }
    </style>
</head>
<body>
    <div class="header-box">
        <div class="header-left">
            {$coopName}<br>
            <strong>HỘI ĐỒNG QUẢN TRỊ HTX</strong>
        </div>
        <div class="header-right">
            <div class="country-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div class="motto">Độc lập - Tự do - Hạnh phúc</div>
            <div class="form-code">Biểu số 02 (Kèm theo QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg)</div>
        </div>
    </div>

    <div class="main-title">BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM OCOP</div>
    <div class="sub-title">(Tự đánh giá theo Bộ tiêu chí phân hạng sản phẩm OCOP - {$prodName})</div>

    <!-- PHẦN I -->
    <div class="part-header">Phần I: THÔNG TIN CHUNG VỀ CHỦ THỂ VÀ SẢN PHẨM</div>
    <div class="field-row"><span class="field-label">1. Tên chủ thể sản xuất:</span> <strong>{$coopName}</strong></div>
    <div class="field-row"><span class="field-label">2. Địa chỉ trụ sở:</span> {$address}</div>
    <div class="field-row"><span class="field-label">3. Người đại diện pháp luật:</span> <strong>{$repName}</strong> - {$repTitle}</div>
    <div class="field-row"><span class="field-label">4. Đăng ký kinh doanh:</span> {$licenseNo}</div>
    <div class="field-row"><span class="field-label">5. Tên sản phẩm tự đánh giá:</span> <strong style="color: #b71c1c; font-size: 13pt;">{$prodName}</strong></div>
    <div class="field-row"><span class="field-label">6. Tiêu chuẩn chất lượng áp dụng:</span> {$prodStandard}</div>

    <!-- PHẦN II -->
    <div class="part-header">Phần II: KẾT QUẢ THỰC HIỆN PHƯƠNG ÁN SẢN XUẤT, KINH DOANH</div>
    <div class="field-row"><span class="field-label">1. Quy mô vùng nguyên liệu thực tế:</span> <strong>{$ctx['area_display']}</strong> ({$ctx['plot_count']} thửa đất đang quản lý trên hệ thống).</div>
    <div class="field-row"><span class="field-label">2. Xã viên &amp; lao động liên kết:</span> <strong>{$ctx['member_count']} thành viên HTX</strong> đang hoạt động tại địa phương.</div>
    <div class="field-row"><span class="field-label">3. Năng lực sản lượng thu hoạch ghi nhận:</span> <strong>{$ctx['harvest_display']}</strong>.</div>
    <div class="field-row"><span class="field-label">4. Doanh thu Sổ quỹ / Kế toán TT 71/2024:</span> <strong>{$ctx['revenue_display']}</strong>.</div>

    <!-- PHẦN III -->
    <div class="part-header">Phần III: KẾT QUẢ TỰ ĐÁNH GIÁ THEO BỘ TIÊU CHÍ OCOP ({$totalMaxScore} ĐIỂM)</div>
    <p>Chủ thể tự chấm điểm theo Quyết định số 148/QĐ-TTg &amp; Quyết định số 1489/QĐ-TTg:</p>

    <table class="data-table">
        <thead>
            <tr>
                <th style="width: 5%;">STT</th>
                <th style="width: 12%;">Mã Tiêu Chí</th>
                <th style="width: 28%;">Tên Tiêu Chí / Chỉ Tiêu</th>
                <th style="width: 10%;">Bắt Buộc</th>
                <th style="width: 8%;">Điểm Tối Đa</th>
                <th style="width: 8%;">Tự Chấm</th>
                <th style="width: 29%;">Căn Cứ Tự Đánh Giá &amp; Minh Chứng</th>
            </tr>
        </thead>
        <tbody>
            {$tableRowsHtml}
            <tr class="total-row">
                <td colspan="4" style="text-align: right; text-transform: uppercase;">TỔNG CỘNG ĐIỂM TỰ ĐÁNH GIÁ ({$partsLabel}):</td>
                <td style="text-align: center;">{$totalMaxScore}</td>
                <td style="text-align: center; color: #b71c1c; font-size: 13pt;">{$totalSelfScore}</td>
                <td style="color: #1b5e20;"><strong>ĐỦ ĐIỀU KIỆN ĐỀ NGHỊ CÔNG NHẬN {$targetStar} SAO OCOP</strong></td>
            </tr>
        </tbody>
    </table>

    <div style="margin: 20px 0;">
        <strong style="color: #1b5e20;">BẢNG PHỤ LỤC DANH MỤC 14 TÀI LIỆU MINH CHỨNG SỐ HÓA ĐÍNH KÈM (BIỂU 02):</strong>
        <table class="data-table" style="font-size: 10.5pt; margin-top: 8px;">
            <thead>
                <tr>
                    <th style="width: 10%;">Mã MC</th>
                    <th style="width: 30%;">Tên Loại Tài Liệu Minh Chứng</th>
                    <th style="width: 22%;">Tệp Tin Thực Tế Đính Kèm</th>
                    <th style="width: 14%;">Trạng Thái</th>
                    <th style="width: 24%;">Mã Băm Bảo Mật (SHA-256)</th>
                </tr>
            </thead>
            <tbody>
                {$evidenceRowsHtml}
            </tbody>
        </table>
    </div>

    <!-- PHẦN IV -->
    <div class="part-header">Phần IV: KẾ HOẠCH PHÁT TRIỂN SẢN XUẤT, KINH DOANH TRONG THỜI GIAN TỚI</div>
    <div class="field-row"><strong>1. Mở rộng vùng nguyên liệu &amp; chuẩn hóa:</strong> Duy trì nhật ký canh tác điện tử, kiểm soát PHI và nâng cấp chứng nhận VietGAP/GlobalGAP.</div>
    <div class="field-row"><strong>2. Nâng cao năng lực quản trị &amp; thị trường:</strong> Chuẩn hóa minh bạch kế toán theo Thông tư 71/2024/TT-BTC và mở rộng phân phối chuỗi bán lẻ, thương mại điện tử.</div>

    <table class="sign-table">
        <tr>
            <td></td>
            <td>
                <em>{$province}, ngày {$dateStr}</em><br>
                <strong>ĐẠI DIỆN {$coopName}</strong><br>
                <em>(Ký tên, đóng dấu)</em><br><br><br><br><br>
                <strong>{$repName}</strong><br>
                {$repTitle}
            </td>
        </tr>
    </table>
</body>
</html>
HTML;
    }

    /**
     * Xây dựng bảng chỉ tiêu Biểu 02 động theo đúng phiên bản tiêu chí gắn hồ sơ.
     */
    private function buildDynamicForm02Rows(OcopApplicationModel $app): array
    {
        $version = $app->criteriaVersion;
        if (!$version || !$version->groups || $version->groups->isEmpty()) {
            return [];
        }

        $rows = [];
        foreach ($version->groups->sortBy('display_order') as $group) {
            $partLabel = 'PHẦN '.mb_strtoupper((string) ($group->code ?? ''), 'UTF-8');
            foreach ($group->criteria->sortBy('display_order') as $criterion) {
                $single = $criterion->indicators->count() === 1;
                foreach ($criterion->indicators->sortBy('display_order') as $indicator) {
                    $rows[] = [
                        'group' => $partLabel,
                        'code' => $single ? ($criterion->code ?? $indicator->code) : $indicator->code,
                        'ind' => $indicator->code,
                        'name' => $single && !empty($criterion->name) ? $criterion->name : $indicator->name,
                        'max' => (float) $indicator->max_score,
                        'mand' => $indicator->mandatory ? 'Có (*)' : 'Không',
                        'key' => $indicator->id,
                        'metric_key' => $indicator->metric_key,
                    ];
                }
            }
        }

        return $rows;
    }

    /**
     * Bảng 11 chỉ tiêu mặc định QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg (fallback khi hồ sơ chưa gắn phiên bản DB).
     */
    private function legacyForm02Rows(): array
    {
        return [
            ['group' => 'PHẦN A', 'code' => 'TC-A.1', 'ind' => 'TC-A.1.1', 'name' => 'Nguồn nguyên liệu địa phương', 'max' => 10.0, 'mand' => 'Có (*)', 'key' => 'TC-A.1.1'],
            ['group' => 'PHẦN A', 'code' => 'TC-A.2', 'ind' => 'TC-A.2.1', 'name' => 'Sử dụng lao động tại chỗ', 'max' => 5.0, 'mand' => 'Không', 'key' => 'TC-A.2.1'],
            ['group' => 'PHẦN A', 'code' => 'TC-A.3', 'ind' => 'TC-A.3.1', 'name' => 'Tổ chức sản xuất & liên kết chuỗi', 'max' => 10.0, 'mand' => 'Không', 'key' => 'TC-A.3.1'],
            ['group' => 'PHẦN A', 'code' => 'TC-A.4', 'ind' => 'TC-A.4.1', 'name' => 'Bảo vệ môi trường trong sản xuất', 'max' => 15.0, 'mand' => 'Có (*)', 'key' => 'TC-A.4.1'],
            ['group' => 'PHẦN B', 'code' => 'TC-B.1.1', 'ind' => 'TC-B.1.1', 'name' => 'Hệ thống kênh phân phối thương mại', 'max' => 8.0, 'mand' => 'Không', 'key' => 'TC-B.1.1'],
            ['group' => 'PHẦN B', 'code' => 'TC-B.1.2', 'ind' => 'TC-B.1.2', 'name' => 'Bao bì đóng gói & Tem nhãn truy xuất nguồn gốc', 'max' => 7.0, 'mand' => 'Có (*)', 'key' => 'TC-B.1.2'],
            ['group' => 'PHẦN B', 'code' => 'TC-B.2', 'ind' => 'TC-B.2.1', 'name' => 'Câu chuyện về sản phẩm', 'max' => 10.0, 'mand' => 'Không', 'key' => 'TC-B.2.1'],
            ['group' => 'PHẦN C', 'code' => 'TC-C.1', 'ind' => 'TC-C.1.1', 'name' => 'Chỉ tiêu cảm quan, dinh dưỡng & ATTP ISO 17025', 'max' => 10.0, 'mand' => 'Không', 'key' => 'TC-C.1.1'],
            ['group' => 'PHẦN C', 'code' => 'TC-C.2.1', 'ind' => 'TC-C.2.1', 'name' => 'Tiêu chuẩn chất lượng VietGAP / GlobalGAP', 'max' => 10.0, 'mand' => 'Có (*)', 'key' => 'TC-C.2.1'],
            ['group' => 'PHẦN C', 'code' => 'TC-C.2.2', 'ind' => 'TC-C.2.2', 'name' => 'Kiểm soát tồn dư thuốc BVTV & an toàn PHI', 'max' => 5.0, 'mand' => 'Có (*)', 'key' => 'TC-C.2.2'],
            ['group' => 'PHẦN C', 'code' => 'TC-C.3', 'ind' => 'TC-C.3.1', 'name' => 'Sở hữu trí tuệ & Nhãn hiệu bảo hộ', 'max' => 10.0, 'mand' => 'Không', 'key' => 'TC-C.3.1'],
        ];
    }

    public function buildForm03HtmlContent($app): string
    {
        $ctx = $this->gatherLiveOperationalContext($app);
        $coopName = htmlspecialchars($ctx['coop_name']);
        $address = htmlspecialchars($ctx['address']);
        $commune = htmlspecialchars($ctx['commune']);
        $communeUpper = mb_strtoupper($commune, 'UTF-8');
        $province = htmlspecialchars($ctx['province']);
        $repName = htmlspecialchars($ctx['rep_name']);
        $prodName = htmlspecialchars($app->product?->product_name ?? 'Chưa cập nhật sản phẩm');
        $appNumber = htmlspecialchars($app->application_number ?? ('HS-OCOP-'.date('Y').'-'.substr($app->id, 0, 6)));
        $targetStar = (int) ($app->target_star ?? 4);
        $dateStr = date('d/m/Y');

        return <<<HTML
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Biểu số 03: Báo cáo đánh giá của UBND cấp xã - {$appNumber}</title>
    <style>
        body { font-family: "DejaVu Sans", "Times New Roman", serif; font-size: 13pt; line-height: 1.5; color: #111; margin: 35px 45px; }
        .header-box { display: flex; justify-content: space-between; text-align: center; margin-bottom: 25px; }
        .header-left { width: 45%; font-size: 12pt; text-transform: uppercase; font-weight: bold; }
        .header-right { width: 50%; }
        .country-title { font-size: 12pt; font-weight: bold; text-transform: uppercase; }
        .motto { font-size: 13pt; font-weight: bold; font-style: italic; border-bottom: 1px solid #111; display: inline-block; padding-bottom: 3px; }
        .form-code { font-size: 11pt; font-weight: bold; color: #444; margin-top: 5px; }
        .main-title { text-align: center; font-size: 16pt; font-weight: bold; text-transform: uppercase; margin: 25px 0 5px 0; color: #b71c1c; }
        .sub-title { text-align: center; font-style: italic; font-size: 11.5pt; margin-bottom: 25px; }
        .target-authority { text-align: center; font-weight: bold; margin-bottom: 25px; }
        .content-heading { font-weight: bold; font-size: 13.5pt; color: #1b5e20; margin: 20px 0 10px 0; }
        .content-p { text-align: justify; text-indent: 30px; margin: 8px 0; word-break: break-word; }
        .verification-point { margin: 12px 0 12px 25px; word-break: break-word; }
        .sign-table { width: 100%; margin-top: 40px; border-collapse: collapse; }
        .sign-table td { width: 50%; text-align: center; vertical-align: top; padding: 10px; }
    </style>
</head>
<body>
    <div class="header-box">
        <div class="header-left">
            <strong>UBND {$communeUpper}</strong><br>
            <span style="font-size: 10.5pt; font-weight: normal;">Số: &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;/BC-UBND</span>
        </div>
        <div class="header-right">
            <div class="country-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div class="motto">Độc lập - Tự do - Hạnh phúc</div>
            <div class="form-code">Biểu số 03 (QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg)</div>
        </div>
    </div>

    <div class="main-title">BÁO CÁO ĐÁNH GIÁ CỦA ỦY BAN NHÂN DÂN CẤP XÃ</div>
    <div class="sub-title">(Kính gửi UBND cấp Tỉnh / Hội đồng đánh giá, phân hạng sản phẩm OCOP cấp Tỉnh theo Quyết định 1489/QĐ-TTg)</div>

    <div class="target-authority">
        Kính gửi: Ủy ban nhân dân {$province} / Hội đồng đánh giá, phân hạng sản phẩm OCOP cấp Tỉnh
    </div>

    <p class="content-p">
        Căn cứ Quyết định số 148/QĐ-TTg ngày 24/02/2023 và Quyết định số 1489/QĐ-TTg ngày 06/07/2025 của Thủ tướng Chính phủ về Bộ tiêu chí và quy trình đánh giá, phân hạng sản phẩm Chương trình Mỗi xã một sản phẩm (OCOP);
    </p>
    <p class="content-p">
        Căn cứ hồ sơ đề nghị của <strong>{$coopName}</strong> (Người đại diện: {$repName}; Trụ sở: {$address}) đăng ký tham gia đánh giá, phân hạng sản phẩm: <strong>{$prodName}</strong>, UBND {$commune} báo cáo xác nhận 04 nội dung thực tế tại địa phương như sau:
    </p>

    <div class="content-heading">1. Về nguồn nguyên liệu địa phương:</div>
    <div class="verification-point">
        - <strong>Xác nhận:</strong> Vùng trồng của {$coopName} đang quản lý thực tế quy mô <strong>{$ctx['area_display']}</strong> ({$ctx['plot_count']} thửa đất) nằm tại địa bàn {$commune}, {$province}, bảo đảm nguồn nguyên liệu truy xuất nguồn gốc rõ ràng theo TCVN 12850:2019 &amp; Thông tư 17/2021/TT-BNNPTNT.
    </div>

    <div class="content-heading">2. Về sử dụng lao động tại chỗ:</div>
    <div class="verification-point">
        - <strong>Xác nhận:</strong> Hợp tác xã hiện có <strong>{$ctx['member_count']} thành viên HTX</strong> đang hoạt động thường xuyên tại địa phương, thực hiện liên kết sản xuất ổn định và tuân thủ quy định Luật HTX 17/2023/QH15.
    </div>

    <div class="content-heading">3. Về nguồn gốc ý tưởng sản phẩm:</div>
    <div class="verification-point">
        - <strong>Xác nhận:</strong> Sản phẩm <strong>{$prodName}</strong> được hình thành từ hoạt động sản xuất thực tế của thành viên {$coopName}, khai thác điều kiện thổ nhưỡng, khí hậu đặc trưng tại địa bàn {$commune}.
    </div>

    <div class="content-heading">4. Về bản sắc và trí tuệ địa phương:</div>
    <div class="verification-point">
        - <strong>Xác nhận:</strong> Sản phẩm gắn liền kinh nghiệm canh tác của người nông dân địa phương kết hợp ứng dụng nhật ký canh tác điện tử, kiểm soát dư lượng BVTV (PHI) và tem QR truy xuất nguồn gốc.
    </div>

    <div class="content-heading">5. Kết luận và kiến nghị:</div>
    <p class="content-p">
        UBND {$commune} xác nhận các nội dung thực tế trên của <strong>{$coopName}</strong> đối với sản phẩm <strong>{$prodName}</strong> và kính chuyển Hội đồng đánh giá, phân hạng sản phẩm OCOP cấp Tỉnh xem xét, thẩm định công nhận phân hạng <strong>{$targetStar} SAO OCOP</strong> theo đúng thẩm quyền Quyết định 1489/QĐ-TTg.
    </p>

    <table class="sign-table">
        <tr>
            <td style="text-align: left; font-size: 11pt;">
                <em>Nơi nhận:</em><br>
                - UBND {$province} / Hội đồng OCOP cấp Tỉnh;<br>
                - Sở Nông nghiệp và Môi trường (cơ quan thường trực);<br>
                - {$coopName};<br>
                - Lưu: VT.
            </td>
            <td>
                <em>{$province}, ngày {$dateStr}</em><br>
                <strong>TM. ỦY BAN NHÂN DÂN {$communeUpper}</strong><br>
                <strong>CHỦ TỊCH</strong><br>
                <em>(Ký tên, đóng dấu)</em><br><br><br><br><br>
                <strong>(Chủ tịch UBND cấp xã ký xác nhận)</strong>
            </td>
        </tr>
    </table>
</body>
</html>
HTML;
    }

    private function buildDossierHtmlContent($app): string
    {
        $productName = htmlspecialchars($app->product->product_name ?? $app->product->name ?? 'Sản phẩm OCOP');
        $coopName = htmlspecialchars($app->cooperative->legal_name ?? 'HTX Nông Nghiệp');
        $appNumber = htmlspecialchars($app->application_number ?? $app->id);

        return <<<HTML
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Hồ Sơ Đăng Ký & Đánh Giá OCOP - {$appNumber}</title>
    <style>
        body { font-family: "DejaVu Sans", sans-serif; margin: 40px; color: #333; }
        h1 { color: #1b5e20; text-align: center; }
        .header-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        .header-table td { padding: 8px; border: 1px solid #ddd; }
        .badge { background: #2e7d32; color: #fff; padding: 4px 8px; border-radius: 4px; }
    </style>
</head>
<body>
    <h1>BỘ HỒ SƠ ĐÁNH GIÁ VÀ PHÂN HẠNG SẢN PHẨM OCOP</h1>
    <table class="header-table">
        <tr><td><strong>Mã Số Hồ Sơ:</strong></td><td>{$appNumber}</td></tr>
        <tr><td><strong>Tên Sản Phẩm:</strong></td><td>{$productName}</td></tr>
        <tr><td><strong>Chủ Thể (HTX):</strong></td><td>{$coopName}</td></tr>
        <tr><td><strong>Trạng Thái:</strong></td><td><span class="badge">{$app->status}</span></td></tr>
    </table>
    <h2>Biểu số 01: Phiếu đăng ký sản phẩm OCOP</h2>
    <p>Đơn vị cam kết cung cấp đúng và đầy đủ thông tin minh chứng theo bộ tiêu chí quốc gia.</p>
    <h2>Biểu số 02: Bảng điểm tự đánh giá của Chủ thể</h2>
    <p>Tổng số chỉ tiêu đã tự đánh giá: {$app->selfAssessments->count()} chỉ tiêu.</p>
    <h2>Biểu số 03: Xác nhận của UBND cấp xã</h2>
    <p>Xác nhận nguồn nguyên liệu, lao động, nguồn gốc ý tưởng và bản sắc trí tuệ địa phương.</p>
</body>
</html>
HTML;
    }

    private function buildCertificateHtmlContent($app, $decision, string $expirationDate): string
    {
        $productName = htmlspecialchars($app->product->product_name ?? $app->product->name ?? 'Sản phẩm OCOP');
        $coopName = htmlspecialchars($app->cooperative->legal_name ?? 'HTX Nông Nghiệp');
        $decNumber = htmlspecialchars($decision->decision_number);
        $classification = htmlspecialchars($decision->final_classification);

        return <<<HTML
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Giấy Chứng Nhận OCOP - {$decNumber}</title>
    <style>
        body { font-family: "DejaVu Sans", sans-serif; margin: 50px; text-align: center; border: 10px double #2e7d32; padding: 30px; }
        h1 { color: #b71c1c; font-size: 28px; text-transform: uppercase; }
        h2 { color: #1b5e20; font-size: 24px; }
        .star-rating { font-size: 32px; color: #f57f17; font-weight: bold; margin: 20px 0; }
        .footer { margin-top: 40px; font-size: 14px; color: #555; }
    </style>
</head>
<body>
    <h1>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</h1>
    <h3>Độc lập - Tự do - Hạnh phúc</h3>
    <hr style="width: 200px; margin: 20px auto; border: 1px solid #1b5e20;">
    <h2>GIẤY CHỨNG NHẬN SẢN PHẨM OCOP</h2>
    <p>Chứng nhận sản phẩm:</p>
    <h3>{$productName}</h3>
    <p>Thuộc chủ thể: <strong>{$coopName}</strong></p>
    <p>Đã đạt chứng nhận phân hạng sản phẩm OCOP:</p>
    <div class="star-rating">★ HẠNG {$classification} ★</div>
    <p>Theo Quyết định số: <strong>{$decNumber}</strong></p>
    <p class="footer">Giấy chứng nhận có hiệu lực 36 tháng kể từ ngày ban hành (Thời hạn: {$expirationDate})</p>
</body>
</html>
HTML;
    }

    public function exportDossierArtifact(string $applicationId, string $type = 'FORM_01', string $format = 'pdf'): array
    {
        $app = OcopApplicationModel::withoutTenantScope()->with([
            'cooperative',
            'product',
            'selfAssessments.indicator',
            'evidences.currentVersion',
        ])->find($applicationId);

        if (!$app) {
            throw new DomainException('Hồ sơ OCOP không tồn tại', 'APPLICATION_NOT_FOUND', null, 404);
        }

        $tenantContext = app(TenantContext::class);
        if ($tenantContext->hasTenant() && $app->cooperative_id !== $tenantContext->getCooperativeId()) {
            throw new DomainException('Bạn không có quyền xuất hồ sơ của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        $safeCode = preg_replace('/[^A-Za-z0-9_-]/', '_', $app->application_number ?: 'OCOP');

        if ($format === 'zip' || $type === 'FULL_BUNDLE') {
            $tmpBase = tempnam(sys_get_temp_dir(), 'ocop_bundle_');
            $tmpZip = $tmpBase.'.zip';
            if (is_string($tmpBase) && file_exists($tmpBase)) {
                @unlink($tmpBase);
            }

            $zip = new \ZipArchive;
            if ($zip->open($tmpZip, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
                throw new DomainException('Không thể khởi tạo tệp nén ZIP', 'ZIP_CREATE_FAILED', null, 500);
            }

            try {
                foreach (['FORM_01' => 'Bieu_01_Phieu_Dang_Ky', 'FORM_02' => 'Bieu_02_Bao_Cao_SXKD', 'FORM_03' => 'Bieu_03_Xac_Nhan_Xa'] as $fType => $fBase) {
                    $pdfExport = $this->renderSinglePdf($applicationId, $fType);
                    $zip->addFromString("{$fBase}.pdf", $pdfExport);
                    $docxExport = $this->renderSingleDocx($app, $fType);
                    $zip->addFromString("{$fBase}.docx", $docxExport);
                }

                $evidenceDisk = config('filesystems.evidence_disk', 'local');
                $usedEntryNames = [];
                foreach ($app->evidences as $ev) {
                    if ($ev->status === 'REJECTED' || $ev->status === 'SUPERSEDED') {
                        continue;
                    }
                    $ver = $ev->currentVersion;
                    if (!$ver || !$ver->file_reference) {
                        continue;
                    }
                    $ref = (string) $ver->file_reference;
                    if (str_contains($ref, '..') || str_starts_with($ref, '/') || str_starts_with($ref, '\\')) {
                        continue;
                    }
                    $diskToRead = Storage::disk($evidenceDisk)->exists($ref)
                        ? $evidenceDisk
                        : (Storage::disk('local')->exists($ref) ? 'local' : null);
                    if ($diskToRead) {
                        // Sanitize entry filename against ZIP Slip (../) and prevent silent overwrites
                        $rawName = basename(str_replace('\\', '/', (string) ($ver->file_name ?: basename($ref))));
                        $sanitizedName = preg_replace('/[^A-Za-z0-9._-]/', '_', $rawName) ?: 'evidence.bin';
                        $sanitizedName = ltrim($sanitizedName, '.');
                        if ($sanitizedName === '') {
                            $sanitizedName = 'evidence.bin';
                        }

                        $entryName = $sanitizedName;
                        $suffix = 1;
                        while (isset($usedEntryNames[strtolower($entryName)])) {
                            $ext = pathinfo($sanitizedName, PATHINFO_EXTENSION);
                            $stem = pathinfo($sanitizedName, PATHINFO_FILENAME);
                            $entryName = $ext !== '' ? "{$stem}_{$suffix}.{$ext}" : "{$stem}_{$suffix}";
                            $suffix++;
                        }
                        $usedEntryNames[strtolower($entryName)] = true;

                        $zip->addFromString(
                            'Minh_Chung/'.$entryName,
                            Storage::disk($diskToRead)->get($ref)
                        );
                    }
                }

                $zip->close();
                $content = file_get_contents($tmpZip) ?: '';
            } finally {
                if (file_exists($tmpZip)) {
                    @unlink($tmpZip);
                }
            }

            return [
                'content' => $content,
                'mime_type' => 'application/zip',
                'file_name' => "Ho_So_OCOP_{$safeCode}.zip",
            ];
        }

        if ($format === 'docx') {
            return [
                'content' => $this->renderSingleDocx($app, $type),
                'mime_type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'file_name' => "{$safeCode}_{$type}.docx",
            ];
        }

        return [
            'content' => $this->renderSinglePdf($applicationId, $type),
            'mime_type' => 'application/pdf',
            'file_name' => "{$safeCode}_{$type}.pdf",
        ];
    }

    private function renderSinglePdf(string $applicationId, string $type): string
    {
        $html = match ($type) {
            'FORM_02' => $this->getForm02PreviewHtml($applicationId),
            'FORM_03' => $this->getForm03PreviewHtml($applicationId),
            default => $this->getForm01PreviewHtml($applicationId),
        };

        $dompdf = new Dompdf(['isRemoteEnabled' => false, 'defaultFont' => 'DejaVu Sans']);
        $dompdf->loadHtml($html, 'UTF-8');
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();

        return $dompdf->output();
    }

    /**
     * Xuất tệp Word (.docx) cho một biểu mẫu OCOP (FORM_01, FORM_02, FORM_03, FULL_DOSSIER).
     * Ưu tiên dùng mẫu .docx có phiên bản (Versioned Document Template Engine) gắn với criteria_version_id;
     * fallback về bộ sinh Word mặc định nếu phiên bản chưa tải mẫu tùy biến.
     *
     * @return array{content: string, mime_type: string, file_name: string, template_version: string, checksum: string, document_id: string}
     */
    public function exportFormDocx(string $applicationId, string $formType, string $requestedBy = 'SYSTEM'): array
    {
        $type = strtoupper(trim($formType));
        if (!in_array($type, DocumentTemplateService::VALID_FORM_TYPES, true)) {
            throw new DomainException("Loại biểu mẫu [{$formType}] không hợp lệ", 'INVALID_FORM_TYPE', null, 422);
        }

        $app = $this->getApplicationWithRelations($applicationId);
        $template = $app->criteria_version_id
            ? app(DocumentTemplateService::class)->findActiveTemplate($app->criteria_version_id, $type)
            : null;

        if ($template !== null) {
            $content = $this->renderFromDocumentTemplate($template, $app);
            $templateVersion = $template->template_version;
        } else {
            $content = $this->renderSingleDocx($app, $type === 'FULL_DOSSIER' ? 'FORM_02' : $type);
            $versionCode = $app->criteriaVersion?->version_code ?? 'QD148';
            $templateVersion = "DEFAULT-{$type}-{$versionCode}";
        }

        $checksum = hash('sha256', $content);
        $safeCode = preg_replace('/[^A-Za-z0-9_-]+/', '_', (string) ($app->application_number ?: $app->id)) ?: 'OCOP';
        $fileName = "{$safeCode}_{$type}.docx";
        $storagePath = "documents/docx/{$app->id}/".Str::random(8)."_{$fileName}";

        try {
            Storage::disk('local')->put($storagePath, $content);
        } catch (\Throwable) {
            // Non-fatal if local archive write fails
        }

        $doc = GeneratedDocumentModel::create([
            'id' => (string) Str::uuid(),
            'document_type' => "OCOP_{$type}_DOCX",
            'source_entity_type' => 'OcopApplication',
            'source_entity_id' => $app->id,
            'template_version' => mb_substr($templateVersion, 0, 100),
            'source_data_version' => (string) ($app->criteriaVersion?->version_code ?? '1.0'),
            'file_reference' => $storagePath,
            'checksum' => $checksum,
            'generated_at' => now(),
        ]);

        $actorUuid = Str::isUuid($requestedBy) ? $requestedBy : null;

        $this->auditService->log(
            action: 'OCOP_FORM_DOCX_EXPORTED',
            entityType: 'GeneratedDocument',
            entityId: $doc->id,
            after: [
                'application_id' => $app->id,
                'form_type' => $type,
                'template_version' => $templateVersion,
                'checksum' => $checksum,
            ],
            actorId: $actorUuid,
            cooperativeId: $app->cooperative_id
        );

        return [
            'content' => $content,
            'mime_type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'file_name' => $fileName,
            'template_version' => $templateVersion,
            'checksum' => $checksum,
            'document_id' => $doc->id,
        ];
    }

    private function renderFromDocumentTemplate(DocumentTemplateModel $template, OcopApplicationModel $app): string
    {
        $disk = $template->file_disk ?: (string) config('filesystems.evidence_disk', 'local');
        $ref = (string) $template->file_reference;
        if ($ref === '' || str_contains($ref, '..') || !str_starts_with($ref, 'document-templates/')) {
            throw new DomainException('Đường dẫn tệp mẫu kết xuất không hợp lệ', 'INVALID_TEMPLATE_PATH', null, 400);
        }

        $rawTemplate = null;
        try {
            if (Storage::disk($disk)->exists($ref)) {
                $rawTemplate = Storage::disk($disk)->get($ref);
            }
        } catch (\Throwable) {
            // Fallback to local
        }
        if ($rawTemplate === null && $disk !== 'local' && Storage::disk('local')->exists($ref)) {
            $rawTemplate = Storage::disk('local')->get($ref);
        }
        if ($rawTemplate === null) {
            throw new DomainException('Không tìm thấy tệp mẫu biểu kết xuất trên bộ nhớ', 'DOCUMENT_TEMPLATE_MISSING', null, 404);
        }

        $prevEscaping = Settings::isOutputEscapingEnabled();
        Settings::setOutputEscapingEnabled(true);
        $tmpIn = tempnam(sys_get_temp_dir(), 'ocop_tpl_in_').'.docx';
        $tmpOut = tempnam(sys_get_temp_dir(), 'ocop_tpl_out_').'.docx';

        try {
            file_put_contents($tmpIn, $rawTemplate);
            $processor = new TemplateProcessor($tmpIn);
            $ctx = $this->gatherLiveOperationalContext($app);
            $sourceRef = is_array($app->criteriaVersion?->source_reference) ? $app->criteriaVersion->source_reference : [];

            $scalars = [
                'coop_name' => (string) $ctx['coop_name'],
                'tax_code' => (string) $ctx['tax_code'],
                'address' => (string) $ctx['address'],
                'rep_name' => (string) $ctx['rep_name'],
                'rep_title' => (string) $ctx['rep_title'],
                'product_name' => (string) ($app->product?->product_name ?? 'Chưa cập nhật'),
                'application_number' => (string) ($app->application_number ?? $app->id),
                'version_code' => (string) ($app->criteriaVersion?->version_code ?? 'QĐ 148/QĐ-TTg'),
                'legal_basis' => (string) ($sourceRef['legal_basis'] ?? 'Quyết định 148/QĐ-TTg & Quyết định 1489/QĐ-TTg'),
                'submission_authority' => (string) ($sourceRef['submission_authority'] ?? "UBND {$ctx['province']} / Hội đồng OCOP cấp Tỉnh"),
                'target_star' => (string) ($app->target_star ?? 4),
                'total_score' => number_format((float) $app->selfAssessments->sum('score'), 1, '.', ''),
                'export_date' => now()->format('d/m/Y'),
            ];

            if (is_array($app->extra_fields)) {
                foreach ($app->extra_fields as $k => $v) {
                    if (is_scalar($v)) {
                        $scalars["extra.{$k}"] = (string) $v;
                    }
                }
            }

            foreach ($scalars as $key => $val) {
                $processor->setValue($key, $val);
            }

            $vars = $processor->getVariables();
            if (in_array('indicator_code', $vars, true)) {
                $assessmentsByInd = $app->selfAssessments->keyBy('indicator_id');
                $rows = [];
                foreach ($app->criteriaVersion?->groups ?? [] as $group) {
                    foreach ($group->criteria ?? [] as $criterion) {
                        foreach ($criterion->indicators ?? [] as $indicator) {
                            $sa = $assessmentsByInd->get($indicator->id);
                            $rows[] = [
                                'indicator_code' => (string) $indicator->code,
                                'indicator_name' => (string) $indicator->name,
                                'indicator_max' => number_format((float) $indicator->max_score, 1, '.', ''),
                                'self_score' => number_format((float) ($sa?->score ?? 0), 1, '.', ''),
                                'explanation' => (string) ($sa?->explanation ?? ''),
                            ];
                        }
                    }
                }
                if (!empty($rows)) {
                    $processor->cloneRowAndSetValues('indicator_code', $rows);
                }
            }

            if (in_array('ev_stt', $vars, true)) {
                $evRows = [];
                foreach ($this->build14EvidenceAppendixRows($app) as $idx => $ev) {
                    $evRows[] = [
                        'ev_stt' => (string) ($idx + 1),
                        'ev_code' => (string) $ev['short_code'],
                        'ev_label' => (string) $ev['label'],
                        'ev_file' => (string) "{$ev['file_name']} ({$ev['status_label']})",
                        'ev_sha256' => (string) $ev['hash_display'],
                    ];
                }
                if (!empty($evRows)) {
                    $processor->cloneRowAndSetValues('ev_stt', $evRows);
                }
            }

            $processor->saveAs($tmpOut);

            return file_get_contents($tmpOut) ?: '';
        } finally {
            Settings::setOutputEscapingEnabled($prevEscaping);
            @unlink($tmpIn);
            @unlink($tmpOut);
        }
    }

    private function renderSingleDocx(OcopApplicationModel $app, string $type): string
    {
        if ($app->criteria_version_id) {
            $activeTemplate = app(DocumentTemplateService::class)->findActiveTemplate($app->criteria_version_id, $type);
            if ($activeTemplate !== null) {
                return $this->renderFromDocumentTemplate($activeTemplate, $app);
            }
        }
        $prevEscaping = Settings::isOutputEscapingEnabled();
        Settings::setOutputEscapingEnabled(true);

        $sanitizeXmlText = static function (?string $text): string {
            $cleaned = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', (string) ($text ?? ''));

            return $cleaned ?? '';
        };

        try {
            $phpWord = new PhpWord;
            $phpWord->setDefaultFontName('Times New Roman');
            $phpWord->setDefaultFontSize(12);
            $section = $phpWord->addSection();

            $ctx = $this->gatherLiveOperationalContext($app);
            $coopName = $sanitizeXmlText($ctx['coop_name']);
            $productName = $sanitizeXmlText($app->product?->product_name ?? 'Chưa cập nhật');

            $titleMap = [
                'FORM_01' => 'BIỂU SỐ 01 - PHIẾU ĐĂNG KÝ ĐÁNH GIÁ, PHÂN HẠNG SẢN PHẨM OCOP',
                'FORM_02' => 'BIỂU SỐ 02 - BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM & 14 MINH CHỨNG',
                'FORM_03' => 'BIỂU SỐ 03 - BÁO CÁO ĐÁNH GIÁ CỦA UBND CẤP XÃ (QĐ 1489/QĐ-TTg)',
                'SELF_ASSESSMENT' => 'BẢNG TỔNG HỢP ĐIỂM TỰ ĐÁNH GIÁ SẢN PHẨM OCOP',
            ];

            $section->addText('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', ['bold' => true, 'size' => 13], ['alignment' => 'center']);
            $section->addText('Độc lập - Tự do - Hạnh phúc', ['bold' => true, 'size' => 12], ['alignment' => 'center']);
            $section->addTextBreak(1);
            $section->addText($titleMap[$type] ?? $titleMap['FORM_01'], ['bold' => true, 'size' => 14], ['alignment' => 'center']);
            $section->addTextBreak(1);

            $section->addText($sanitizeXmlText("Mã hồ sơ: {$app->application_number}"));
            $section->addText($sanitizeXmlText("Chủ thể sản xuất: {$coopName} (MST/ĐK: {$ctx['tax_code']})"));
            $section->addText($sanitizeXmlText("Địa chỉ trụ sở: {$ctx['address']}"));
            $section->addText($sanitizeXmlText("Người đại diện: {$ctx['rep_name']} - {$ctx['rep_title']}"));
            $section->addText($sanitizeXmlText("Sản phẩm đăng ký: {$productName}"));
            $section->addText('Hạng sao mục tiêu: '.($app->target_star ?? 4).' sao');
            $section->addTextBreak(1);

            if ($type === 'FORM_01') {
                $section->addText($sanitizeXmlText("Kính gửi: Hội đồng đánh giá, phân hạng sản phẩm OCOP {$ctx['province']} (QĐ 1489/QĐ-TTg)"), ['bold' => true]);
                $section->addText($sanitizeXmlText("Loại hình đăng ký: {$app->application_type}"));
                $section->addText('Danh mục gửi kèm: Biểu số 01, Biểu số 02, Biểu số 03, 14 minh chứng chuẩn và mẫu sản phẩm.');
            } elseif ($type === 'FORM_03') {
                $section->addText($sanitizeXmlText("Cơ quan xác nhận: UBND {$ctx['commune']} — Kính gửi UBND {$ctx['province']} / Hội đồng OCOP cấp Tỉnh"), ['bold' => true]);
                $section->addText($sanitizeXmlText("1. Nguyên liệu địa phương: Vùng trồng thực tế {$ctx['area_display']} ({$ctx['plot_count']} thửa) tại {$ctx['commune']}."));
                $section->addText("2. Lao động tại chỗ: {$ctx['member_count']} thành viên HTX thường trú tại địa phương.");
                $section->addText($sanitizeXmlText("3. Nguồn gốc ý tưởng: Phát triển từ nông dân & thành viên {$coopName}."));
                $section->addText('4. Bản sắc trí tuệ địa phương: Canh tác điện tử, kiểm soát PHI (TT 17/2021) & tem QR TCVN 12850:2019.');
            } else {
                $section->addText($sanitizeXmlText("Phần II (Thực tế CSDL): Vùng trồng {$ctx['area_display']} | {$ctx['member_count']} xã viên | Sản lượng {$ctx['harvest_display']} | Doanh thu {$ctx['revenue_display']}."));
                $section->addText('Tổng điểm tự đánh giá: '.number_format((float) $app->selfAssessments->sum('score'), 1).' / 100 điểm', ['bold' => true]);
                $section->addTextBreak(1);

                if ($app->selfAssessments->isNotEmpty()) {
                    $table = $section->addTable(['borderSize' => 6, 'borderColor' => '999999', 'cellMargin' => 80]);
                    $table->addRow();
                    $table->addCell(1800)->addText('Mã chỉ tiêu', ['bold' => true]);
                    $table->addCell(5200)->addText('Nội dung chỉ tiêu', ['bold' => true]);
                    $table->addCell(1500)->addText('Điểm tự chấm', ['bold' => true]);

                    foreach ($app->selfAssessments as $sa) {
                        $table->addRow();
                        $table->addCell(1800)->addText($sanitizeXmlText($sa->indicator?->code ?? ''));
                        $table->addCell(5200)->addText($sanitizeXmlText($sa->indicator?->name ?? ''));
                        $table->addCell(1500)->addText((string) $sa->score);
                    }
                }

                $section->addTextBreak(1);
                $section->addText('Phụ lục 14 tài liệu minh chứng (docs/42):', ['bold' => true]);
                $evTable = $section->addTable(['borderSize' => 6, 'borderColor' => '999999', 'cellMargin' => 60]);
                $evTable->addRow();
                $evTable->addCell(1200)->addText('Mã MC', ['bold' => true]);
                $evTable->addCell(4000)->addText('Đầu mục minh chứng', ['bold' => true]);
                $evTable->addCell(3300)->addText('Tệp / Trạng thái & SHA-256', ['bold' => true]);

                foreach ($this->build14EvidenceAppendixRows($app) as $evRow) {
                    $evTable->addRow();
                    $evTable->addCell(1200)->addText($sanitizeXmlText($evRow['short_code']));
                    $evTable->addCell(4000)->addText($sanitizeXmlText($evRow['label']));
                    $evTable->addCell(3300)->addText($sanitizeXmlText("{$evRow['file_name']} [{$evRow['status_label']}] {$evRow['hash_display']}"));
                }
            }

            $tmpDocx = tempnam(sys_get_temp_dir(), 'ocop_docx_').'.docx';
            $writer = IOFactory::createWriter($phpWord, 'Word2007');
            $writer->save($tmpDocx);
            $content = file_get_contents($tmpDocx) ?: '';
            @unlink($tmpDocx);

            return $content;
        } finally {
            Settings::setOutputEscapingEnabled($prevEscaping);
        }
    }
}
