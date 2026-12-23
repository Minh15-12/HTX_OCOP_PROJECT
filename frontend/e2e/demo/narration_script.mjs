/**
 * Kịch bản lời bình (VieNeu-TTS) & phụ đề chuẩn học thuật cho video demo HTX-OCOP.
 *
 * Quy tắc tách 2 phiên bản chữ:
 * - `subtitle`: giữ nguyên ký hiệu văn bản pháp lý, mã tiêu chuẩn, số phần trăm để hiển thị đẹp trên video.
 * - `ttsText` : chuẩn hóa cách đọc tiếng Việt tự nhiên cho VieNeu-TTS (48kHz, hỗ trợ song ngữ Anh-Việt),
 *               tránh đọc sai viết tắt hành chính như QĐ, TT, HTX, TCVN, BCTC.
 */

export const DEMO_SCENES = [
  {
    id: '01_auth_and_dashboard',
    chapter: 'Phần 1',
    title: 'Đăng nhập phân quyền & Bàn làm việc Điều hành',
    subtitle:
      'Hệ thống Quản trị Hợp tác xã Nông nghiệp & Số hóa Hồ sơ OCOP — Xác thực RBAC & Tổng quan Điều hành thời gian thực.',
    ttsText:
      'Xin chào quý thầy cô và các bạn. Sau đây là phần trình diễn hệ thống quản trị Hợp tác xã nông nghiệp và số hóa hồ sơ OCOP. Trước tiên, hệ thống xác thực người dùng theo cơ chế phân quyền vai trò chặt chẽ và bảo vệ chuyển hướng an toàn. Sau khi đăng nhập, màn hình Dashboard tổng hợp tức thời toàn bộ chỉ số cốt lõi của Hợp tác xã: từ số lượng xã viên hoạt động, diện tích vùng trồng, cảnh báo tồn kho, công nợ phải thu, đến tiến độ các hồ sơ OCOP và danh sách việc cần xử lý tại trung tâm tác nghiệp.',
  },
  {
    id: '02_cooperative_members_capital',
    chapter: 'Phần 2',
    title: 'Quản trị Hợp tác xã, Xã viên & Vốn góp (Luật HTX 2023)',
    subtitle:
      'Tuân thủ Luật HTX số 17/2023/QH15: Hồ sơ pháp lý HTX, Danh bạ xã viên, Sổ vốn điều lệ (kiểm soát trần 30% thành viên liên kết) & Phân phối thặng dư.',
    ttsText:
      'Ở phân hệ quản trị Hợp tác xã theo Luật Hợp tác xã năm 2023, hệ thống số hóa đầy đủ hồ sơ pháp lý, danh bạ xã viên và sổ theo dõi phần vốn góp điều lệ. Điểm nổi bật là cơ chế tự động kiểm soát tỷ lệ vốn góp của thành viên liên kết không vượt ngưỡng ba mươi phần trăm theo đúng quy định pháp luật, đồng thời hỗ trợ hạch toán và minh bạch hóa phương án phân phối thặng dư cuối năm cho từng xã viên.',
  },
  {
    id: '03_agriculture_webgis_seasons',
    chapter: 'Phần 3',
    title: 'Vùng trồng WebGIS, Kế hoạch Mùa vụ & Kho Thuốc BVTV',
    subtitle:
      'Bản đồ số WebGIS từng thửa đất gắn mã vùng trồng (PUC), Kế hoạch mùa vụ liên kết sản lượng hợp đồng và Kho tri thức Thuốc BVTV.',
    ttsText:
      'Chuyển sang phân hệ sản xuất nông nghiệp số. Hệ thống trực quan hóa từng thửa đất và nhà màng trên bản đồ WebGIS, gắn liền mã số vùng trồng và trạng thái thời gian cách ly an toàn. Tại kế hoạch mùa vụ, Hợp tác xã dễ dàng thiết lập định mức sản lượng theo hợp đồng bao tiêu, kết hợp kho tri thức thuốc bảo vệ thực vật để kiểm soát hoạt chất và cảnh báo tương thích trước khi phun.',
  },
  {
    id: '04_vietgap_logs_and_harvest_qr',
    chapter: 'Phần 4',
    title: 'Nhật ký VietGAP (PHI), Thu hoạch & Truy xuất QR Công khai',
    subtitle:
      'Ghi nhật ký canh tác chuẩn VietGAP TCVN 11892-1:2017, hậu kiểm thời gian cách ly (PHI), lô tem GS1 và trang Truy xuất nguồn gốc QR TCVN 12850:2019.',
    ttsText:
      'Toàn bộ hoạt động canh tác ngoài đồng được ghi nhận điện tử theo tiêu chuẩn VietGAP và chuyển qua bước hậu kiểm của kỹ sư nông nghiệp. Hệ thống tự động khóa thu hoạch nếu chưa đủ ngày cách ly an toàn. Khi lô hàng đạt chuẩn, hệ thống sinh mã lô và mã QR truy xuất nguồn gốc công khai, giúp người tiêu dùng chỉ cần quét mã là xem được đầy đủ nguồn gốc thửa đất, lịch sử chăm sóc và kiểm định chất lượng.',
  },
  {
    id: '05_inventory_fefo_and_products',
    chapter: 'Phần 5',
    title: 'Kho Vật tư FEFO & Danh mục Sản phẩm OCOP',
    subtitle:
      'Quản lý kho vật tư nông nghiệp theo nguyên tắc FEFO/FIFO, theo dõi nông cụ và chuẩn hóa Sản phẩm OCOP gắn mã nhóm ngành (SP01).',
    ttsText:
      'Tại phân hệ kho vật tư và sản phẩm, Hợp tác xã quản lý tồn kho phân bón, thuốc sinh học và nông cụ theo nguyên tắc hết hạn trước xuất trước, kèm cảnh báo tồn kho tối thiểu. Các sản phẩm chủ lực như ớt chuông Sweet Palermo Đà Lạt được chuẩn hóa thông tin thương mại và liên kết trực tiếp với mã nhóm sản phẩm OCOP để đồng bộ sang hồ sơ đánh giá.',
  },
  {
    id: '06_ocop_dynamic_criteria',
    chapter: 'Phần 6',
    title: 'Bộ Tiêu chí OCOP Động (QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg)',
    subtitle:
      'Kiến trúc Bộ tiêu chí động theo Khung pháp lý & Phiên bản: hỗ trợ cấu hình nhóm tiêu chí, trọng số điểm và điều kiện bắt buộc mà không sửa mã nguồn.',
    ttsText:
      'Một điểm nhấn kiến trúc quan trọng của hệ thống là phân hệ Bộ tiêu chí OCOP động, bám sát Quyết định 148 và văn bản sửa đổi Quyết định 1489 của Thủ tướng Chính phủ. Cán bộ quản trị có thể quản lý nhiều khung tiêu chí, nhiều phiên bản, cấu trúc cây ba phần điểm và ngưỡng xếp hạng sao linh hoạt, sẵn sàng thích ứng khi chính sách OCOP thay đổi mà không cần lập trình lại hệ thống.',
  },
  {
    id: '07_ocop_dossier_and_evidence_demo',
    chapter: 'Phần 7',
    title: 'Số hóa Hồ sơ OCOP, Tự đánh giá & Kho Minh chứng MinIO',
    subtitle:
      'Quản lý tiến độ đa trạng thái (100%, 77,5%, 51,4%), chấm điểm theo thang động, lưu trữ minh chứng PDF trên MinIO kèm mã băm SHA-256 và Checklist đối soát.',
    ttsText:
      'Tại phân hệ Hồ sơ và Tự đánh giá OCOP, hệ thống hiển thị trung thực tiến độ hoàn thiện của từng bộ hồ sơ từ bản nháp, đang tự đánh giá đến đã nộp và đã phê duyệt. Khi mở chi tiết hồ sơ, cán bộ có thể tự chấm điểm từng chỉ tiêu theo thang điểm động của phiên bản tiêu chí, tải lên hoặc xem trực tiếp tệp PDF minh chứng lưu trữ an toàn trên MinIO với mã băm SHA-256 chống giả mạo, đồng thời đối soát danh mục checklist bắt buộc trước khi xuất bộ hồ sơ nộp hội đồng.',
  },
  {
    id: '08_finance_and_reports',
    chapter: 'Phần 8',
    title: 'Tài chính Kế toán (TT 71/2024) & Trung tâm Báo cáo Tổng hợp',
    subtitle:
      'Sổ quỹ tiền mặt/ngân hàng (TK 111/112), BCTC cân đối B01-B02-B03 theo TT 71/2024/TT-BTC, Biểu đồ Radar OCOP và Trung tâm Báo cáo 6 phân hệ xuất Excel/PDF/In.',
    ttsText:
      'Ở mảng tài chính và báo cáo quản trị, hệ thống ghi nhận sổ quỹ tiền mặt và ngân hàng tách bạch theo Thông tư 71 năm 2024 của Bộ Tài chính, tự động tổng hợp báo cáo tài chính cân đối. Trang phân tích OCOP cung cấp biểu đồ Radar đa trụ cột và phân tích khoảng trống điểm số. Đặc biệt, Trung tâm Báo cáo Tổng hợp quy tụ đầy đủ sáu nhóm báo cáo từ xã viên, sổ quỹ, báo cáo tài chính, mùa vụ, tồn kho vật tư đến tiến độ OCOP, hỗ trợ đồng thời xuất Excel, tải PDF và in trực tiếp.',
  },
  {
    id: '09_audit_and_settings',
    chapter: 'Phần 9',
    title: 'Nhật ký Kiểm toán Hash Chain SHA-256 & Cài đặt Hệ thống',
    subtitle:
      'Chuỗi kiểm toán chống sửa đổi (Tamper-Evident SHA-256 Hash Chain), cô lập dữ liệu đa HTX (Multi-Tenant) và cấu hình vận hành hệ thống.',
    ttsText:
      'Cuối cùng là lớp bảo mật và toàn vẹn dữ liệu. Mọi thao tác nghiệp vụ quan trọng về tài chính, kho và hồ sơ OCOP đều được ghi vết vào nhật ký kiểm toán liên kết chuỗi băm SHA-256, cho phép kiểm tra phát hiện ngay lập tức mọi dấu hiệu chỉnh sửa trái phép trong cơ sở dữ liệu. Xin cảm ơn quý thầy cô và các bạn đã theo dõi phần trình diễn hệ thống.',
  },
];
