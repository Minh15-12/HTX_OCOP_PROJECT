# KẾ HOẠCH KIỂM THỬ SAU KHI GỘP NHÁNH `feature/ocop-split-view-dynamic-criteria` VÀO `main`
> **Commit mốc trên `main`:** `1474fb9` (bao gồm merge `d621386`, fix CI/SelfAssessment `9c62484`, fix PostgreSQL 16 `1474fb9`)  
> **Môi trường kiểm thử:** Backend Laravel 11 + PHPUnit (SQLite & PostgreSQL 16), Frontend React + Vitest + TypeScript + ESLint, và Playwright E2E trên ứng dụng chạy thật (`http://localhost:3000` + `http://localhost:8000`).

---

## 1. PHẠM VI KIỂM THỬ

1. **Nhân bản phiên bản bộ tiêu chí OCOP (`CriteriaVersionService::cloneVersion`):**
   - API `POST /api/v1/ocop/criteria-versions/{id}/clone` & kiểm soát quyền `OCOP_CRITERIA.MANAGE`.
   - Kiểm tra deep-copy `Groups -> Criteria -> Indicators`, `ScoringRules`, `MandatoryConditions` sang bản `DRAFT`.
   - Chặn trùng `version_code` (`409 DUPLICATE_VERSION_CODE`), ghi `AuditService` (`CRITERIA_VERSION_CLONED`) liền mạch SHA-256.
   - Bảo toàn dữ liệu lịch sử: sửa bản `DRAFT` mới không làm thay đổi cấu trúc/điểm của phiên bản cũ và hồ sơ cũ.
2. **Cô lập tra cứu chỉ tiêu theo `criteria_version_id` của hồ sơ:**
   - Cùng mã chỉ tiêu (VD: `TC-A.1.1`) tồn tại ở 2 phiên bản: `SelfAssessmentService`, `EvidenceLinkService`, `EvidenceUploadService`, `OcopEvidenceAutoExtractionService` phải ánh xạ đúng `indicator_id` thuộc phiên bản của hồ sơ.
   - Gửi UUID chỉ tiêu thuộc phiên bản khác phải trả về `422 ERR_INDICATOR_VERSION_MISMATCH`.
   - Gửi mã chỉ tiêu không tồn tại trong phiên bản của hồ sơ phải trả về `404 INDICATOR_NOT_FOUND`.
3. **Kiểm soát hiệu lực & dung lượng minh chứng (`EvidenceResource` & Frontend helpers):**
   - `EvidenceResource`: `file_size == 0` trả về `'0 KB'` (không fallback `'2.1 MB'`); tính đúng `expiry_status` (`NO_EXPIRY`, `EXPIRED`, `EXPIRING_SOON`, `VALID`).
   - `evidenceHelpers.ts`: minh chứng `REJECTED`/`INVALID` hoặc `EXPIRED`/`validTo < today` bị loại khỏi `isEvidenceValidForMandatory()`.
4. **Cây tiêu chí động & Tính điểm động Frontend (`dynamicCriteriaHelper.ts`):**
   - Dựng cây từ `criteriaVersionDetail` của API; tự sinh 3 mức điểm khi chỉ tiêu mới/đổi `max_score`; tính đúng `partAScore`/`partAMax`, `partBScore`/`partBMax`, `partCScore`/`partCMax`, `totalScore`; fallback về `OCOP_QD148_CRITERIA_DATA` khi API chưa có `groups`.
5. **Tương thích PostgreSQL 16 (các lỗi đã sửa sau merge):**
   - `FarmingLogService::getMemberIssuedMaterials()` lọc theo `plot_id` truy vấn đúng cột `member_plot_assignments.plot_id`.
   - Kiểm tra lọc thông báo không dùng toán tử JSON `data->>'type'` trên cột `text` của PostgreSQL.
6. **Giao diện Split-View, Bộ lọc mới & Quản trị phiên bản (Playwright E2E trên hệ thống sống):**
   - Trang `/ocop/criteria`: chuyển phiên bản trên dropdown, mở modal Nhân bản (`sys_admin`).
   - Trang `/ocop/dossiers/{id}`: kiểm tra bộ lọc `Tất cả`, `(*) Tiêu chí bắt buộc`, `Cần xem gấp (URGENT)`, `Chênh lệch gợi ý (DISCREPANCY)`; bấm minh chứng ở cột trái mở Split-View cột phải (`LiveEvidenceDocumentViewer`) và highlight thẻ minh chứng đang xem.

---

## 2. MA TRẬN CA KIỂM THỬ THỰC THI

| ID | Tầng kiểm thử | Tên ca kiểm thử | Kết quả kỳ vọng |
| :--- | :--- | :--- | :--- |
| **TC-BE-01** | Backend Feature | Clone phiên bản tạo bản `DRAFT` độc lập, ghi Audit Log, bảo toàn bản nguồn & hồ sơ cũ | `201 Created`, đủ cây con + rules + conditions, sửa bản mới không đổi bản cũ |
| **TC-BE-02** | Backend Feature | RBAC & trùng mã khi Clone (`403` cho role thiếu quyền, `409` khi trùng `version_code`) | `403 FORBIDDEN`, `409 DUPLICATE_VERSION_CODE` |
| **TC-BE-03** | Backend Feature | Cô lập `criteria_version_id` khi cùng `code` ở 2 phiên bản (Self-assessment, Upload, Link, Attach Vault) | Bản ghi lưu trỏ đúng `indicator_id` thuộc phiên bản của hồ sơ |
| **TC-BE-04** | Backend Feature | Gửi UUID khác phiên bản (`422`) & `code` không thuộc phiên bản (`404`) | `422 ERR_INDICATOR_VERSION_MISMATCH`, `404 INDICATOR_NOT_FOUND` |
| **TC-BE-05** | Backend Feature | `EvidenceResource` trả `'0 KB'` khi `file_size = 0` và tính đúng `expiry_status` (`EXPIRED`, `EXPIRING_SOON`, `VALID`, `NO_EXPIRY`) | Đúng chuỗi kích thước & trạng thái hiệu lực |
| **TC-BE-06** | Backend PostgreSQL 16 | Toàn bộ PHPUnit suite (`--exclude-group=legacy-skip`) trên PostgreSQL 16 thật | 0 failed (kể cả `FarmingLogService` & `Batch3AgriOcopExportTest`) |
| **TC-FE-01** | Frontend Unit (Vitest) | `buildCriteriaGroupsFromDossier` & `calculateDynamicOcopScores` với cây động & fallback | Tính đúng điểm đạt/tối đa, sinh đúng 3 options khi đổi `max_score` |
| **TC-FE-02** | Frontend Unit (Vitest) | `evidenceHelpers` (`isSystemVerifiedEvidence`, `isEvidenceValidForMandatory`, `getEvidenceExpiryLabel`) | Loại bỏ `REJECTED`, `INVALID`, `EXPIRED`, `validTo < today` |
| **TC-FE-03** | Frontend Build & Lint | `tsc --noEmit`, `eslint --max-warnings 0`, `vitest run`, `vite build` | 0 lỗi, 0 warning |
| **TC-E2E-01** | Playwright E2E Live | Luồng `CriteriaPage` (dropdown phiên bản + modal Clone với `sys_admin`) | Hiển thị phiên bản, mở modal Nhân bản hoạt động đúng |
| **TC-E2E-02** | Playwright E2E Live | Luồng `DossierSelfEvalTab` Split-View & bộ lọc `URGENT` / `DISCREPANCY` | Lọc đúng, click minh chứng mở panel Split-View bên phải, không lỗi console/HTTP 500 |
