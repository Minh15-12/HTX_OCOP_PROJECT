# KẾ HOẠCH TRIỂN KHAI CHI TIẾT: KIỂM SOÁT PHỐI TRỘN TANK-MIX, HẬU KIỂM ICS 3 LUỒNG, XỬ LÝ SAI SÓT & KHO TRI THỨC NÔNG DƯỢC ĐỘNG CÓ PHIÊN BẢN

> **Mã tài liệu:** `43_KE_HOACH_TRIEN_KHAI_TANK_MIX_ICS_VA_KHO_TRI_THUC_NONG_DUOC.md`  
> **Dự án:** Hệ thống Quản lý Hợp tác xã Nông nghiệp & Số hóa Hồ sơ OCOP (`HTX_OCOP_PROJECT`)  
> **Phiên bản kế hoạch:** 1.0 (Technical Specification & Atomic Implementation Plan)  
> **Ngày lập:** 2026-12-09  
> **Trạng thái:** `PROPOSED` — Chờ Chủ dự án phê duyệt trước khi thực thi mã nguồn  
> **Tài liệu tham chiếu gốc:** [`AGENT.md`](../AGENT.md), [`docs/00_RULES_REGISTER.md`](./00_RULES_REGISTER.md), [`docs/31_FARMING_WORKFLOW.md`](./31_FARMING_WORKFLOW.md), [`docs/32_INVENTORY_WORKFLOW.md`](./32_INVENTORY_WORKFLOW.md), [`docs/35_APPROVAL_WORKFLOW.md`](./35_APPROVAL_WORKFLOW.md)

---

## MỤC LỤC

1. [Tổng quan mục tiêu, hiện trạng & phân định căn cứ](#1-tổng-quan-mục-tiêu-hiện-trạng--phân-định-căn-cứ)
2. [Sơ đồ Kiến trúc Tổng thể & Lộ trình Triển khai Toàn hệ thống](#2-sơ-đồ-kiến-trúc-tổng-thể--lộ-trình-triển-khai-toàn-hệ-thống)
3. [Kiến trúc Giải pháp: Kho Tri thức Nông dược Động & Có Phiên bản (Versioning)](#3-kiến-trúc-giải-pháp-kho-tri-thức-nông-dược-động--có-phiên-bản-versioning)
4. [Kế hoạch Cải tiến Chi tiết theo Tầng & Sơ đồ từng Bước](#4-kế-hoạch-cải-tiến-chi-tiết-theo-tầng--sơ-đồ-từng-bước)
   - [4.1. Giai đoạn 1 — Cải tiến Hạ tầng (Infrastructure & Runtime)](#41-giai-đoạn-1--cải-tiến-hạ-tầng-infrastructure--runtime)
   - [4.2. Giai đoạn 2 — Cải tiến Cơ sở dữ liệu (Database Schema, Versioning & Audit)](#42-giai-đoạn-2--cải-tiến-cơ-sở-dữ-liệu-database-schema-versioning--audit)
   - [4.3. Giai đoạn 3 — Cải tiến Backend (Modular Monolith 4 Lớp: Domain → App → Infra → HTTP)](#43-giai-đoạn-3--cải-tiến-backend-modular-monolith-4-lớp)
   - [4.4. Giai đoạn 4 — Cải tiến Hậu xử lý Sai sót, Duyệt Lô 3 Luồng & Liên kết Kho/KCS](#44-giai-đoạn-4--cải-tiến-hậu-xử-lý-sai-sót-duyệt-lô-3-luồng--liên-kết-khokcs)
   - [4.5. Giai đoạn 5 — Cải tiến Frontend (Ngoài đồng Poka-Yoke, Bàn ICS & Quản trị Danh mục)](#45-giai-đoạn-5--cải-tiến-frontend-ngoài-đồng-poka-yoke-bàn-ics--quản-trị-danh-mục)
   - [4.6. Giai đoạn 6 — Kiểm thử Toàn vẹn, Bảo mật Tenant & Nghiệm thu](#46-giai-đoạn-6--kiểm-thử-toàn-vẹn-bảo-mật-tenant--nghiệm-thu)
5. [Bảng Phân rã Công việc chi tiết (Atomic Work Breakdown Structure)](#5-bảng-phân-rã-công-việc-chi-tiết-atomic-work-breakdown-structure)
6. [Quản trị Rủi ro, Điểm cần Phê duyệt & Tiêu chí Nghiệm thu](#6-quản-trị-rủi-ro-điểm-cần-phê-duyệt--tiêu-chí-nghiệm-thu)

---

## 1. Tổng quan mục tiêu, hiện trạng & phân định căn cứ

### 1.1. Bối cảnh & 5 bài toán cần giải quyết đồng bộ
1. **Xung đột phối trộn thuốc BVTV (Tank-Mix Incompatibility):** Bảo vệ cây trồng, bảo vệ thiên địch và tuân thủ nguyên tắc 4 đúng khi xã viên pha trộn nhiều loại vật tư vào cùng 1 bình phun, **đồng thời phân biệt rạch ròi kịch bản "Chưa pha" (ngăn chặn/tách bình) vs. "Đã lỡ phun thực tế" (ghi nhận trung thực sự cố để giữ đúng `MAX(PHI)` và kích hoạt ICS/KCS)**.
2. **Chống ghi sai từ gốc ngoài đồng (Field Poka-Yoke):** Lọc đúng vật tư BVTV, khóa sửa tay PHI/hoạt chất/đơn vị đối với thuốc kho HTX, tính liều theo bình phun kèm cảnh báo lệch định mức, và liên kết số lô đã xuất kho (`BR-FARM-004`).
3. **Giảm tải Hậu kiểm ICS nhưng KHÔNG duyệt mù:** Phân luồng rủi ro tự động 3 cấp (**Xanh / Vàng / Đỏ**), cho phép duyệt theo lô có khóa an toàn ở server đối với Luồng Xanh, kết hợp màn hình **Split-View duyệt nối tiếp** & bộ soi chéo chống gian lận (trùng mã băm ảnh, ghi dồn).
4. **Hậu xử lý nhật ký ghi sai minh bạch (Audit-Safe Correction):** Xóa bỏ cơ chế ghi đè/xóa mất dấu; triển khai vòng đời **`Revisions` (có Diff) / `VOIDED` / `Amendments` (sau thu hoạch/khóa sổ)** gắn chặt với chuỗi băm SHA-256 và cảnh báo thu hồi lô.
5. **Kho Tri thức Nông dược Động & Có Phiên bản (Versioned Catalog):** Gỡ bỏ hoàn toàn hard-code hoạt chất cấm (`ProhibitedPesticides.php`), từ điển PHI (`pesticidePhiDictionary.ts`) và ngưỡng ICS cứng (`48h`, `50m`), chuyển sang mô hình **Versioning có ngày hiệu lực** (tương tự `criteria_versions` của phân hệ OCOP) để thích ứng vĩnh viễn khi Thông tư pháp luật hoặc thuốc ngoài thị trường thay đổi.

### 1.2. Hiện trạng mã nguồn (`FACT` & `GAP`)

| Hạng mục | Hiện trạng (`FACT`) | Lỗ hổng cần khắc phục (`GAP`) |
| :--- | :--- | :--- |
| **Danh mục hoạt chất cấm** | Hard-code 31 hoạt chất trong `backend/app/Shared/Domain/Constants/ProhibitedPesticides.php` | Khi Bộ NN&MT ban hành Thông tư thay thế TT 75/2025/TT-BNNMT, buộc phải sửa code & deploy lại; không phân biệt hiệu lực theo `activity_date` của mùa vụ cũ vs. mới. |
| **Từ điển hoạt chất & PHI** | Hard-code 15 mục trong `frontend/src/features/agriculture/data/pesticidePhiDictionary.ts` | Không có nhóm tương kỵ, không có định mức chuẩn, không quản trị được qua UI và không tự học khi có thuốc mới ngoài thị trường. |
| **Kiểm soát Tank-Mix** | `FieldTankMixSection.tsx` & `FarmingLogService.php` mới tính `MAX(PHI)` và chặn trùng `material_id` ở FE | Chưa kiểm tra tương kỵ Sinh học↔Hóa học, pH/kết tủa, trùng hoạt chất, trùng IRAC/FRAC, hay lịch sử `BIOCONTROL` 21 ngày; dropdown kho đang lẫn cả thùng carton/hạt giống/phân gốc; nông dân tự sửa tay được `phi_days` và `unit`. |
| **Ngưỡng hậu kiểm ICS** | Hard-code `48` giờ (`FarmingLogService.php:222`) và `50.0m` (`FarmingLogService.php:935`) | Vi phạm nguyên tắc tách `COOP_POLICY` khỏi code; chưa tận dụng `SystemSettingController` (`cooperatives.legal_information['system_settings']`). |
| **Bàn hậu kiểm ICS** | Chỉ có `POST /farming-logs/{id}/verify` đơn lẻ; chỉ lọc `is_backdated` và `is_gps_verified` | Phải click duyệt từng dòng 1–1; chưa có phân luồng rủi ro 3 cấp, chưa có duyệt lô khóa an toàn, chưa kiểm tra trùng ảnh SHA-256 hay ghi dồn. |
| **Xử lý nhật ký ghi sai** | `updateLog()` ghi đè trực tiếp, xóa `farming_log_items` cũ, xóa `rejection_reason`, không băm lại SHA-256 | Mất lịch sử đính chính trên sổ VietGAP; xã viên ngoài đồng không có nút tự sửa/giải trình lại bản ghi `REJECTED`; chưa có luồng `VOIDED` và `Amendment` sau thu hoạch. |

### 1.3. Phân định rạch ròi Căn cứ Pháp lý vs. Quy chế HTX (`docs/00_RULES_REGISTER.md`)

| Phân loại | Nội dung áp dụng trong kế hoạch này | Quyền chỉnh sửa |
| :--- | :--- | :--- |
| **`LEGAL_STATUTE`** | Danh mục thuốc BVTV được phép/cấm sử dụng (**Thông tư 75/2025/TT-BNNMT** và các Thông tư sửa đổi kế tiếp); Giới hạn dư lượng tối đa MRL (**Thông tư 50/2016/TT-BYT**); Chế tài quản lý mã số vùng trồng; Quyền hạn thành viên theo **Luật HTX 17/2023/QH15**. | Chỉ cập nhật bằng phiên bản Danh mục Pháp lý mới (`SYSTEM_ADMIN` / `CRITERIA_ADMIN`). **HTX không được tắt/nới lỏng.** |
| **`TECH_STANDARD`** | Nhật ký canh tác đủ 10 trường dữ liệu & truy xuất nguồn gốc (**TCVN 12850:2019**, **Thông tư 17/2021/TT-BNNPTNT**); Nguyên tắc 4 đúng, lưu vết đính chính không tẩy xóa và Hệ thống Kiểm soát Nội bộ ICS (**VietGAP TCVN 11892-1:2017**); Chuỗi băm mật mã **NIST SHA-256** *(tuyệt đối không viện dẫn nhầm TT 02/2024/TT-BNNPTNT)*. | Bắt buộc tuân thủ toàn hệ thống. |
| **`COOP_POLICY`** | Dung sai GPS (`50m`), cửa sổ ghi trễ (`48h`), thời gian bảo vệ thiên địch (`21 ngày`), hệ số cảnh báo lệch liều (`2.0× / 0.2×`), dải EC/pH mục tiêu, quy tắc ép `SPRAYING` vào Luồng Vàng, tỷ lệ spot-check lô xanh (`15%`), ngưỡng số bản ghi/lô. | Cấu hình linh hoạt theo từng HTX tại `SystemSettings` trong biên an toàn min/max (ghi Audit Log khi thay đổi). |
| **`SYSTEM_DESIGN`** | Modular Monolith 4 lớp, Cô lập Tenant toàn luồng (**Nguyên tắc A**), Kiểm chứng DB state & chống tương tranh `lockForUpdate` (**Nguyên tắc B**), Thay đổi phẫu thuật (**Nguyên tắc C**), Atomic Git Commits (**Nguyên tắc D**), Anti-truncation & đa phương thức xuất (`R-SYS-011/012/013`), giữ nguyên phạm vi ẩn 3 module ngoài OCOP. | Quy chuẩn kỹ thuật bắt buộc của repository. |

---

## 2. Sơ đồ Kiến trúc Tổng thể & Lộ trình Triển khai Toàn hệ thống

### 2.1. Sơ đồ Kiến trúc Tổng thể (End-to-End Architecture)

```mermaid
flowchart TB
    subgraph INFRA["TẦNG HẠ TẦNG (Infrastructure & Runtime)"]
        PG[("PostgreSQL 16\n(UUID, JSONB, Partial Index)")]
        REDIS[("Redis 7\n(Catalog Cache, Lock, Queue)")]
        MINIO[("MinIO S3\n(Ảnh hiện trường + SHA-256)")]
        WORKER["Laravel Queue Worker\n(htx-ocop-queue)"]
        SCHED["Laravel Scheduler\n(htx-ocop-scheduler)"]
    end

    subgraph KB["KHO TRI THỨC NÔNG DƯỢC ĐỘNG (Versioned Knowledge Base)"]
        CATVER["pesticide_catalog_versions\n(TT75-2025 -> TTxx-2027...)"]
        INGRED["pesticide_active_ingredients\n(ALLOWED / RESTRICTED / BANNED)"]
        RULES["tank_mix_compatibility_rules\n(Tầng Nhóm + Tầng Ngoại lệ)"]
        ICSCONF["HTX ICS Policy Settings\n(COOP_POLICY trong biên an toàn)"]
    end

    subgraph BACKEND["TẦNG BACKEND (Modular Monolith 4 Lớp)"]
        CATSVC["AgrochemicalCatalogService\n(Resolve theo activity_date & Import Diff)"]
        MIXSVC["TankMixCompatibilityService\n(3-Tier Check + 21d Bio + Dose Guard)"]
        PRESVC["FarmingLogPrecheckService\n(Chấm Risk Tier: GREEN / YELLOW / RED)"]
        LOGSVC["FarmingLogService\n(Create, BatchVerify, Revision, Void, Amend)"]
        INVSYNC["InventoryRegulatoryGuard\n(Quét kho -> Khóa xuất vật tư cấm)"]
        KCSSVC["HarvestService & LotRecall\n(PHI Guard + KCS Quick Lab + Recall)"]
    end

    subgraph FRONTEND["TẦNG FRONTEND (React 18 + PWA IndexedDB v2)"]
        FIELD["Tác nghiệp Ngoài đồng\n(Poka-Yoke + Đèn 3 Cấp + Offline Cache)"]
        ICS["Bàn Hậu kiểm ICS\n(3 Luồng + Duyệt Lô + Split-View + Diff)"]
        ADMIN["Quản trị Danh mục BVTV & Cấu hình ICS\n(Import Excel/JSON + Preview Diff)"]
    end

    CATVER --> CATSVC
    INGRED --> CATSVC
    RULES --> MIXSVC
    ICSCONF --> PRESVC

    CATSVC <--> REDIS
    CATSVC --> INVSYNC
    CATSVC --> MIXSVC
    MIXSVC --> LOGSVC
    PRESVC --> LOGSVC
    LOGSVC --> PG
    LOGSVC --> MINIO
    LOGSVC --> WORKER
    WORKER --> KCSSVC
    SCHED --> CATSVC

    FIELD <-->|REST API + Offline Sync| LOGSVC
    FIELD <-->|Pre-Mix Check + Cache Rules| MIXSVC
    ICS <-->|BatchVerify / Diff / Approve| LOGSVC
    ADMIN <-->|Import Version / Update ICS| CATSVC
    ADMIN <-->|Cấu hình COOP_POLICY| ICSCONF
```

### 2.2. Sơ đồ Lộ trình Triển khai Tổng thể (6 Giai đoạn Tuần tự)

```mermaid
flowchart LR
    P1["GĐ 1: Hạ tầng\n(Redis Cache Keys,\nQueue Priority,\nMinIO Hash, IDB v2)"]
    P2["GĐ 2: Cơ sở dữ liệu\n(7 Migrations mới,\nIndexes, Constraints,\nSeeders TT75 & Rules)"]
    P3["GĐ 3: Backend Core\n(Kho Tri thức Versioned,\nICS Policy Config,\nTank-Mix Engine)"]
    P4["GĐ 4: Backend ICS & Sai sót\n(Pre-Check 3 Luồng,\nBatchVerify Guard,\nRevision/Void/Amend)"]
    P5["GĐ 5: Frontend & PWA\n(Poka-Yoke Ngoài đồng,\nBàn ICS Split-View,\nAdmin Catalog UI)"]
    P6["GĐ 6: Kiểm thử & Go-Live\n(Unit/Feature Tests,\nTenant Pen-Test,\nDB Integrity & E2E)"]

    P1 --> P2 --> P3 --> P4 --> P5 --> P6
```

> **Lưu ý về thứ tự thực thi kỹ thuật:** Mặc dù tài liệu phân tích kiến trúc đi từ **Hạ tầng → Cơ sở dữ liệu → Backend → Frontend**, khi viết code thực tế cần tạo **Migration CSDL (GĐ 2)** trước các **Service Backend (GĐ 3–4)** để Eloquent Model, Test và Seeder vận hành ngay mà không lỗi schema. Toàn bộ thiết kế tuân thủ **Nguyên tắc C (Surgical Change)**: chỉ mở rộng bảng/service mới và bổ sung các cột tương thích ngược (nullable / có default), không phá vỡ các API đang chạy ổn định.

---

## 3. Kiến trúc Giải pháp: Kho Tri thức Nông dược Động & Có Phiên bản (Versioning)

### 3.1. Nguyên lý cốt lõi (Tái sử dụng chuẩn Versioning của phân hệ OCOP)
Hệ thống đã áp dụng thành công mô hình Versioning cho Bộ tiêu chí OCOP (`criteria_versions` với `version_code`, `effective_from`, `effective_to`, `status: DRAFT | PUBLISHED | RETIRED`). Kho Tri thức Nông dược áp dụng đúng mô hình này để đảm bảo **3 bất biến**:
1. **Bất biến Lịch sử (Time-Travel Compliance):** Mọi nhật ký canh tác được đánh giá theo **đúng phiên bản Thông tư có hiệu lực tại `activity_date`** (nhật ký phun năm 2025 đối chiếu TT 25/2024; nhật ký năm 2026 đối chiếu TT 75/2025; nhật ký năm 2027 đối chiếu TT mới mà không làm sai hồi tố sổ cũ).
2. **Bất biến Mở rộng Zero-Code:** Khi thị trường xuất hiện thuốc mới, chỉ cần gắn nhóm thuộc tính (`compatibility_tags`) là luật tương kỵ tầng nhóm tự động áp dụng ngay; khi có Thông tư mới, Admin chỉ cần Import file Excel/JSON + xem Diff Preview và bấm Publish.
3. **Bất biến An toàn Chuỗi Kho → Ruộng → Offline:** Publish phiên bản mới tự động quét ngược tồn kho (`materials`) để khóa xuất các vật tư chứa hoạt chất mới bị cấm, đồng thời nâng `catalog_version_hash` để mọi điện thoại PWA tự đồng bộ lại cache Offline khi có mạng.

### 3.2. Sơ đồ Kiến trúc Kho Tri thức Nông dược Động & Cơ chế Versioning

```mermaid
flowchart TD
    subgraph SOURCES["NGUỒN CẬP NHẬT TRI THỨC"]
        S1["Thông tư mới của Bộ NN&MT\n(File Excel / CSV / JSON chuẩn)"]
        S2["Khuyến cáo hãng / Cục BVTV\n(Cảnh báo tương kỵ MSDS mới)"]
        S3["Thuốc mới ngoài thị trường\n(Nông dân chụp nhãn -> Luồng Vàng)"]
    end

    subgraph VERSIONING["HỆ QUẢN TRỊ PHIÊN BẢN (Agrochemical Versioning Engine)"]
        V_DRAFT["Bản nháp Phiên bản\n(status = DRAFT)"]
        V_DIFF["Bộ phân tích Diff & Tác động\n(+Hoạt chất mới, +Cấm mới,\nSố vật tư kho HTX bị ảnh hưởng)"]
        V_PUB["Phiên bản Đang hiệu lực\n(status = PUBLISHED,\neffective_from <= date <= effective_to)"]
        V_RET["Phiên bản Lưu trữ Lịch sử\n(status = RETIRED,\nchỉ đọc để hậu kiểm vụ cũ)"]
    end

    subgraph TWO_TIER_RULES["CƠ CHẾ LUẬT TƯƠNG KỴ 2 TẦNG"]
        T1["Tầng 1: Luật theo Nhóm thuộc tính\n(BIO_FUNGUS x CHEM_FUNGICIDE,\nOIL_NEEM x SULFUR, CALCIUM x PHOSPHATE...)"]
        T2["Tầng 2: Ngoại lệ Cặp Hoạt chất\n(Global Override hoặc HTX Override)"]
    end

    subgraph PROPAGATION["LAN TRUYỀN ĐỒNG BỘ TỨC THÌ (Propagation)"]
        P_CACHE["1. Làm mới Redis Cache\n& tăng catalog_version_hash"]
        P_INV["2. Queue Job Quét Kho HTX\n-> Đánh dấu materials:\nREGULATORY_RESTRICTED\n(Chặn StockIssue xuất kho)"]
        P_NOTIF["3. Thông báo Giám đốc & Thủ kho\n(Danh sách lô tồn cần thu hồi/tiêu hủy)"]
        P_PWA["4. Client PWA kiểm tra hash\n-> Cập nhật IndexedDB v2\ncho chế độ Offline ngoài đồng"]
    end

    S1 --> V_DRAFT
    S2 --> T2
    S3 -->|KTV bấm Chuẩn hóa từ ảnh nhãn| V_PUB

    V_DRAFT --> V_DIFF
    V_DIFF -->|Admin xác nhận Publish| V_PUB
    V_PUB -->|Khi có bản mới thay thế| V_RET

    V_PUB --> TWO_TIER_RULES
    V_PUB --> P_CACHE
    V_PUB --> P_INV
    P_INV --> P_NOTIF
    P_CACHE --> P_PWA
```

### 3.3. Sơ đồ Tuần tự: Vòng đời Cập nhật Thông tư Mới & Tự học Thuốc mới (`sequenceDiagram`)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as SYSTEM_ADMIN / CRITERIA_ADMIN
    participant UI as AgrochemicalCatalogPage
    participant CatSvc as AgrochemicalCatalogService
    participant DB as PostgreSQL 16
    participant Redis as Redis Cache & Queue
    participant Job as ScanInventoryRegulatoryJob
    participant Inv as StockIssueService
    actor Owner as HTX_OWNER / STOREKEEPER

    rect rgb(240, 249, 255)
        Note over Admin,Owner: Luồng A — Phát hành Phiên bản Thông tư Pháp lý Mới (VD: TTxx-2027)
        Admin->>UI: Upload Excel/JSON danh mục Thông tư mới
        UI->>CatSvc: POST /agrochemical-catalog/versions/import-preview
        CatSvc->>DB: So sánh với phiên bản PUBLISHED hiện tại + Quét bảng materials
        CatSvc-->>UI: Trả Diff Preview (+mới, +cấm, N vật tư tồn kho bị ảnh hưởng)
        Admin->>UI: Xác nhận "Phát hành Phiên bản" (effective_from)
        UI->>CatSvc: POST /agrochemical-catalog/versions/{id}/publish
        CatSvc->>DB: Transaction: Set bản cũ RETIRED (effective_to), Set bản mới PUBLISHED + Audit SHA-256
        CatSvc->>Redis: Invalidate cache cũ + cập nhật catalog_version_hash mới
        CatSvc->>Redis: Dispatch ScanInventoryRegulatoryJob (mang tenant list)
        Redis->>Job: Thực thi nền theo từng cooperative_id (Tenant Isolation)
        Job->>DB: Chuyển material chứa hoạt chất mới cấm -> status = REGULATORY_RESTRICTED
        Job->>Owner: Gửi thông báo khẩn (Danh sách SKU bị đình chỉ xuất kho)
        Note over Inv: Từ lúc này mọi lệnh xuất kho SKU bị cấm bị chặn HTTP 422
    end

    rect rgb(254, 249, 231)
        Note over Admin,Owner: Luồng B — Tự học có kiểm soát (Human-in-the-Loop) khi nông dân mua thuốc mới
        actor Farmer as Xã viên ngoài đồng
        actor Officer as AGRICULTURE_OFFICER (ICS)
        Farmer->>UI: Nhập thuốc mua ngoài chưa có trong từ điển + Chụp ảnh nhãn chai
        UI->>DB: Lưu FarmingLog gắn cờ UNKNOWN_MATERIAL -> Đẩy thẳng Luồng Vàng
        Officer->>UI: Mở Bàn hậu kiểm Split-View xem ảnh nhãn hoạt chất & PHI
        Officer->>CatSvc: Bấm "Chuẩn hóa & Lưu vào Từ điển HTX" (POST /agrochemical-catalog/ingredients/promote)
        CatSvc->>DB: Tạo bản ghi hoạt chất/vật tư HTX (scope = COOPERATIVE) + gắn compatibility_tags
        CatSvc->>Redis: Cập nhật catalog_version_hash của HTX
    end
```

---

## 4. Kế hoạch Cải tiến Chi tiết theo Tầng & Sơ đồ từng Bước

### 4.1. Giai đoạn 1 — Cải tiến Hạ tầng (Infrastructure & Runtime)

#### Mục tiêu cải tiến hạ tầng
Khai thác tối đa hạ tầng Docker đã có trong [`docker-compose.yml`](../docker-compose.yml) (`postgres:16-alpine`, `redis:7-alpine`, `minio`, `htx-ocop-queue`, `htx-ocop-scheduler`) mà không tăng thêm container mới, nâng cấp các cơ chế caching, queue priority, băm ảnh chống trùng và PWA offline store:

1. **Redis Cache Namespace & Versioning (`config/cache.php` & `AgrochemicalCacheKey`):**
   - Cache danh mục hoạt chất đang hiệu lực và luật tương kỵ theo key phân tách tenant:
     - Global catalog: `agrochem:catalog:active:{date}` (TTL 6h, invalidate ngay khi Publish).
     - Tenant override + ICS policy: `agrochem:tenant:{cooperative_id}:rules:v{hash}`.
     - Lưu `catalog_version_hash` (SHA-256 rút gọn 16 ký tự) vào Redis để trả qua header `X-Agrochem-Catalog-Version` và API bootstrap cho PWA.
2. **Phân luồng Queue Priority trên `htx-ocop-queue`:**
   - Nâng cấp lệnh worker trong [`docker-compose.yml`](../docker-compose.yml#L64) thành `--queue=critical,default` để các cảnh báo xung đột Tank-Mix nghiêm trọng (`CONFLICT_ACKNOWLEDGED`), khóa tồn kho vật tư vừa bị cấm (`ScanInventoryRegulatoryJob`) và cảnh báo thu hồi lô (`LotRecall`) được xử lý ưu tiên ngay lập tức, không bị nghẽn sau các job xuất báo cáo/export nặng.
3. **Bổ sung Scheduled Jobs trong [`backend/routes/console.php`](../backend/routes/console.php):**
   - `CheckEffectiveAgrochemicalCatalogJob` (chạy `00:01` hàng ngày): Tự động kích hoạt phiên bản Thông tư có `status = SCHEDULED` đến ngày `effective_from` và kích hoạt quét kho.
   - `CheckStalePendingIcsLogsJob` (chạy `07:00` hàng ngày): Nhắc Cán bộ kỹ thuật / Giám đốc HTX nếu có bản ghi Luồng Đỏ/Vàng tồn đọng quá ngưỡng giờ quy định chưa hậu kiểm.
4. **Hạ tầng Media & Chống Ảnh trùng trên MinIO / Local Fallback:**
   - Khi upload ảnh hiện trường (hoặc gửi base64 từ PWA), chuẩn hóa lưu file vào MinIO bucket `htx-ocop-evidence/farming-logs/{cooperative_id}/{yyyy-mm}/` (thay vì lưu chuỗi base64 khổng lồ vào cột JSON trong DB gây phình bảng `farming_logs`), đồng thời tính **`sha256_file`** lưu vào bảng `farming_log_attachments` để phát hiện tức thì hành vi nộp lại ảnh cũ.
5. **Nâng cấp Offline PWA IndexedDB lên Version 2 (`frontend/src/features/agriculture/utils/offlineLogStorage.ts`):**
   - Giữ nguyên store `farming_logs_queue`, bổ sung thêm 2 object store cục bộ:
     - `agrochem_catalog_cache`: lưu danh sách hoạt chất cấm, từ điển hoạt chất, luật tương kỵ nhóm & `catalog_version_hash`.
     - `ics_policy_cache`: lưu ngưỡng cấu hình HTX (dung sai GPS, hệ số lệch liều) để cảnh báo ngoài ruộng ngay cả khi mất sóng 4G.

#### Sơ đồ Triển khai Giai đoạn 1 (Hạ tầng)

```mermaid
flowchart LR
    subgraph DOCKER["Docker Stack Hiện Có"]
        API["htx-ocop-backend\n(Laravel 11)"]
        Q["htx-ocop-queue\n(--queue=critical,default)"]
        SC["htx-ocop-scheduler\n(00:01 Catalog / 07:00 ICS)"]
        RD[("Redis 7\nCache + Queue + Lock")]
        MN[("MinIO S3\nfarming-logs/coop/ym/")]
    end

    subgraph PWA["Thiết bị Ngoài đồng (PWA)"]
        IDB1[("IndexedDB v2\nfarming_logs_queue")]
        IDB2[("IndexedDB v2\nagrochem_catalog_cache")]
        IDB3[("IndexedDB v2\nics_policy_cache")]
    end

    SC -->|00:01 & 07:00| RD
    RD -->|Priority critical| Q
    API <-->|Versioned Hash Cache| RD
    API -->|Upload + SHA-256| MN
    API <-->|Sync Hash & Rules| IDB2
    API <-->|Sync ICS Policy| IDB3
    IDB1 -->|Batch Sync Idempotent| API
```

---

### 4.2. Giai đoạn 2 — Cải tiến Cơ sở dữ liệu (Database Schema, Versioning & Audit)

> **Nguyên tắc bắt buộc (`AGENTS.md` Trụ cột IV mục 5):** Không sửa các file migration cũ đã chạy; tạo bộ migration mới có khả năng `up()` / `down()` an toàn, dùng khóa chính `uuid`, khóa ngoại rõ ràng, index tối ưu cho truy vấn theo `cooperative_id` và `activity_date`, không dùng số thực nhị phân cho lượng vật tư (`decimal(12,4)`).

#### Danh sách 7 Migration mới cần tạo

| # | File Migration đề xuất | Bảng tác động | Mục đích & Ràng buộc chính |
| :---: | :--- | :--- | :--- |
| 1 | `2026_12_10_000001_create_pesticide_catalog_versions_table.php` | `pesticide_catalog_versions` | Quản lý phiên bản Thông tư (`version_code` unique, `legal_document_no`, `name`, `effective_from`, `effective_to`, `status: DRAFT\|SCHEDULED\|PUBLISHED\|RETIRED`, `catalog_hash`, `source_metadata` jsonb, `published_by`, `published_at`). |
| 2 | `2026_12_10_000002_create_pesticide_active_ingredients_table.php` | `pesticide_active_ingredients` | Danh mục hoạt chất theo phiên bản (`catalog_version_id`, `cooperative_id` nullable — null là chuẩn quốc gia, có UUID là từ điển riêng HTX; `canonical_name`, `normalized_name`, `aliases` jsonb, `regulatory_status: ALLOWED\|RESTRICTED\|BANNED`, `category: BIO\|CHEMICAL\|MINERAL`, `resistance_group`, `compatibility_tags` jsonb, `default_phi_days`, `recommended_dose_min`, `recommended_dose_max`, `dose_unit`, `mrl_limits` jsonb, `crop_scopes` jsonb). Index unique `(catalog_version_id, cooperative_id, normalized_name)`. |
| 3 | `2026_12_10_000003_create_tank_mix_compatibility_rules_table.php` | `tank_mix_compatibility_rules` | Luật tương kỵ 2 tầng (`cooperative_id` nullable, `rule_code`, `match_type: TAG_PAIR\|INGREDIENT_PAIR\|FORMULATION_PAIR\|TEMPORAL_WINDOW`, `left_key`, `right_key`, `window_days` nullable, `severity: PROHIBITED\|CRITICAL_CONFLICT\|CAUTION`, `reason`, `recommendation`, `source_reference`, `is_active`, `is_system_locked`). |
| 4 | `2026_12_10_000004_enhance_farming_logs_for_tank_mix_and_ics_triage.php` | `farming_logs` & `farming_log_items` | Mở rộng `farming_logs`: `catalog_version_id` (UUID FK), `compatibility_status` (`SAFE\|CAUTION\|CONFLICT_ACKNOWLEDGED`), `compatibility_warnings` (jsonb), `conflict_acknowledged_at`, `conflict_acknowledgement_note`, `ics_risk_tier` (`GREEN\|YELLOW\|RED`), `precheck_results` (jsonb), `ics_policy_snapshot` (jsonb), `revision_count` (int default 0), `void_reason` (text), `voided_by`, `voided_at`, `batch_verify_id` (uuid nullable), `requires_kcs_lab` (bool default false).<br>Mở rộng `farming_log_items`: `ingredient_id` (UUID nullable), `is_unknown_material` (bool default false), `dose_per_tank` (decimal 12,4), `tank_capacity_liters` (decimal 10,2), `tank_count` (decimal 10,2), `compatibility_tags_snapshot` (jsonb). |
| 5 | `2026_12_10_000005_create_farming_log_revisions_and_amendments_tables.php` | `farming_log_revisions`, `farming_log_amendments` | Lưu toàn bộ lịch sử sửa sai trước thu hoạch (`farming_log_revisions`: `farming_log_id`, `version_no`, `snapshot_before` jsonb, `snapshot_after` jsonb, `diff_summary` jsonb, `rejection_reason`, `correction_reason`, `corrected_by`, `prev_hash`, `hash_sha256`) và biên bản đính chính nối thêm sau thu hoạch/khóa sổ (`farming_log_amendments`: `farming_log_id`, `amendment_type`, `reason`, `corrected_fields` jsonb, `phi_impact_detected` bool, `triggered_recall_lot_ids` jsonb, `created_by`, `approved_by`, `hash_sha256`). |
| 6 | `2026_12_10_000006_create_farming_log_attachments_table.php` | `farming_log_attachments` | Tách ảnh hiện trường chuẩn hóa + chống ảnh trùng (`id`, `cooperative_id`, `farming_log_id`, `storage_disk`, `storage_path`, `sha256_hash`, `mime_type`, `file_size_bytes`, `attachment_role: FIELD_EVIDENCE\|PESTICIDE_LABEL\|CONFLICT_PROOF`, `is_duplicate_hash` bool, `duplicate_of_log_id` uuid nullable). Index `(cooperative_id, sha256_hash)`. |
| 7 | `2026_12_10_000007_enhance_materials_and_seed_reference_flags.php` | `materials` | Thêm cột `regulatory_status` (`COMPLIANT\|RESTRICTED\|REGULATORY_RESTRICTED`), `active_ingredient_id` (uuid nullable), `restricted_reason` (text nullable), `restricted_at` (timestamp nullable). Index `(cooperative_id, regulatory_status)` để `StockIssueService` kiểm tra cực nhanh. |

#### Sơ đồ Thực thể Quan hệ CSDL (ERD — Giai đoạn 2)

```mermaid
erDiagram
    pesticide_catalog_versions ||--o{ pesticide_active_ingredients : "contains"
    pesticide_catalog_versions ||--o{ farming_logs : "evaluated_under"
    cooperatives ||--o{ pesticide_active_ingredients : "optional_htx_dictionary"
    cooperatives ||--o{ tank_mix_compatibility_rules : "optional_htx_rules"
    cooperatives ||--o{ materials : "owns"
    pesticide_active_ingredients ||--o{ materials : "standardizes"

    farming_logs ||--o{ farming_log_items : "tank_mix_items"
    farming_logs ||--o{ farming_log_revisions : "pre_harvest_history"
    farming_logs ||--o{ farming_log_amendments : "post_harvest_addendum"
    farming_logs ||--o{ farming_log_attachments : "evidence_photos_sha256"
    materials ||--o{ farming_log_items : "references"

    pesticide_catalog_versions {
        uuid id PK
        string version_code UK
        string legal_document_no
        date effective_from
        date effective_to
        string status
        string catalog_hash
    }

    pesticide_active_ingredients {
        uuid id PK
        uuid catalog_version_id FK
        uuid cooperative_id FK
        string canonical_name
        string normalized_name
        jsonb aliases
        string regulatory_status
        string resistance_group
        jsonb compatibility_tags
        int default_phi_days
    }

    tank_mix_compatibility_rules {
        uuid id PK
        uuid cooperative_id FK
        string rule_code
        string match_type
        string left_key
        string right_key
        int window_days
        string severity
        boolean is_system_locked
    }

    farming_logs {
        uuid id PK
        uuid catalog_version_id FK
        string status
        string compatibility_status
        jsonb compatibility_warnings
        string ics_risk_tier
        jsonb precheck_results
        int revision_count
        uuid batch_verify_id
        boolean requires_kcs_lab
        string hash_sha256
    }

    farming_log_revisions {
        uuid id PK
        uuid farming_log_id FK
        int version_no
        jsonb snapshot_before
        jsonb diff_summary
        text correction_reason
        string hash_sha256
    }

    farming_log_amendments {
        uuid id PK
        uuid farming_log_id FK
        string amendment_type
        jsonb corrected_fields
        boolean phi_impact_detected
        string hash_sha256
    }

    farming_log_attachments {
        uuid id PK
        uuid cooperative_id FK
        uuid farming_log_id FK
        string storage_path
        string sha256_hash
        boolean is_duplicate_hash
    }
```

#### Seeders đi kèm Giai đoạn 2
- **`AgrochemicalCatalogSeeder` (idempotent):**
  - Khởi tạo phiên bản gốc `TT75-2025-BNNMT` (`effective_from = 2026-02-10`, `status = PUBLISHED`).
  - Nạp đầy đủ **31 hoạt chất CẤM** (chuyển từ `ProhibitedPesticides.php` sang DB), **20+ hoạt chất được phép phổ biến trên rau/ớt chuông** (gồm toàn bộ 15 hoạt chất từ `pesticidePhiDictionary.ts` + các hoạt chất đã đối chiếu trong `docs/nhat_ky_canh_tac_extracted.txt` như `Cyantraniliprole`, `Spinetoram`, `Afidopyropen`, `Spiromesifen`, `Boscalid`, `Pyraclostrobin`, `Metiram` kèm `IRAC`/`FRAC`, `compatibility_tags`, `default_phi_days`, `recommended_dose_min/max`).
  - Nạp **18 luật tương kỵ chuẩn** (Sinh học↔Hóa học, Dầu khoáng/Neem↔Lưu huỳnh/Đồng, Canxi↔Lân/Sulfate, Kháng sinh↔Bt, Trùng hoạt chất, Trùng IRAC/FRAC, Cửa sổ 21 ngày `BIOCONTROL`, Cửa sổ 14 ngày Dầu khoáng↔Lưu huỳnh, Khác dạng WP+EC).
  - Cập nhật `safety_information` và `active_ingredient_id` cho các vật tư mẫu HTX Tân Tiến (`MAT-BVTV-01..04`, `MAT-PHAN-01..05`).

---

### 4.3. Giai đoạn 3 — Cải tiến Backend (Modular Monolith 4 Lớp)

Tuân thủ chặt ranh giới 4 lớp trong `Modules\Agriculture`, `Modules\Inventory`, `Modules\Identity`:
- **Domain:** Pure Enums (`RegulatoryStatus`, `CompatibilitySeverity`, `IcsRiskTier`, `FarmingLogStatus`), Value Objects (`IcsPolicyConfig`, `TankMixCheckResult`, `PrecheckReport`), Domain Exceptions (`ERR_TANK_MIX_CONFLICT_UNACKNOWLEDGED`, `ERR_MATERIAL_REGULATORY_RESTRICTED`, `ERR_BATCH_VERIFY_RISK_VIOLATION`, `ERR_LOG_AMENDMENT_REQUIRED`).
- **Application:** Các Service điều phối nghiệp vụ, không chứa HTTP Request/Eloquent lộn xộn ở Controller.
- **Infrastructure:** Eloquent Models có `BelongsToTenant` (với dữ liệu HTX), Repositories, Queue Jobs (`ScanInventoryRegulatoryJob`).
- **Presentation:** Form Requests validate đầu vào, API Resources trả JSON chuẩn hóa (`ApiResponse`), Gate/Policy RBAC chặt chẽ.

#### Các thành phần Backend cốt lõi trong Giai đoạn 3

1. **`IcsPolicyConfigService` (Thay thế hard-code `48h`, `50m`, `21 ngày`):**
   - Đọc/ghi cấu hình từ `cooperatives.legal_information['system_settings']['ics_policy']` thông qua `SystemSettingController`.
   - Danh sách tham số cấu hình động (có mặc định + biên an toàn min/max enforce ở FormRequest):
     - `gps_tolerance_meters`: mặc định `50` (biên `10 – 200`).
     - `backdate_grace_hours`: mặc định `48` (biên `12 – 72`).
     - `biocontrol_protection_days`: mặc định `21` (biên `7 – 30`).
     - `dose_upper_ratio_alert`: mặc định `2.0` (biên `1.3 – 3.0`).
     - `dose_lower_ratio_alert`: mặc định `0.2` (biên `0.1 – 0.5`).
     - `burst_log_count_threshold`: mặc định `5` bản ghi trong `10` phút.
     - `force_spraying_yellow_lane`: mặc định `true` (cho phép HTX chọn có ép mọi lần `SPRAYING` ngoài toa chuẩn vào Luồng Vàng hay không).
     - `batch_verify_max_size`: mặc định `30` (biên `5 – 50`).
     - `batch_spot_check_percent`: mặc định `15` (biên `10 – 30`).
   - **Khóa bất biến:** Không cung cấp tùy chọn tắt `banned_pesticide_check`, `phi_guard`, hoặc bật `auto_verify_without_human`.

2. **`AgrochemicalCatalogService` (Quản trị & Tra cứu theo Phiên bản):**
   - `resolveVersionForDate(Carbon $date): PesticideCatalogVersionModel` — chọn phiên bản hiệu lực tại `activity_date` (fallback sang bản `PUBLISHED` gần nhất nếu ngày quá cũ).
   - `detectBannedIngredient(string $text, Carbon $date, ?string $coopId)` — thay thế `ProhibitedPesticides::detectMatch()` hard-code (giữ `ProhibitedPesticides.php` làm fallback khẩn cấp duy nhất nếu DB chưa seed trong unit test cô lập).
   - `previewImport(UploadedFile $file)` & `publishVersion(string $versionId)` — phân tích Diff, kích hoạt trong `DB::transaction`, xóa Redis cache, dispatch `ScanInventoryRegulatoryJob`.
   - `promoteUnknownIngredient(array $data, string $coopId)` — cho phép `AGRICULTURE_OFFICER` chuẩn hóa thuốc mới vào từ điển HTX ngay từ Bàn hậu kiểm.
   - `getClientRulesBundle(string $coopId)` — xuất gọn gói luật + `catalog_version_hash` cho Frontend/PWA cache.

3. **`TankMixCompatibilityService` (Động cơ kiểm tra Phối trộn 3 Cấp + Lịch sử thửa):**
   - Input: `plot_id`, `activity_date`, `items[]`, `water_volume_liters`, `cooperative_id`.
   - Thực hiện tuần tự **6 bước kiểm tra**:
     1. **Authoritative Server Enrichment:** Nếu item có `material_id`, **tự tra `MaterialModel` từ DB (có tenant scope)** để nạp chuẩn `active_ingredient`, `phi_days`, `compatibility_tags`, `resistance_group`, `recommended_dose` — **KHÔNG tin `phi_days` client tự gửi giảm xuống**.
     2. **Cấp 1 (`PROHIBITED`):** Kiểm tra mọi hoạt chất với phiên bản Thông tư hiệu lực tại `activity_date` → nếu vi phạm, ném `ERR_BANNED_PESTICIDE_VIOLATION` (HTTP 422).
     3. **Trùng vật tư / Trùng hoạt chất chính:** Chặn/cảnh báo Đỏ khi 2 tên thương mại cùng chứa 1 hoạt chất (`CRITICAL_CONFLICT`).
     4. **Ma trận Tương kỵ 2 Tầng:** So cặp mọi `items[i]` × `items[j]` qua `TAG_PAIR`, `INGREDIENT_PAIR`, `FORMULATION_PAIR` (trả về danh sách xung đột Đỏ/Vàng kèm hướng dẫn pha W-A-L-E-S).
     5. **Kiểm tra Lịch sử Thửa đất (Temporal Window):** Truy vấn nhật ký gần nhất của `plot_id`:
        - Có `BIOCONTROL` trong vòng `biocontrol_protection_days` (mặc định 21 ngày) khi bình có thuốc hóa học? → `CRITICAL_CONFLICT`.
        - Có phun `SULFUR` ↔ `OIL_NEEM` trong vòng `14` ngày? → `CRITICAL_CONFLICT`.
        - 2 lần phun gần nhất lặp cùng nhóm `IRAC`/`FRAC`? → `CAUTION`.
     6. **Kiểm tra Định mức theo diện tích thửa (`Dose Sanity Guard`):** Tính tổng liều quy đổi về `usage_unit` so với `plot.area_m2 × recommended_dose_per_ha` → gắn cờ `DOSE_OVER_THRESHOLD` hoặc `DOSE_UNDER_THRESHOLD`.

#### Sơ đồ Tuần tự Giai đoạn 3 (Kiểm tra Tank-Mix & Lưu Nhật ký Ngoài đồng)

```mermaid
sequenceDiagram
    autonumber
    actor Farmer as Xã viên (PWA)
    participant FE as FieldTankMixSection
    participant Ctrl as FarmingLogController
    participant MixSvc as TankMixCompatibilityService
    participant LogSvc as FarmingLogService
    participant PreSvc as FarmingLogPrecheckService
    participant DB as PostgreSQL

    Farmer->>FE: Chọn Thuốc #1 + Thuốc #2 & nhập Liều/bình x Số bình
    FE->>Ctrl: POST /api/v1/farming-logs/check-compatibility
    Ctrl->>MixSvc: evaluate(plotId, date, items, coopId)
    MixSvc->>DB: Nạp Material chuẩn + Luật phiên bản tại activity_date + Lịch sử 21d của plot
    MixSvc-->>FE: Trả {status: CRITICAL_CONFLICT, warnings[], doseAlerts[], mixingOrder[]}

    alt Kịch bản A: Nông dân CHƯA pha/phun
        FE-->>Farmer: Hiện Hộp thoại Đỏ -> Bấm "Tách thành 2 bình phun riêng"
        Note over FE: Tự động tách thành phần xung đột ra khỏi bình hiện tại
    else Kịch bản B: Nông dân ĐÃ LỠ phun ngoài thực tế
        Farmer->>FE: Chọn "Tôi đã lỡ phun thực tế" + Tick xác nhận + Ghi lý do
        FE->>Ctrl: POST /api/v1/farming-logs (conflict_acknowledged=true, acknowledgement_note)
        Ctrl->>LogSvc: createLog(dto)
        LogSvc->>MixSvc: Re-evaluate server-side (chống bypass FE)
        LogSvc->>PreSvc: scoreRiskTier(log, mixResult, attachments, icsPolicy)
        PreSvc-->>LogSvc: Trả {tier: RED, flags: [...], requires_kcs_lab: true}
        LogSvc->>DB: Transaction: Lưu Log + Items + MAX(PHI) + Quarantine Plot + Hash SHA-256 + Audit
        LogSvc-->>FE: 201 Created (Trạng thái SUBMITTED - Luồng Đỏ, đã báo KTV)
    end
```

---

### 4.4. Giai đoạn 4 — Cải tiến Hậu xử lý Sai sót, Duyệt Lô 3 Luồng & Liên kết Kho/KCS

#### 1. `FarmingLogPrecheckService` (Chấm điểm 3 Luồng Xanh / Vàng / Đỏ)
Mỗi khi tạo hoặc nộp lại nhật ký, hệ thống chấm 8 tiêu chí định lượng và lưu vào `precheck_results` (JSONB):
- `gps_within_fence` (≤ `gps_tolerance_meters`),
- `timely_submission` (≤ `backdate_grace_hours`),
- `has_required_photos` & `no_duplicate_photo_hash` (so `sha256_hash` trong `farming_log_attachments` cùng `cooperative_id`),
- `no_burst_submission` (không nộp dồn > `burst_log_count_threshold` bản ghi trong 10 phút),
- `tank_mix_safe` (`SAFE` / `CAUTION` / `CONFLICT_ACKNOWLEDGED`),
- `within_dose_and_stock_quota` (không vượt `dose_upper_ratio_alert` & không vượt lượng xuất kho `BR-FARM-004`),
- `no_harvest_or_biocontrol_conflict`,
- `all_materials_known` (không có `is_unknown_material`).

**Quy tắc xếp Luồng:**
- 🔴 **`RED`:** Bất kỳ tiêu chí nguy hiểm nào thất bại (`CONFLICT_ACKNOWLEDGED`, xung đột lịch thu hoạch PHI, vi phạm 21 ngày thiên địch, ảnh trùng `is_duplicate_hash`, lệch liều > `2×`).
- 🟡 **`YELLOW`:** Không có cờ Đỏ, nhưng có `is_backdated`, `is_gps_verified = false`, `CAUTION`, `is_external_purchase`, `is_unknown_material`, ghi dồn, hoặc `activity_type = SPRAYING` khi bật `force_spraying_yellow_lane`.
- 🟢 **`GREEN`:** Đạt 100% toàn bộ tiêu chí tiền kiểm.

#### 2. Duyệt theo Lô có Khóa an toàn (`FarmingLogService::batchVerifyLogs`)
- Endpoint: `POST /api/v1/farming-logs/batch-verify` (kèm `Idempotency-Key`, chỉ cho phép `AGRICULTURE_OFFICER`, `HTX_OWNER`, `SYSTEM_ADMIN`).
- **4 lớp bảo vệ bắt buộc tại Backend:**
  1. **Tenant Isolation:** Lock và truy vấn chỉ các log thuộc `cooperative_id` của người duyệt (`lockForUpdate`).
  2. **Risk Tier Guard:** Nếu **bất kỳ** log nào trong mảng `log_ids[]` có `ics_risk_tier !== 'GREEN'` hoặc `status !== 'SUBMITTED'` → **TỪ CHỐI toàn bộ batch** với mã lỗi `ERR_BATCH_VERIFY_RISK_VIOLATION` (trả rõ danh sách ID vi phạm).
  3. **Spot-Check Verification:** Nếu số lượng > 5 bản ghi, kiểm tra `spot_checked_ids[]` đạt tối thiểu `batch_spot_check_percent` (từ `IcsPolicyConfig`).
  4. **Atomic Transaction + Audit SHA-256:** Sinh 1 `batch_verify_id` (UUID), cập nhật `verified_by`, `verified_at`, `status = 'VERIFIED'`, đồng bộ `PhiCalculation`, và ghi sự kiện `FARMING_LOG_BATCH_VERIFIED` kèm đầy đủ danh sách ID vào chuỗi băm kiểm toán.

#### 3. Vòng đời Hậu xử lý Nhật ký Ghi sai (`Revision` / `VOIDED` / `Amendment`)
- **Nộp lại bản sửa (`correctAndResubmitLog`):**
  - Chỉ cho phép khi `status IN ('SUBMITTED', 'REJECTED')` và chưa có `Harvest` gắn với thửa/ngày sau đó.
  - Bắt buộc nhập `correction_reason`.
  - Trong `DB::transaction`: chụp `snapshot_before` (gồm cả `items`), ghi vào `farming_log_revisions` với `version_no = revision_count + 1` và `hash_sha256` nối chuỗi từ bản trước → cập nhật `farming_logs` + `items`, **tính lại `hash_sha256` nối tiếp**, chạy lại `TankMixCompatibilityService` & `FarmingLogPrecheckService`, đồng bộ lại `PhiCalculation` và trạng thái `IN_QUARANTINE` của thửa đất.
- **Hủy bỏ có lý do (`voidLog` — thay thế xóa cứng):**
  - Chuyển `status = 'VOIDED'`, lưu `void_reason`, `voided_by`, `voided_at`, hủy `PhiCalculation` liên quan, gọi `recheckPlotQuarantineStatus()`, ghi Audit `FARMING_LOG_VOIDED`. Tuyệt đối không `DELETE` khỏi DB.
- **Biên bản Đính chính Sau Thu hoạch / Sau Khóa sổ (`createAmendment`):**
  - Khi mùa vụ đã `FROZEN_ARCHIVED` hoặc thửa đã có `HarvestModel` sau ngày phun: chặn `updateLog`/`voidLog` bằng mã `ERR_LOG_AMENDMENT_REQUIRED` và chuyển sang `POST /api/v1/farming-logs/{id}/amendments`.
  - Tạo bản ghi nối thêm trong `farming_log_amendments` (giữ bất biến dòng gốc).
  - Nếu `corrected_fields` làm tăng `phi_days` khiến `new_safe_harvest_date > existing_harvest.harvest_date` → tự động tìm các `LotModel` bị ảnh hưởng, gán `phi_impact_detected = true`, `triggered_recall_lot_ids`, và bắn cảnh báo khẩn yêu cầu **Cô lập / Thu hồi Lô (`LotRecallModal`)**.

#### 4. Liên kết chéo sang Kho (`Inventory`) & Thu hoạch (`Harvest / KCS`)
- **`StockIssueService::createIssue` & `approveIssue`:** Chặn xuất kho (HTTP 422 `ERR_MATERIAL_REGULATORY_RESTRICTED`) nếu vật tư có `regulatory_status = 'REGULATORY_RESTRICTED'`.
- **`HarvestService::createHarvest`:** Kiểm tra xem thửa đất trong mùa vụ có nhật ký `requires_kcs_lab = true` (do sự cố Tank-Mix) chưa được kiểm nghiệm không → gắn cờ cảnh báo bắt buộc vượt qua **KCS Level 2 Quick Lab (`LAB_PASSED`)** trước khi cho cấp mã lô Grade A/B xuất bán.

#### Sơ đồ Trạng thái Vòng đời Nhật ký & Hậu xử lý Sai sót (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED: Xã viên nộp ngoài đồng\n(Auto Pre-Check -> GREEN / YELLOW / RED)

    SUBMITTED --> VERIFIED: Duyệt đơn lẻ (Mọi luồng)\nhoặc Duyệt lô (Chỉ Luồng GREEN)
    SUBMITTED --> REJECTED: KTV từ chối + Mã lý do
    SUBMITTED --> VOIDED: Hủy do ghi trùng / nhầm thửa\n(Lưu void_reason, không xóa cứng)

    REJECTED --> SUBMITTED: Sửa & Giải trình lại\n(Lưu farming_log_revisions + Diff + Re-hash)
    REJECTED --> VOIDED: Hủy bản ghi sai

    VERIFIED --> SUBMITTED: Thu hồi thẩm định (Unverify)\n(Chỉ khi CHƯA thu hoạch & CHƯA khóa sổ)
    VERIFIED --> AMENDED: Đã thu hoạch / Đã khóa sổ\n(Tạo farming_log_amendments nối thêm)

    AMENDED --> LOT_RECALL_ALERT: Nếu đính chính làm tăng PHI\nvi phạm ngày lô đã hái
    LOT_RECALL_ALERT --> [*]
    VOIDED --> [*]
```

---

### 4.5. Giai đoạn 5 — Cải tiến Frontend (Ngoài đồng Poka-Yoke, Bàn ICS & Quản trị Danh mục)

Tuân thủ **Single Responsibility (mốc 400 dòng/file)**, **Truthful Data States (Skeleton/Empty/Error)**, **Dynamic Tenant Context**, và **`R-SYS-011/012/013`** (không cắt cụt chữ `truncate` trên bảng/chứng từ in).

#### 3 Cụm màn hình nâng cấp

1. **Cụm 1 — Tác nghiệp Ngoài đồng (`FieldLogEntryPage`, `FieldTankMixSection`, `useFieldLogQuickForm`, `IpmPestEntryModal`):**
   - **Lọc vật tư theo ngữ cảnh:** Trong `SPRAYING`, chỉ hiển thị nhóm `PESTICIDE` / phun qua lá (ẩn thùng carton, hạt giống, phân gốc, bọ xít `Orius`). Nhóm đầu tiên hiển thị badge *"Đã xuất kho cho hộ"* kèm tự động điền `material_lot_number` và `material_export_slip_code` từ các phiếu xuất `StockIssue` của mùa vụ.
   - **Sửa lỗi auto-fill & Khóa an toàn:** Nút *"+ Thêm thuốc"* tạo dòng rỗng; khi chọn thuốc từ kho HTX và vai trò là `HTX_MEMBER`, khóa `readOnly` các ô `active_ingredient`, `resistance_group`, `phi_days`, giới hạn `unit` theo nhóm quy đổi hợp lệ (`ml/Lít` hoặc `g/Kg`).
   - **Máy tính Bình phun & Dose Sanity Guard:** Cho phép nhập `Liều/bình × Số bình × Dung tích bình` → tự quy đổi tổng lượng; hiện cảnh báo gợi ý sửa 1 chạm nếu lệch định mức > `2×` hoặc < `0.2×`.
   - **Hộp thoại Đèn Giao Thông 3 Cấp (`TankMixConflictModal.tsx`):**
     - Đỏ (`CRITICAL_CONFLICT`): 2 nút rõ ràng — *"Tách thành 2 bình riêng"* (tự tách item xung đột) vs. *"Tôi đã lỡ phun thực tế — Ghi nhận sự cố"*.
     - Vàng (`CAUTION`): Hiện thứ tự pha chuẩn **W-A-L-E-S** + nhắc Jar Test.
   - **Thẻ Xác nhận trước khi Lưu (`FieldLogReviewModal.tsx`):** Tóm tắt chữ to 3 giây trước khi bấm gửi.
   - **Nút "Sửa & Gửi giải trình lại" cho xã viên** ngay trên banner nhật ký bị từ chối ở `FieldLogEntryPage.tsx` (kèm xem lý do từ chối và nhập lý do đính chính).
   - **Offline Sync nâng cấp:** Tải và lưu cache `agrochem_catalog_cache` + `ics_policy_cache` vào IndexedDB v2 để vẫn kiểm tra tương kỵ cơ bản khi mất sóng ruộng.

2. **Cụm 2 — Bàn Hậu kiểm ICS (`FarmingLogsPage`, `FarmingLogsAllLogsSection`, `IcsSplitReviewDrawer`, `IcsBatchVerifyModal`):**
   - **3 Tab/Pill Phân luồng trực quan:** `🔴 Rủi ro cao (N)` | `🟡 Cần soi kỹ (N)` | `🟢 Đạt tiền kiểm (N)`.
   - **Duyệt Lô an toàn (chỉ hiện trên Luồng Xanh):** Checkbox chọn nhiều dòng + hiển thị ảnh thumbnail trực tiếp trên bảng + Modal xác nhận duyệt lô có bước **Spot-check 1–2 bản ghi đại diện ngẫu nhiên**.
   - **Chế độ "Bàn Duyệt Nhanh Split-View" (`IcsRapidReviewView.tsx`):** Chia đôi trái (hàng đợi Đỏ→Vàng→Xanh) / phải (Checklist tiền kiểm 8 tiêu chí, ảnh phóng lớn kèm cảnh báo ảnh trùng, mini-map GPS, Diff so sánh phiên bản cũ↔mới nếu `revision_count > 0`, nút **Chuẩn hóa thuốc mới vào từ điển HTX** nếu có `UNKNOWN_MATERIAL`, phím tắt `A` Duyệt / `R` Từ chối với **chip lý do mẫu 1 chạm**).
   - **Phụ lục Đính chính trên Hồ sơ VietGAP (`VietgapLogbookDossierModal.tsx`):** Khi in/xuất PDF/Excel sổ nhật ký, hiển thị đầy đủ lịch sử đính chính (`revisions`/`amendments`), không dùng `truncate`, đảm bảo `R-SYS-011/012/013`.

3. **Cụm 3 — Quản trị Danh mục BVTV & Cấu hình ICS Động:**
   - **Tab "Cấu hình ICS & Canh tác"** trong [`SystemSettingsPage.tsx`](../frontend/src/features/system/pages/SystemSettingsPage.tsx) (dành cho `HTX_OWNER` / `AGRICULTURE_OFFICER`): Form chỉnh các ngưỡng `COOP_POLICY` có ghi rõ biên min/max và giải thích căn cứ.
   - **Màn hình "Kho Tri thức Nông dược & Tương kỵ"** (`/agriculture/agrochemicals` — ẩn với `HTX_MEMBER`, mở cho `SYSTEM_ADMIN`, `CRITERIA_ADMIN`, `HTX_OWNER`, `AGRICULTURE_OFFICER`):
     - Quản lý phiên bản Thông tư (`DRAFT` / `PUBLISHED` / `RETIRED`), Upload Excel/JSON + xem **Diff Preview** trước khi Publish.
     - Tra cứu/cập nhật bảng hoạt chất và bảng luật tương kỵ 2 tầng.

#### Sơ đồ Triển khai Giai đoạn 5 (Luồng Giao diện Frontend)

```mermaid
flowchart TD
    subgraph FE_FIELD["1. Màn hình Ngoài đồng (Field Mobile Mode)"]
        F_SEL["Chọn Thửa & Mùa vụ\n(Ưu tiên lô vật tư đã xuất kho)"]
        F_MIX["FieldTankMixSection\n(Lọc BVTV + Khóa PHI/Unit +\nMáy tính Liều/bình)"]
        F_CHECK["Check tương kỵ Real-time\n(API hoặc IndexedDB v2 Offline)"]
        F_TRAFFIC["Đèn Giao Thông 3 Cấp\n(Đỏ: Tách bình / Lỡ phun;\nVàng: W-A-L-E-S)"]
        F_REVIEW["Thẻ Xác nhận 3 giây\n+ GPS + Ảnh hiện trường"]
        F_REJ["Banner Từ chối\n-> Sửa & Giải trình lại (Revision)"]
    end

    subgraph FE_ICS["2. Bàn Hậu kiểm ICS (Supervisory Desk)"]
        I_LANES["Bộ lọc 3 Luồng\n🔴 Đỏ | 🟡 Vàng | 🟢 Xanh"]
        I_BATCH["Luồng Xanh: Quét Thumbnail\n-> Spot-Check -> Batch Verify"]
        I_SPLIT["Luồng Đỏ/Vàng: Split-View\n(Checklist 8 tiêu chí + Diff +\nChip từ chối + Chuẩn hóa thuốc mới)"]
        I_AMEND["Sau thu hoạch: Lập Amendment\n-> Liên kết LotRecallModal"]
    end

    subgraph FE_ADMIN["3. Quản trị Hệ thống & Tri thức"]
        A_ICS["SystemSettings: Tab Cấu hình ICS\n(Ngưỡng COOP_POLICY trong biên an toàn)"]
        A_CAT["AgrochemicalCatalogPage\n(Import Thông tư -> Diff Preview -> Publish)"]
    end

    F_SEL --> F_MIX --> F_CHECK --> F_TRAFFIC --> F_REVIEW
    F_REVIEW -->|SUBMITTED| I_LANES
    I_LANES --> I_BATCH
    I_LANES --> I_SPLIT
    I_SPLIT -->|REJECTED| F_REJ
    F_REJ -->|RESUBMITTED + Revision| I_LANES
    I_SPLIT -->|Thuốc mới| A_CAT
    A_CAT -->|Đồng bộ Hash| F_CHECK
    A_ICS -->|Ngưỡng mới| I_LANES
```

---

### 4.6. Giai đoạn 6 — Kiểm thử Toàn vẹn, Bảo mật Tenant & Nghiệm thu

Tuân thủ **Nguyên tắc A (Cô lập Tenant toàn luồng)** và **Nguyên tắc B (Kiểm chứng trạng thái CSDL thực tế, không chỉ nhìn HTTP 200)**:

```mermaid
flowchart LR
    T1["Unit Tests\n(TankMixEngine,\nPrecheckScorer,\nDoseSanityGuard)"]
    T2["Feature & DB Tests\n(Create/Revision/Void/\nAmendment/BatchVerify\n+ Assert DB & SHA-256)"]
    T3["Tenant Pen-Test\n(HTX-TANTIEN vs HTX-MELINH:\nIDs, Catalog Override,\nBatchVerify, Photo Hash)"]
    T4["Concurrency & Idempotency\n(lockForUpdate khi BatchVerify,\nIdempotency-Key chống gửi lặp)"]
    T5["Frontend Build & E2E\n(npm run lint & build,\nPlaywright Mobile + ICS +\nPrint PDF không truncate)"]

    T1 --> T2 --> T3 --> T4 --> T5
```

---

## 5. Bảng Phân rã Công việc chi tiết (Atomic Work Breakdown Structure)

Mỗi Task là một đơn vị nguyên tử (**Atomic Task**), có phạm vi file rõ ràng, tự kiểm chứng được và gắn với 1 commit chuẩn Conventional Commits (**Nguyên tắc D**).

### Nhóm 1: Hạ tầng & Cấu hình nền (Infrastructure)
- [ ] **Task 1.1 — Nâng cấp Queue Priority & Scheduler Jobs**
  - **File `[MODIFY]`:** `docker-compose.yml` (thêm `--queue=critical,default`), `backend/routes/console.php` (đăng ký `CheckEffectiveAgrochemicalCatalogJob` & `CheckStalePendingIcsLogsJob`).
  - **File `[NEW]`:** `backend/app/Modules/Agriculture/Application/Support/AgrochemicalCacheKeys.php`.
  - **Kiểm chứng:** `php artisan schedule:list` hiển thị đủ job mới; `docker compose config` hợp lệ.
  - **Commit:** `chore(infra): add critical queue priority, catalog cache keys, and ICS schedules`

- [ ] **Task 1.2 — Dịch vụ Lưu trữ Ảnh hiện trường MinIO + Tính SHA-256 chống trùng**
  - **File `[NEW]`:** `backend/app/Modules/Agriculture/Application/Services/FarmingLogAttachmentService.php` (lưu ảnh vào disk `minio` / fallback `local`, trả `sha256_hash`, dò trùng trong cùng `cooperative_id`).
  - **Kiểm chứng:** Unit test nạp cùng 1 ảnh 2 lần cho cùng HTX → bản 2 trả `is_duplicate_hash = true`; khác HTX → không đánh dấu trùng (Tenant Isolation).
  - **Commit:** `feat(agriculture): add MinIO attachment service with SHA-256 duplicate detection`

---

### Nhóm 2: Cơ sở dữ liệu & Dữ liệu chuẩn (Database & Seeders)
- [ ] **Task 2.1 — Migrations Kho Tri thức Nông dược Động & Luật Tương kỵ**
  - **File `[NEW]`:**
    - `backend/database/migrations/2026_12_10_000001_create_pesticide_catalog_versions_table.php`
    - `backend/database/migrations/2026_12_10_000002_create_pesticide_active_ingredients_table.php`
    - `backend/database/migrations/2026_12_10_000003_create_tank_mix_compatibility_rules_table.php`
    - `backend/database/migrations/2026_12_10_000007_enhance_materials_and_seed_reference_flags.php`
  - **Kiểm chứng:** `php artisan migrate` & `php artisan migrate:rollback --step=4` & `php artisan migrate` thành công 100% trên PostgreSQL.
  - **Commit:** `feat(database): create versioned agrochemical catalog and compatibility rule tables`

- [ ] **Task 2.2 — Migrations Mở rộng Nhật ký Canh tác, Revision, Amendment & Attachments**
  - **File `[NEW]`:**
    - `backend/database/migrations/2026_12_10_000004_enhance_farming_logs_for_tank_mix_and_ics_triage.php`
    - `backend/database/migrations/2026_12_10_000005_create_farming_log_revisions_and_amendments_tables.php`
    - `backend/database/migrations/2026_12_10_000006_create_farming_log_attachments_table.php`
  - **Kiểm chứng:** `php artisan migrate` không lỗi; toàn bộ dữ liệu `farming_logs` hiện có giữ nguyên toàn vẹn.
  - **Commit:** `feat(database): add ICS triage, tank-mix metadata, revisions, amendments, and attachments tables`

- [ ] **Task 2.3 — Eloquent Models & Seeder Dữ liệu chuẩn TT 75/2025 + 18 Luật Tương kỵ**
  - **File `[NEW]`:**
    - `PesticideCatalogVersionModel.php`, `PesticideActiveIngredientModel.php`, `TankMixCompatibilityRuleModel.php`, `FarmingLogRevisionModel.php`, `FarmingLogAmendmentModel.php`, `FarmingLogAttachmentModel.php` (trong `Modules\Agriculture\Infrastructure\Persistence\Models\`).
    - `backend/database/seeders/AgrochemicalCatalogSeeder.php`.
  - **File `[MODIFY]`:** `DatabaseSeeder.php`, `FarmingLogModel.php`, `FarmingLogItemModel.php`, `MaterialModel.php`.
  - **Kiểm chứng:** Chạy `php artisan db:seed --class=AgrochemicalCatalogSeeder` 2 lần liên tiếp (idempotent) → kiểm tra DB có đúng 1 phiên bản `TT75-2025-BNNMT`, ≥ 31 hoạt chất cấm, ≥ 20 hoạt chất được phép, 18 luật tương kỵ.
  - **Commit:** `feat(database): add agrochemical models and idempotent TT75-2025 catalog seeder`

---

### Nhóm 3: Backend — Kho Tri thức, Cấu hình ICS & Động cơ Tank-Mix
- [ ] **Task 3.1 — Dịch vụ Cấu hình Ngưỡng ICS Động (`IcsPolicyConfigService`)**
  - **File `[NEW]`:** `backend/app/Modules/Agriculture/Domain/ValueObjects/IcsPolicyConfig.php`, `backend/app/Modules/Agriculture/Application/Services/IcsPolicyConfigService.php`.
  - **File `[MODIFY]`:** `backend/app/Modules/Identity/Presentation/Http/Controllers/SystemSettingController.php` (mở rộng đọc/lưu `ics_policy` với validation biên an toàn min/max + ghi Audit Log).
  - **Kiểm chứng:** Feature test đổi `gps_tolerance_meters = 80` cho Tenant 1 → Tenant 2 vẫn giữ mặc định `50`; thử gửi `gps_tolerance_meters = 9999` → HTTP 422.
  - **Commit:** `feat(identity): add configurable per-tenant ICS policy thresholds with safety bounds`

- [ ] **Task 3.2 — Dịch vụ Kho Tri thức Động, Import Diff & Quét ngược Kho (`AgrochemicalCatalogService`)**
  - **File `[NEW]`:**
    - `backend/app/Modules/Agriculture/Application/Services/AgrochemicalCatalogService.php`
    - `backend/app/Modules/Inventory/Application/Jobs/ScanInventoryRegulatoryJob.php`
    - `backend/app/Modules/Agriculture/Presentation/Http/Controllers/AgrochemicalCatalogController.php`
    - Form Requests & Resources cho Version, Ingredient, Rule, Import Preview, Promote Unknown Ingredient.
  - **File `[MODIFY]`:** `backend/routes/api.php`, `backend/app/Modules/Inventory/Application/Services/StockIssueService.php` (chặn xuất kho vật tư `REGULATORY_RESTRICTED`).
  - **Kiểm chứng:** Feature test: Publish bản Thông tư mới chuyển 1 hoạt chất sang `BANNED` → kiểm tra DB `materials.regulatory_status = 'REGULATORY_RESTRICTED'` → thử tạo phiếu xuất kho SKU đó trả HTTP 422 `ERR_MATERIAL_REGULATORY_RESTRICTED` → kiểm tra nhật ký năm cũ trước `effective_from` không bị đánh dấu sai hồi tố.
  - **Commit:** `feat(agriculture): implement versioned agrochemical catalog, diff import, and inventory regulatory guard`

- [ ] **Task 3.3 — Động cơ Kiểm tra Tương kỵ Tank-Mix 3 Cấp (`TankMixCompatibilityService`)**
  - **File `[NEW]`:**
    - `backend/app/Modules/Agriculture/Domain/Enums/CompatibilitySeverity.php`
    - `backend/app/Modules/Agriculture/Application/Services/TankMixCompatibilityService.php`
    - `backend/app/Modules/Agriculture/Presentation/Http/Requests/CheckTankMixCompatibilityRequest.php`
  - **File `[MODIFY]`:** `FarmingLogController.php` (thêm endpoint `POST /farming-logs/check-compatibility`), `routes/api.php`.
  - **Kiểm chứng:** Unit & Feature test đủ các biên: (a) Hoạt chất cấm → `PROHIBITED`; (b) `Trichoderma + Azoxystrobin` → `CRITICAL_CONFLICT`; (c) `Neem Oil + Sulfur` → `CRITICAL_CONFLICT`; (d) Phun hóa học sau `BIOCONTROL` 10 ngày (≤ 21) → `CRITICAL_CONFLICT`, sau 25 ngày → `SAFE`; (e) 2 thuốc cùng `IRAC 6` → `CAUTION`; (f) Liều vượt `2.5×` định mức → `DOSE_OVER_THRESHOLD`; (g) Client cố gửi `phi_days = 0` cho thuốc kho PHI 7 ngày → Backend ghi đè lại `7`.
  - **Commit:** `feat(agriculture): implement 3-tier tank-mix compatibility engine and dose sanity guard`

---

### Nhóm 4: Backend — Hậu kiểm 3 Luồng, Duyệt Lô & Vòng đời Sửa sai
- [ ] **Task 4.1 — Bộ Tiền kiểm 8 Tiêu chí (`FarmingLogPrecheckService`) & Tích hợp vào `FarmingLogService::createLog`**
  - **File `[NEW]`:** `backend/app/Modules/Agriculture/Application/Services/FarmingLogPrecheckService.php`.
  - **File `[MODIFY]`:** `FarmingLogService.php` (thay hard-code `48h`/`50m` bằng `IcsPolicyConfigService`; tích hợp `TankMixCompatibilityService`, `FarmingLogAttachmentService`, `FarmingLogPrecheckService`; yêu cầu `conflict_acknowledged=true` cho `CRITICAL_CONFLICT`; bắn thông báo ưu tiên cao vào queue `critical` cho Luồng Đỏ).
  - **File `[MODIFY]`:** `CreateFarmingLogRequest.php`, `CreateFarmingLogDTO.php`, `FarmingLogResource.php`.
  - **Kiểm chứng:** Feature test kiểm tra DB state: nhật ký sạch → `ics_risk_tier = GREEN`; nhật ký lỡ phun kỵ thuốc có xác nhận → `ics_risk_tier = RED`, `requires_kcs_lab = true`, thửa đất `IN_QUARANTINE` với `MAX(PHI)`, audit log SHA-256 liền mạch; không có xác nhận → HTTP 422.
  - **Commit:** `feat(agriculture): integrate ICS 3-lane precheck scoring and conflict acknowledgement into farming logs`

- [ ] **Task 4.2 — API Duyệt theo Lô có Khóa an toàn (`batchVerifyLogs`)**
  - **File `[NEW]`:** `backend/app/Modules/Agriculture/Presentation/Http/Requests/BatchVerifyFarmingLogsRequest.php`.
  - **File `[MODIFY]`:** `FarmingLogService.php` (thêm `batchVerifyLogs` với `lockForUpdate`, chặn Luồng Vàng/Đỏ, kiểm tra `spot_checked_ids`, ghi `FARMING_LOG_BATCH_VERIFIED`), `FarmingLogController.php`, `routes/api.php`.
  - **Kiểm chứng:** Feature test: duyệt 10 log `GREEN` (kèm spot-check) → DB cập nhật đủ 10 log `VERIFIED` + `batch_verify_id`; trộn 1 log `YELLOW` hoặc `RED` vào batch → HTTP 422 `ERR_BATCH_VERIFY_RISK_VIOLATION` và **0 log bị đổi trạng thái** (atomic rollback); thử ID của tenant khác → HTTP 403/404.
  - **Commit:** `feat(agriculture): add guarded batch verification endpoint restricted to precheck-passed green logs`

- [ ] **Task 4.3 — Hậu xử lý Nhật ký Ghi sai (`Revision` / `VOIDED` / `Amendment`) & Liên kết `HarvestService`**
  - **File `[NEW]`:**
    - `backend/app/Modules/Agriculture/Application/Services/FarmingLogCorrectionService.php`
    - `CorrectFarmingLogRequest.php`, `VoidFarmingLogRequest.php`, `CreateFarmingLogAmendmentRequest.php`, `FarmingLogRevisionResource.php`, `FarmingLogAmendmentResource.php`.
  - **File `[MODIFY]`:** `FarmingLogService.php`, `FarmingLogController.php`, `HarvestService.php` (cảnh báo/kiểm tra `requires_kcs_lab` khi thu hoạch), `routes/api.php`.
  - **Kiểm chứng:** Feature test 4 kịch bản: (1) Sửa log `REJECTED` → sinh bản ghi `farming_log_revisions` có diff + hash SHA-256 mới + mở lại PHI; (2) `voidLog` → giữ bản ghi với `status = VOIDED`, hủy PHI, không tính vào `MaterialReconciliationService`; (3) Sửa log đã có `Harvest` → chặn bằng `ERR_LOG_AMENDMENT_REQUIRED`; (4) Tạo `Amendment` làm tăng PHI vượt ngày hái → trả `phi_impact_detected = true` kèm `triggered_recall_lot_ids`.
  - **Commit:** `feat(agriculture): implement audit-safe revision, void, and post-harvest amendment workflows`

---

### Nhóm 5: Frontend — Ngoài đồng Poka-Yoke, Bàn ICS & Quản trị Danh mục
- [ ] **Task 5.1 — Nâng cấp API Client, Types & Offline IndexedDB v2 Cache**
  - **File `[MODIFY]`:** `frontend/src/types/agriculture.ts`, `frontend/src/services/farmingLogApi.ts`, `frontend/src/services/systemService.ts`, `frontend/src/features/agriculture/utils/offlineLogStorage.ts`.
  - **File `[NEW]`:** `frontend/src/services/agrochemicalApi.ts`, `frontend/src/features/agriculture/utils/offlineCompatibilityChecker.ts`.
  - **Kiểm chứng:** `npm run build` pass TypeScript strict; unit check offline store v1 → v2 nâng cấp không mất hàng đợi đang lưu.
  - **Commit:** `feat(frontend): add agrochemical API services, types, and IndexedDB v2 rules cache`

- [ ] **Task 5.2 — Nâng cấp Tác nghiệp Ngoài đồng Poka-Yoke & Đèn Giao Thông 3 Cấp**
  - **File `[NEW]`:**
    - `frontend/src/features/agriculture/components/field/TankMixConflictModal.tsx`
    - `frontend/src/features/agriculture/components/field/FieldLogReviewModal.tsx`
    - `frontend/src/features/agriculture/components/field/CorrectRejectedLogModal.tsx`
  - **File `[MODIFY]`:** `FieldTankMixSection.tsx`, `useFieldLogQuickForm.ts`, `FieldLogQuickForm.tsx`, `FieldLogEntryPage.tsx`, `IpmPestEntryModal.tsx`.
  - **Điểm kiểm tra bắt buộc:** Lọc đúng thuốc BVTV (không lẫn thùng carton/hạt giống), khóa PHI/hoạt chất với thuốc kho cho `HTX_MEMBER`, máy tính `Liều/bình × Số bình`, gợi ý sửa nhanh khi lệch liều, 2 nhánh *"Tách bình"* vs. *"Đã lỡ phun"*, nút *"Sửa & Giải trình lại"* cho xã viên trên banner từ chối.
  - **Commit:** `feat(agriculture-ui): add field Poka-Yoke guards, 3-tier tank-mix conflict modal, and farmer resubmission`

- [ ] **Task 5.3 — Nâng cấp Bàn Hậu kiểm ICS 3 Luồng, Duyệt Lô & Split-View Duyệt nhanh**
  - **File `[NEW]`:**
    - `frontend/src/features/agriculture/components/logbook/IcsRiskLaneBar.tsx`
    - `frontend/src/features/agriculture/components/logbook/IcsBatchVerifyModal.tsx` (có bước Spot-Check)
    - `frontend/src/features/agriculture/components/logbook/IcsRapidReviewSplitView.tsx` (Checklist 8 tiêu chí, Diff phiên bản, Chip lý do từ chối 1 chạm, nút Chuẩn hóa thuốc mới)
    - `frontend/src/features/agriculture/components/logbook/LogAmendmentModal.tsx`
  - **File `[MODIFY]`:** `FarmingLogsPage.tsx`, `FarmingLogsAllLogsSection.tsx`, `FarmingLogsTable.tsx`, `LogbookDecisionModals.tsx`, `useFarmingLogsPageData.ts`, `VietgapLogbookDossierModal.tsx` (thêm phụ lục đính chính không `truncate`).
  - **Commit:** `feat(agriculture-ui): implement 3-lane ICS desk, guarded batch verify, split-view review, and diff history`

- [ ] **Task 5.4 — Giao diện Quản trị Kho Tri thức Nông dược & Tab Cấu hình ICS Động**
  - **File `[NEW]`:**
    - `frontend/src/features/agriculture/pages/AgrochemicalCatalogPage.tsx`
    - `frontend/src/features/agriculture/components/catalog/CatalogVersionImportModal.tsx` (Upload Excel/JSON + Diff Preview)
    - `frontend/src/features/agriculture/components/catalog/CompatibilityRulesTab.tsx`
    - `frontend/src/features/system/components/IcsPolicySettingsCard.tsx`
  - **File `[MODIFY]`:** `SystemSettingsPage.tsx`, `frontend/src/router/AppRoutes.tsx`, `frontend/src/router/navigation.ts` *(giữ nguyên 3 module ngoài phạm vi OCOP ở trạng thái ẩn)*.
  - **Commit:** `feat(agriculture-ui): add versioned agrochemical catalog management and dynamic ICS policy settings`

---

### Nhóm 6: Kiểm thử Toàn diện & Nghiệm thu (QA & Hardening)
- [ ] **Task 6.1 — Bộ Kiểm thử Tự động Backend (Unit, Feature, Tenant Isolation, Hash Chain)**
  - **File `[NEW]`:**
    - `backend/tests/Unit/Agriculture/TankMixCompatibilityServiceTest.php`
    - `backend/tests/Feature/Agriculture/AgrochemicalCatalogVersioningTest.php`
    - `backend/tests/Feature/Agriculture/FarmingLogIcsTriageAndBatchVerifyTest.php`
    - `backend/tests/Feature/Agriculture/FarmingLogCorrectionLifecycleTest.php`
  - **Lệnh kiểm chứng:** `cd backend && php artisan test && php artisan audit:verify-chain`
  - **Commit:** `test(agriculture): add comprehensive tests for tank-mix, catalog versioning, ICS triage, and corrections`

- [ ] **Task 6.2 — Kiểm thử Build Frontend, E2E Playwright & Cập nhật Sổ Quy tắc**
  - **File `[MODIFY]`:** `docs/00_RULES_REGISTER.md` (bổ sung Rule IDs mới cho Tank-Mix, ICS 3 Luồng, Agrochemical Versioning & Correction Lifecycle), `docs/29_API_ERROR_CATALOG.md` (bổ sung mã lỗi mới).
  - **Lệnh kiểm chứng:** `cd frontend && npm run lint && npm run build` + kịch bản Playwright kiểm thử luồng: Xã viên phối trộn xung đột → Ghi lỡ phun → KTV duyệt trên Split-View → Từ chối → Xã viên sửa gửi lại → KTV xem Diff & Duyệt → Duyệt lô Luồng Xanh → Publish phiên bản Thông tư mới → Kiểm tra khóa xuất kho.
  - **Commit:** `docs(rules): register agrochemical versioning, tank-mix, and ICS correction rules`

---

## 6. Quản trị Rủi ro, Điểm cần Phê duyệt & Tiêu chí Nghiệm thu

### 6.1. Các quyết định nghiệp vụ cần Chủ dự án xác nhận trước khi code (`User Review Required`)
1. **Quy tắc mặc định cho hoạt động `SPRAYING` trên Bàn hậu kiểm ICS:**
   - Đề xuất mặc định: `force_spraying_yellow_lane = true` (mọi lần phun thuốc BVTV đều vào tối thiểu **Luồng Vàng** để KTV xem qua Split-View, chỉ các hoạt động ít rủi ro như tưới phân đúng EC/pH, tỉa cành, làm đất, điều tra sạch sâu bệnh mới vào **Luồng Xanh** duyệt theo lô). Khi HTX triển khai "Toa phun chuẩn" ở giai đoạn sau, có thể bật tùy chọn cho phun đúng toa vào Luồng Xanh.
2. **Quyền tự mua thuốc ngoài đại lý (`is_external_purchase`):**
   - Đề xuất: Cho phép ghi nhận nhưng **bắt buộc chụp rõ ảnh nhãn chai + tự động đẩy vào Luồng Vàng** (tránh nông dân bị kẹt không ghi được sự thật, đồng thời KTV kiểm soát 100% và chuẩn hóa vào từ điển).
3. **Thẩm quyền phát hành Phiên bản Danh mục Pháp lý BVTV:**
   - Đề xuất: Chỉ `SYSTEM_ADMIN` và `CRITERIA_ADMIN` được phát hành phiên bản Thông tư cấp toàn hệ thống; `HTX_OWNER` và `AGRICULTURE_OFFICER` được thêm từ điển hoạt chất riêng của HTX (`scope = COOPERATIVE`), thêm luật tương kỵ nội bộ (không được xóa luật hệ thống `is_system_locked = true`), và chỉnh ngưỡng `COOP_POLICY` trong biên an toàn.

### 6.2. Tiêu chí Nghiệm thu tổng thể (Definition of Done)
- Không còn danh mục hoạt chất cấm hay ngưỡng ICS (`48h`, `50m`) bị hard-code chết trong logic vận hành chính.
- 100% test PHPUnit (cũ + mới) đạt xanh, kiểm chứng trực tiếp DB state (PHI, tồn kho, trạng thái lô, chuỗi SHA-256 liên tục bằng `php artisan audit:verify-chain`).
- Kiểm chứng thành công cô lập Tenant giữa `HTX-TANTIEN-01` và `HTX-MELINH-02` trên mọi API mới (`check-compatibility`, `batch-verify`, `revisions`, `amendments`, `catalog/promote`).
- Frontend pass `npm run lint` và `npm run build` không lỗi TypeScript; biểu mẫu in/xuất phụ lục đính chính tuân thủ `R-SYS-011/012/013` (đủ In trực tiếp / PDF / Excel, không `truncate`).
- 3 module ngoài phạm vi OCOP (`/meetings`, `/ocop/evaluation`, `/ocop/decisions`) tiếp tục giữ nguyên trạng thái ẩn mặc định.
