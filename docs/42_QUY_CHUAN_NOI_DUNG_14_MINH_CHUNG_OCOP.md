# QUY CHUẨN SINH NỘI DUNG 14 MINH CHỨNG & BIỂU MẪU OCOP SÁT THỰC TẾ

> **Mã tài liệu:** `docs/42_QUY_CHUAN_NOI_DUNG_14_MINH_CHUNG_OCOP.md`  
> **Căn cứ pháp lý:** Quyết định 148/QĐ-TTg (24/02/2023), Quyết định 1489/QĐ-TTg (06/07/2025), Luật Hợp tác xã 17/2023/QH15, Nghị định 15/2018/NĐ-CP, Nghị định 43/2017/NĐ-CP, Luật BVMT 2020, Thông tư 71/2024/TT-BTC, TCVN 12850:2019, Thông tư 17/2021/TT-BNNPTNT.  
> **Phạm vi áp dụng:** Bắt buộc đối với AI Agent khi thiết kế, sinh dữ liệu mẫu, trích xuất chứng từ hoặc xuất PDF/DOCX/HTML cho hồ sơ OCOP.

---

## 1. NGUYÊN TẮC CỐT LÕI KHI SINH NỘI DUNG MINH CHỨNG

1. **Tách biệt Biểu mẫu kê khai và 14 Tài liệu minh chứng:**
   - **3 Biểu mẫu kê khai:** Biểu số 01 (Phiếu đăng ký), Biểu số 02 (Báo cáo tự đánh giá), Biểu số 03 (Báo cáo đánh giá của UBND cấp xã).
   - **14 Tài liệu minh chứng (Phụ lục II Biểu số 02 QĐ 148/QĐ-TTg):** Là 14 nhóm hồ sơ pháp lý/kỹ thuật đính kèm để chứng minh điểm tự chấm trong Biểu số 02.
2. **Thẩm quyền hành chính theo Quyết định 1489/QĐ-TTg (06/07/2025):**
   - **Bãi bỏ cấp huyện** trong quy trình đánh giá, phân hạng OCOP.
   - Biểu số 03 do **UBND cấp xã** đánh giá sơ bộ 4 nội dung (nguyên liệu địa phương, lao động địa phương, nguồn gốc ý tưởng, bản sắc/trí tuệ địa phương) và **kính gửi UBND cấp Tỉnh / Hội đồng đánh giá, phân hạng sản phẩm OCOP cấp Tỉnh** (tuyệt đối không ghi gửi UBND huyện hoặc Phòng NN&PTNT huyện).
3. **Cấm dữ liệu ảo / Hardcode chéo Tenant (Anti-Hallucination):**
   - Không hardcode tên HTX, diện tích (`280 ha`), số hộ (`165 hộ`), sản lượng (`4.720 tấn`), doanh thu (`48,5 tỷ`), số hóa đơn (`24 hóa đơn WinCommerce`) hoặc mã băm SHA-256 giả (`a3f89b...e21c`) trong code sinh chứng từ.
   - Mọi số liệu phải truy vấn từ dữ liệu thực của hồ sơ (`cooperative`, `product`, `evidences`, `agriculture`, `finance`). Nếu chưa có minh chứng đính kèm, hiển thị rõ `"Chưa đính kèm"` hoặc `"Đang bổ sung"`.

---

## 2. BẢNG CHUẨN HÓA 14 ĐẦU MỤC MINH CHỨNG (BIỂU SỐ 02 — QĐ 148/QĐ-TTg)

| STT | Mã hệ thống | Tên đầu mục chuẩn | Cơ quan cấp / Ban hành hợp lệ | Văn bản căn cứ & Nội dung bắt buộc |
| :---: | :--- | :--- | :--- | :--- |
| **1** | `MC_01_BUSINESS_REG` | **Giấy đăng ký kinh doanh** *(Giấy CN ĐK HTX)* | **Cơ quan Đăng ký kinh doanh** (Phòng Tài chính - Kế hoạch) | Luật HTX 17/2023/QH15 & NĐ 92/2024/NĐ-CP. Ghi rõ mã số HTX (10 chữ số), ngày cấp, người đại diện pháp luật. |
| **2** | `MC_02_PRODUCTION_ELIGIBILITY` | **Giấy đủ điều kiện sản xuất** *(ATTP / Cơ sở sơ chế)* | **Sở Nông nghiệp và Môi trường** / Chi cục QLCL Nông lâm thủy sản | NĐ 15/2018/NĐ-CP. Ghi rõ số giấy chứng nhận, ngày hết hạn; hoặc ghi chú miễn trừ theo Điều 12 NĐ 15/2018/NĐ-CP nếu đã có VietGAP/HACCP/ISO 22000. |
| **3** | `MC_03_RAW_MATERIAL` | **Nguồn gốc nguyên liệu, liên kết chuỗi** | **HTX & Xã viên / UBND cấp xã** | Hợp đồng liên kết sản xuất/bao tiêu theo NĐ 98/2018/NĐ-CP, bảng kê diện tích vùng trồng từ module `Agriculture`. |
| **4** | `MC_04_QUALITY_DECLARATION` | **Công bố chất lượng sản phẩm** *(Tự công bố + TCCS)* | **Chủ thể HTX tự công bố** & nộp cơ quan quản lý địa phương | Mẫu số 01 Phụ lục I NĐ 15/2018/NĐ-CP; Tiêu chuẩn cơ sở (TCCS) do HTX ban hành. |
| **5** | `MC_05_LAB_TEST` | **Phiếu kết quả kiểm tra chỉ tiêu ATTP** | **Phòng thử nghiệm chuẩn ISO/IEC 17025** (QUATEST 3, Viện Pasteur, Eurofins...) | Chỉ tiêu vi sinh, kim loại nặng, dư lượng thuốc BVTV theo TT 50/2016/TT-BYT & QCVN. Thời hạn phiếu $\le 12$ tháng. |
| **6** | `MC_06_BARCODE_QR` | **Mã số mã vạch, tem truy xuất nguồn gốc** | **Ủy ban Tiêu chuẩn Đo lường Chất lượng Quốc gia** (GS1 Việt Nam) | TCVN 12850:2019, TT 17/2021/TT-BNNPTNT, NĐ 43/2017/NĐ-CP & NĐ 111/2021/NĐ-CP về nhãn hàng hóa. |
| **7** | `MC_07_IP_PROTECTION` | **Sở hữu trí tuệ** | **Cục Sở hữu trí tuệ (Bộ KH&CN)** (hoặc UBND chủ sở hữu nhãn hiệu chứng nhận) | Văn bằng bảo hộ nhãn hiệu / chỉ dẫn địa lý / nhãn hiệu tập thể hoặc Quyết định chấp nhận đơn hợp lệ (Luật SHTT 07/2022/QH15). |
| **8** | `MC_08_ENVIRONMENT` | **Bảo vệ môi trường** | **Sở Nông nghiệp và Môi trường / UBND cấp xã** | Luật BVMT 2020 & NĐ 08/2022/NĐ-CP (Giấy phép môi trường / Đăng ký môi trường); TTLT 05/2016 thu gom bao bì BVTV. |
| **9** | `MC_09_QUALITY_SYSTEM` | **Hệ thống quản lý chất lượng tiên tiến** | **Tổ chức chứng nhận được chỉ định** (Vinacert, VICB, SGS...) | Chứng nhận VietGAP (TCVN 11892-1:2017), GlobalGAP, HACCP, ISO 22000 còn hiệu lực. |
| **10** | `MC_10_ACCOUNTING` | **Kế toán** | **HTX lập theo chế độ kế toán** | **Thông tư 71/2024/TT-BTC** (thay thế TT 24/2017/TT-BTC từ 01/01/2025): Báo cáo tài chính, sổ quỹ, phân phối thặng dư từ module `Finance`. |
| **11** | `MC_11_MARKET_PROMOTION` | **Phát triển thị trường, quảng bá, XTTM** | **HTX & Đối tác phân phối** | Hợp đồng mua bán/bao tiêu, hóa đơn GTGT điện tử (NĐ 123/2020/NĐ-CP), hình ảnh gian hàng hội chợ/sàn TMĐT. |
| **12** | `MC_12_PRODUCT_STORY` | **Câu chuyện về sản phẩm** | **Chủ thể HTX** | Bản thuyết minh nguồn gốc địa phương, quy trình/bí quyết canh tác, giá trị cộng đồng gắn với tên sản phẩm & HTX thực tế. |
| **13** | `MC_13_INTERNAL_CONTROL` | **Kế hoạch kiểm soát nội bộ (ICS)** | **Ban Kiểm soát / Tổ KCS HTX** | Quy trình kiểm soát chất lượng KCS, Nhật ký canh tác điện tử & kiểm soát thời gian cách ly PHI từ module `Agriculture`. |
| **14** | `MC_14_AWARDS` | **Giải thưởng, bình chọn uy tín** *(nếu có)* | **Cơ quan nhà nước / Tổ chức uy tín** | Bằng khen, Chứng nhận sản phẩm CNNT tiêu biểu. Nếu tham gia lần đầu chưa có giải thưởng, được phép ghi `NOT_APPLICABLE` (Không áp dụng). |
