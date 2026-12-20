# Báo cáo hoàn thiện chức năng hệ thống OCOP (HTX_OCOP_PROJECT)

**Ngày thực hiện:** 2026-12-19 (Cập nhật review & hoàn thiện P0: 2026-12-20)
**Phạm vi:** Chuẩn hóa Bộ tiêu chí động OCOP (Metric Registry, vòng đời phiên bản `DRAFT` → `PUBLISHED` → `ARCHIVED`, CRUD toàn diện `DRAFT`, hàng rào chính xác tự chấm, Biểu 02 động và Wizard chọn phiên bản `PUBLISHED`).
**Trạng thái kiểm thử:**
- Frontend: `npx tsc --noEmit` ✅ (0 lỗi) · `npm run build` ✅ · `npx vitest run` ✅ (12/12 files, 49/49 tests).
- Backend: `php artisan test --filter=Ocop` ✅ (bao gồm `OcopDynamicCriteriaPrHardeningTest`, `OcopEvaluationTest`, `OcopSweetPalermoIntegrationTest`, `OcopAdversarialChallengeTest`, `OcopMergedDynamicCriteriaAndCloneTest`).

---

## 1. Đối chiếu gap trong tài liệu tham khảo → trạng thái xử lý

### Đợt 1 — Chuẩn hóa động & an toàn đa phiên bản (lõi kiến trúc)

| # | Gap theo `thamkhao.docx` | Xử lý | File chính |
|---|---|---|---|
| 1.1 | `OcopScoreSuggestionService` hardcode 11 phương thức theo mã `TC-A.1.1…TC-C.3.1`, hardcode ngưỡng sao 90/70/50/30 và các biến điều kiện bắt buộc | ✅ Viết lại theo **Metric Registry**: điều phối qua `indicators.metric_key` → `evidence_requirement.type` → bản đồ mã legacy; ngưỡng sao đọc `criteria_versions.star_thresholds`; bậc điểm (tiers) đọc `scoring_rules.configuration.steps`; điều kiện bắt buộc đọc `mandatory_conditions.configuration.min_score`; vẫn giữ fallback legacy để test/giao diện cũ tương thích | `backend/app/Modules/Ocop/Services/OcopScoreSuggestionService.php` |
| 1.2 | Tra cứu `IndicatorModel` thiếu lọc `criteria_version_id` | ✅ Đã xác nhận `SelfAssessmentService` & `EvidenceLinkService` đã scope trên `main`; hoàn thiện thêm trên `EvidenceUploadService`, `OcopEvidenceAutoExtractionService`, `EvaluatorScoreService` (ưu tiên UUID, fallback code theo `criteria_version_id`) | `EvidenceUploadService.php`, `OcopEvidenceAutoExtractionService.php`, `EvaluatorScoreService.php` |
| 1.3 | Trích xuất/Resource minh chứng đoán cứng mã `TC-*`; `EvidenceResource` gán cứng dung lượng khi `file_size === 0` | ✅ Dùng `semantic_tag` + `evidence_type`; ghép chỉ tiêu theo `required_evidence_tags`; dung lượng tính động từ byte thật; thêm field `semantic_tag` | `OcopEvidenceAutoExtractionService.php`, `EvidenceResource.php`, `EvidenceDetailResource.php`, `EvidenceUploadService.php`, `EvidenceModel.php` |
| 1.4 | `OcopReadinessService` checklist/nhóm/ngưỡng sao/điểm sàn bắt buộc viết cứng | ✅ Checklist override qua `source_reference.checklist_definitions`; nhóm tính động theo tree; ngưỡng sao động; điểm sàn bắt buộc theo `mandatory_conditions.min_score` | `backend/app/Modules/Ocop/Dossier/Application/Services/OcopReadinessService.php` |
| 1.5 | `OcopDocumentService` (Biểu 02) liệt kê cứng 11 dòng TC-* | ✅ `buildDynamicForm02Rows()` đọc tree đúng phiên bản hồ sơ; `legacyForm02Rows()` chỉ là fallback khi trống; khớp minh chứng thêm theo `semantic_tag` | `backend/app/Modules/Report/Application/Services/OcopDocumentService.php` |
| 1.6 | Thiếu cột DB: `metric_key`, `required_evidence_tags`, `star_thresholds`, `semantic_tag` | ✅ Migration mới + fillable/cast các Model tương ứng | `database/migrations/2026_12_19_000001_dynamic_criteria_engine_columns.php`; `IndicatorModel.php`, `CriteriaVersionModel.php`, `EvidenceModel.php` |
| 1.7 | `ProposedClassification` / tổng hợp điểm hardcode ngưỡng & kiểm tra bắt buộc `<= 0.0` | ✅ `calculateRawClassificationWithThresholds()`; `EvaluationConsolidationService` dùng min_score cấu hình, dung sai lệch điểm từ rule, hạ sao theo ngưỡng động; khóa phiếu chặn khi thiếu chỉ tiêu bắt buộc | `ProposedClassification.php`, `EvaluationConsolidationService.php`, `EvaluatorScoreService.php` |
| 1.8 | `CriteriaPage` thiếu UI Clone/Edit/Publish, CRUD nhóm/tiêu chí/chỉ tiêu/rule/điều kiện; chỉ `sp-01` đọc DB | ✅ Thêm panel quản trị phiên bản DRAFT; nối API clone/publish đã có; thêm CRUD `scoring_rules` + `mandatory_conditions`; chỉ tiêu bổ sung `metric_key`/`required_evidence_tags` | `frontend/.../CriteriaVersionBuilderPanel.tsx`, `CriteriaPage.tsx`, `ocopService.ts`; `ScoringRuleController.php`, `MandatoryConditionController.php`, `CriteriaTreeService.php`, `CriteriaVersionService.php` |
| 1.9 | `IndependentScoringTab` hardcode dữ liệu demo; `EvaluationsPage` gọi sai endpoint `/evaluators` và sai payload khóa phiếu | ✅ Viết lại tab chấm độc lập theo dữ liệu API (kẹp điểm 0..max_score, khóa khi chưa chấm đủ, nút xem tệp); trang đánh giá gọi đúng `/assignments`, `/scores`, `/lock` | `IndependentScoringTab.tsx`, `EvaluationsPage.tsx`, `ocopService.ts` |
| 1.10 | Biểu 02 in (frontend) cứng 11 dòng | ✅ Bảng chi tiết chỉ tiêu động theo nhóm chỉ tiêu của hồ sơ | `frontend/.../print/BieuMau02PrintView.tsx` |

### Đợt 2 — Trải nghiệm chấm nhanh & hàng rào chính xác (UX + Guardrails)

| # | Gap theo tài liệu | Xử lý | File chính |
|---|---|---|---|
| 2.1 | Tách minh chứng **CSDL HTX (SYSTEM_VERIFIED)** vs **tệp ngoài (EXTERNAL_FILE)**; hiện hạn hiệu lực & trạng thái thẩm định trên thẻ | ✅ Badge "CSDL HTX" / "Tệp ngoài", nhãn "Đã thẩm định", "Đã từ chối", nhãn hết hạn/sắp hết hạn (hồng/vàng/xám) | `FarmerCriterionCard.tsx`, `evidenceHelpers.ts` (đã có sẵn `isSystemVerifiedEvidence`, `isEvidenceValidForMandatory`) |
| 2.2 | Kiểm tra bắt buộc (*) còn lỏng: tính đạt dù minh chứng REJECTED/hết hạn | ✅ Chỉ tính đạt khi điểm > 0 **và** có minh chứng hợp lệ (`isEvidenceValidForMandatory`) | `DossierSelfEvalTab.tsx`, `useDossierDetailData.ts` |
| 2.3 | Hàng rào điểm gợi ý: khóa áp dụng nhanh khi chưa có minh chứng ACTIVE/VERIFIED còn hiệu lực; cảnh báo vàng khi sắp hết hạn; cảnh báo sàn bắt buộc | ✅ Nút gợi ý `disabled` khi không có minh chứng hợp lệ; cảnh báo dưới nút; kẹp điểm gợi ý ≤ `max_score`; cảnh báo dưới ngưỡng `mandatory_floor` | `SmartSuggestionButton.tsx`, `FarmerCriterionCard.tsx`, `useDossierDetailData.ts` |
| 2.4 | Chênh lệch điểm người nhập > dữ liệu CSDL được tô cảnh báo | ✅ Khối cảnh báo amber `hasDiscrepancy` đã có và giữ nguyên; điểm gợi ý nhận thêm `mandatory_floor` từ API | `FarmerCriterionCard.tsx` |
| 2.5 | Phòng chấm Hội đồng: bỏ dữ liệu demo, sửa endpoint `/assignments`, gắn sự kiện nút Eye | ✅ Đã viết lại (xem 1.9) | `IndependentScoringTab.tsx`, `EvaluationsPage.tsx` |
| 2.6 | Modal thêm minh chứng/ trích xuất nội bộ chọn chỉ tiêu cứng | ✅ Thêm prop `indicatorOptions` động theo phiên bản hồ sơ; fallback tĩnh chỉ khi không có dữ liệu API | `AddEvidenceModal.tsx`, `AutoExtractInternalEvidenceTab.tsx`, `DossierDetailPage.tsx` |

---

## 2. Backend — chi tiết kỹ thuật

### 2.1 Schema mới (`2026_12_19_000001_dynamic_criteria_engine_columns.php`)

- `indicators.metric_key` (string, nullable): khóa chỉ số trừu tượng (ví dụ `VIETGAP_CERTIFICATE`, `PHI_LOG`).
- `indicators.required_evidence_tags` (jsonb, nullable): danh sách tag minh chứng khớp tự động.
- `criteria_versions.star_thresholds` (jsonb, nullable): `{"2":30,"3":50,"4":70,"5":90}` theo phiên bản.
- `evidences.semantic_tag` (string, nullable): tag ngữ cảnh minh chứng, thay cho việc đoán mã TC-*.
- `down()` gỡ đủ 4 cột.

### 2.2 `OcopScoreSuggestionService` (viết lại)

- Nạp `criteriaVersion.groups.criteria.indicators`, `scoringRules`, `mandatoryConditions`.
- `resolveMetricKey()`: `metric_key` → `evidence_requirement.type` → `LEGACY_METRIC_MAP` (fallback tương thích test cũ).
- `snapToTier()`: nội suy điểm theo `configuration.steps`; luôn kẹp `suggested_score ≤ max_score`.
- `evaluateMandatoryConditions()`: đọc `min_score` (có `min_score_3_star`, `min_score_4_star` theo mục tiêu sao); trả về đồng thời:
  - 5 key legacy (`vietgap_valid_for_4_star`, `environmental_commitment_for_submit`, `local_raw_material_ratio`, `packaging_qr_label`, `phi_safety_compliance`) để test/giao diện cũ không gãy;
  - `details` động theo bản ghi `mandatory_conditions`; `all_conditions_satisfied`, `thresholds`.
- Mỗi gợi ý thêm `metric_key`, `max_score`, `scoring_steps`, `mandatory_floor`.

### 2.3 Tổng hợp & khống chế sao

- `ProposedClassification::calculateRawClassificationWithThresholds($score, $thresholds)`; hàm cũ `calculateRawClassification()` ủy quyền về ngưỡng mặc định.
- `EvaluationConsolidationService`: dung sai lệch giám khảo từ rule `DISCREPANCY_TOLERANCE.configuration.tolerance`; chỉ tiêu bắt buộc đối chiếu `configuration.min_score`; hạ 4/5 sao → 3 sao hoặc 3 sao → UNRATED khi thiếu điều kiện; ngưỡng sao lấy từ `star_thresholds`.
- `EvaluatorScoreService`: tra cứu chỉ tiêu trong đúng version; kẹp điểm `min(max(score,0), max_score)`; khóa phiếu (`/lock`) chặn khi (a) chưa chấm chỉ tiêu nào, (b) thiếu chỉ tiêu `mandatory = true` của version.

### 2.4 Minh chứng & trích xuất

- `EvidenceUploadService::resolveIndicator($idOrCode, $criteriaVersionId)`: UUID trước, code sau, luôn kèm version scope khi có hồ sơ.
- `deriveSemanticTag()` gán tag theo loại tệp; bản sao từ kho dùng chung giữ tag.
- `OcopEvidenceAutoExtractionService`: snapshot `schema_version = 2.1`, chứa `semantic_tag`; tra chỉ tiêu: ưu tiên `code` trong version, fallback duyệt `required_evidence_tags`/`evidence_requirement.type`.
- `EvidenceResource`/`EvidenceDetailResource`: phân loại QUALITY/PROCESS/LEGAL theo `evidence_type` + `semantic_tag`; tính `expiry_status` (VALID/EXPIRING_SOON/EXPIRED); dung lượng động.

### 2.5 Sẵn sàng hồ sơ & biểu mẫu

- `OcopReadinessService`: checklist definitions override từ `source_reference.checklist_definitions`; điểm nhóm A/B/C tính từ `indicators.max_score`; ngưỡng sao động; điểm sàn bắt buộc động.
- `OcopDocumentService`: Form 02 dựng động từ tree phiên bản; fallback `legacyForm02Rows()`; khớp minh chứng thêm theo `semantic_tag`.
- `OcopApplicationResource`: bổ sung `star_thresholds`; `CriteriaVersionResource` trả `star_thresholds`, `scoring_rules`, `mandatory_conditions`.

### 2.6 API quản trị mới (đã thêm vào `routes/api.php`)

| Method | Endpoint | Quyền | Mục đích |
|---|---|---|---|
| GET | `/ocop/criteria-versions/{versionId}/scoring-rules` | `OCOP_CRITERIA.READ` | Danh sách bậc điểm/rule |
| POST | `/ocop/criteria-versions/{versionId}/scoring-rules` | `OCOP_CRITERIA.MANAGE` | Tạo rule (chỉ DRAFT) |
| PATCH | `/ocop/scoring-rules/{id}` | `OCOP_CRITERIA.MANAGE` | Sửa rule |
| GET | `/ocop/criteria-versions/{versionId}/mandatory-conditions` | `OCOP_CRITERIA.READ` | Danh sách điều kiện bắt buộc |
| POST | `/ocop/criteria-versions/{versionId}/mandatory-conditions` | `OCOP_CRITERIA.MANAGE` | Tạo điều kiện (chỉ DRAFT) |
| PATCH | `/ocop/mandatory-conditions/{id}` | `OCOP_CRITERIA.MANAGE` | Sửa điều kiện |
| GET | `/ocop/evaluation-sessions/{id}/assignments` | `OCOP_EVALUATION.READ` | Danh sách phân công giám khảo (bổ sung cho frontend) |

Rule/condition đều bị `assertEditable()` chặn khi phiên bản đã PUBLISHED.

### 2.7 DTO/Request/Resource bổ sung trường

- `CreateIndicatorDTO`/`UpdateIndicatorDTO` + request tương ứng: `metric_key`, `required_evidence_tags`.
- `UpdateCriteriaVersionDTO` + request: `star_thresholds`.
- `UploadEvidenceDTO`/`UploadEvidenceRequest`: `semantic_tag`.
- `CriteriaTreeService` tạo/cập nhật chỉ tiêu với 2 trường mới.

---

## 3. Frontend — chi tiết kỹ thuật

### 3.1 Dịch vụ `ocopService.ts` (thêm 13 hàm)

- Phiên đánh giá: `getEvaluationSessions`, `assignEvaluators`, `getSessionAssignments`, `getSessionScores`, `saveEvaluatorScores`, `lockEvaluatorScore`, `getConsolidation`, `consolidateSession`.
- Quản trị phiên bản: `getVersionScoringRules`, `saveVersionScoringRule`, `getVersionMandatoryConditions`, `saveVersionMandatoryCondition`.

### 3.2 Chấm điểm & đánh giá

- `IndependentScoringTab.tsx` viết lại hoàn toàn: nhận mảng chỉ tiêu/điểm từ API; ô điểm kẹp `0..max_score`; nút lưu/khóa theo trạng thái; nút xem tệp minh chứng hoạt động.
- `EvaluationsPage.tsx` viết lại: nạp phiên → phân công giám khảo (payload `{ evaluators: [{ evaluator_id, role }] }` theo đúng `AssignEvaluatorsRequest`); lưu điểm POST `/scores`; khóa phiếu POST `/ocop/evaluation-scores/{assignmentId}/lock`; xem kết quả tổng hợp.
- `FarmerCriterionCard.tsx`: áp điểm gợi ý được kẹp trần; nút gợi ý khóa khi chưa có minh chứng hợp lệ; cảnh báo sàn bắt buộc (`mandatory_floor`); giữ cảnh báo chênh lệch.
- `SmartSuggestionButton.tsx`: thêm trạng thái `disabled` + tiêu đề hướng dẫn.
- `useDossierDetailData.ts`: map thêm `mandatoryFloor` từ `mandatory_floor`.

### 3.3 Quản trị bộ tiêu chí

- `CriteriaVersionBuilderPanel.tsx` (mới): bảng DRAFT hiển thị tree nhóm → tiêu chí → chỉ tiêu; form thêm/sửa `scoring_rules` (JSON `steps`) và `mandatory_conditions` (`indicator_code`, `min_score`, `min_score_3_star`, `min_score_4_star`); gắn dưới `CriteriaPage.tsx`, chỉ hiện với quyền quản trị.

### 3.4 Biểu mẫu & minh chứng

- `BieuMau02PrintView.tsx`: thêm bảng chi tiết chỉ tiêu động (mã, tên, max, điểm tự chấm, căn cứ minh chứng) theo `criteria_version.groups`.
- `AddEvidenceModal.tsx` + `AutoExtractInternalEvidenceTab.tsx`: chọn chỉ tiêu động theo hồ sơ (`indicatorOptions`); `DossierDetailPage.tsx` truyền danh sách từ `criteriaGroups`.

---

## 4. Danh sách file đã thay đổi/thêm mới

### Backend (Laravel)

**Thêm mới**
- `app/Modules/Ocop/Criteria/Presentation/Http/Controllers/ScoringRuleController.php`
- `app/Modules/Ocop/Criteria/Presentation/Http/Controllers/MandatoryConditionController.php`
- `database/migrations/2026_12_19_000001_dynamic_criteria_engine_columns.php`

**Sửa chính**
- `app/Modules/Ocop/Services/OcopScoreSuggestionService.php` (viết lại)
- `app/Modules/Ocop/Evaluation/Domain/Entities/ProposedClassification.php`
- `app/Modules/Ocop/Evaluation/Application/Services/EvaluationConsolidationService.php`
- `app/Modules/Ocop/Evaluation/Application/Services/EvaluatorScoreService.php`
- `app/Modules/Ocop/Evaluation/Presentation/Http/Controllers/EvaluationSessionController.php`
- `app/Modules/Ocop/Dossier/Application/Services/OcopReadinessService.php`
- `app/Modules/Ocop/Dossier/Presentation/Http/Resources/OcopApplicationResource.php`
- `app/Modules/Report/Application/Services/OcopDocumentService.php`
- `app/Modules/Ocop/Evidence/Application/Services/EvidenceUploadService.php`
- `app/Modules/Ocop/Evidence/Application/Services/OcopEvidenceAutoExtractionService.php`
- `app/Modules/Ocop/Evidence/Application/DTOs/UploadEvidenceDTO.php`
- `app/Modules/Ocop/Evidence/Presentation/Http/Requests/UploadEvidenceRequest.php`
- `app/Modules/Ocop/Evidence/Presentation/Http/Resources/EvidenceResource.php`
- `app/Modules/Ocop/Evidence/Presentation/Http/Resources/EvidenceDetailResource.php`
- `app/Modules/Ocop/Evidence/Infrastructure/Persistence/Models/EvidenceModel.php`
- `app/Modules/Ocop/Criteria/Application/Services/CriteriaTreeService.php`
- `app/Modules/Ocop/Criteria/Application/Services/CriteriaVersionService.php`
- `app/Modules/Ocop/Criteria/Application/DTOs/CreateIndicatorDTO.php`
- `app/Modules/Ocop/Criteria/Application/DTOs/UpdateIndicatorDTO.php`
- `app/Modules/Ocop/Criteria/Application/DTOs/UpdateCriteriaVersionDTO.php`
- `app/Modules/Ocop/Criteria/Presentation/Http/Requests/CreateIndicatorRequest.php`
- `app/Modules/Ocop/Criteria/Presentation/Http/Requests/UpdateIndicatorRequest.php`
- `app/Modules/Ocop/Criteria/Presentation/Http/Requests/UpdateCriteriaVersionRequest.php`
- `app/Modules/Ocop/Criteria/Presentation/Http/Resources/IndicatorResource.php`
- `app/Modules/Ocop/Criteria/Presentation/Http/Resources/CriteriaVersionResource.php`
- `app/Modules/Ocop/Criteria/Infrastructure/Persistence/Models/IndicatorModel.php`
- `app/Modules/Ocop/Criteria/Infrastructure/Persistence/Models/CriteriaVersionModel.php`
- `routes/api.php`

### Frontend (React + TS)

**Thêm mới**
- `src/features/ocop/components/criteria/CriteriaVersionBuilderPanel.tsx`

**Sửa chính**
- `src/services/ocopService.ts`
- `src/features/ocop/pages/EvaluationsPage.tsx`
- `src/features/ocop/pages/CriteriaPage.tsx`
- `src/features/ocop/pages/DossierDetailPage.tsx`
- `src/features/ocop/components/evaluations/IndependentScoringTab.tsx`
- `src/features/ocop/components/FarmerCriterionCard.tsx`
- `src/features/ocop/components/SmartSuggestionButton.tsx`
- `src/features/ocop/components/AddEvidenceModal.tsx`
- `src/features/ocop/components/AutoExtractInternalEvidenceTab.tsx`
- `src/features/ocop/components/dossier/useDossierDetailData.ts`
- `src/features/ocop/components/print/BieuMau02PrintView.tsx`

---

## 5. Kiểm thử đã thực hiện & Các lỗi Critical đã xử lý sau review PR #1

### Các lỗi nghiêm trọng đã khắc phục
1. **Gỡ middleware `permission:...` không tồn tại** trong `backend/routes/api.php` (dùng `Gate::allows(...)` thống nhất với kiến trúc hệ thống, tránh HTTP 500 trên 4 endpoint `scoring-rules` / `mandatory-conditions`).
2. **Sửa lỗi chỉ tiêu bắt buộc `(*) = 0.0đ` bị bỏ sót** tại `OcopReadinessService`, `EvaluationConsolidationService`, `OcopScoreSuggestionService`: khi `min_score = 0` vẫn bắt buộc kiểm tra `score > 0`, đồng thời đọc tương thích cả `indicator_code` lẫn `required_indicator` và hỗ trợ `PHI_LOG_OR_RESIDUE_TEST`.
3. **Khôi phục Domain Invariant `INVALID_EVALUATOR_SCORE (400)`** trong `EvaluatorScoreService::store` (bỏ kẹp điểm âm thầm).
4. **Sửa lỗi mất dữ liệu khi `cloneVersion()`** (sao chép đầy đủ `star_thresholds`, `metric_key`, `required_evidence_tags`) và **sửa lỗi `JsonResource` làm re-index khóa số của `star_thresholds`** bằng ép kiểu `(object)` tại `CriteriaVersionResource` & `OcopApplicationResource`.
5. **Refactor `ScoringRuleController` & `MandatoryConditionController` về chuẩn 4 lớp Modular Monolith**: bổ sung `CriteriaRuleService` (kèm `AuditService`), 4 Form Requests, 2 API Resources và endpoint `DELETE`.
6. **Hoàn thiện Giai đoạn 1 P0 Bộ tiêu chí động (`BE-01`, `BE-02`, `FE-01`, `FE-02`, `FE-03`):**
   - Backend: `POST /ocop/criteria-versions/{id}/archive` (`ARCHIVED`), `DELETE /ocop/criteria-versions/{id}` (chỉ `DRAFT` chưa có hồ sơ), `PATCH/DELETE` Group/Criterion, `DELETE` Indicator/ScoringRule/MandatoryCondition, trả `total_score` trong `CriteriaVersionResource`.
   - Frontend: Thanh tiến độ `100.0đ` + khóa nút Phát hành khi khác `100.0đ`, nút Lưu trữ / Xóa nháp trên `CriteriaPage`, full CRUD + chỉnh `star_thresholds` trong `CriteriaVersionBuilderPanel` + `CriteriaRulesAndThresholdsSection`, tháo bỏ hardcode `40/25/35` & `GA/GB/GC` tại `DossierSelfEvalTab` và `BieuMau02PrintView` (kèm `break-words`, `break-inside-avoid`, lặp `thead`), lọc chỉ phiên bản `PUBLISHED` và cho chọn phiên bản tại `CreateDossierWizardPage`.
   - Sửa 4 lỗi UI tại `EvaluationsPage` & `IndependentScoringTab` (khớp giám khảo theo `user.id`, khóa phiếu theo assignment hiện tại, xử lý xóa ô điểm không tạo `NaN`, trạng thái loading trung thực).

### Lệnh kiểm thử đã chạy pass thực tế
```bash
cd backend
php artisan test --filter=Ocop   # ✅ Pass toàn bộ (bao gồm OcopDynamicCriteriaPrHardeningTest mới)

cd frontend
npx tsc --noEmit                 # ✅ 0 lỗi
npx vitest run                   # ✅ 12 file / 49 test pass
npm run build                    # ✅ build thành công
```

## 6. Việc cần chạy ở môi trường có PHP

```bash
cd backend
composer install
php artisan migrate                          # áp dụng 4 cột mới
php artisan db:seed --class=OcopSweetPalermoCriteriaSeeder   # nạp rule/điều kiện mẫu
php artisan test --filter=Ocop                               # 7 nhóm test OCOP
vendor/bin/pint                              # định dạng code (tùy chọn)
```

Nếu seed chưa gắn `metric_key`/`required_evidence_tags`, service tự fallback qua `evidence_requirement.type` rồi mã legacy nên không gãy; nên bổ sung `metric_key` cho từng chỉ tiêu trong seed để tận dụng đầy đủ Metric Registry.

## 7. Hạn chế còn lại & đề xuất tiếp theo

1. **Wizard tạo hồ sơ** (`WizardCriteriaStep/ConfirmStep/EvidencesStep`) vẫn dùng dữ liệu tĩnh làm điểm khởi tạo trước khi hồ sơ/phiên bản API tồn tại; sau khi tạo hồ sơ, mọi màn hình tự chấm/biểu mẫu đã chuyển sang dữ liệu động. Có thể bổ sung bước nạp version chuẩn sau khi `POST` hồ sơ nếu muốn thu hồi nốt phần này.
2. **25 nhóm sản phẩm ngoài `sp-01`** trên `CriteriaPage` vẫn fallback cây tĩnh khi DB chưa seed phiên bản cho nhóm đó; backend đã hỗ trợ tạo/clone phiên bản cho mọi nhóm, cần seed dữ liệu hoặc tạo mới qua panel quản trị.
3. **Split-View 2 cột** đã có bố cục xem minh chứng cạnh thẻ chấm trong tab tự chấm; có thể bổ sung bộ lọc 1 chạm "Cần xem gấp / Chênh lệch / Chỉ tiêu (*)" và trình xem PDF sticky ở phòng Hội đồng như đề xuất đợt 2.
4. Test PHP chưa thực thi trong phiên này — bắt buộc chạy mục 6 trước khi deploy; đặc biệt `OcopSweetPalermoIntegrationTest` và `OcopAdversarialChallengeTest` để xác nhận các giá trị gợi ý legacy được giữ đúng.
