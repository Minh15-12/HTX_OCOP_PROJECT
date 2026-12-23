/**
 * Kịch bản lời bình (VieNeu-TTS) & phụ đề chuẩn học thuật cho video demo thực chiến HTX-OCOP (v2 — 12 phân cảnh).
 *
 * Quy tắc tách 2 phiên bản chữ:
 * - `subtitle`: giữ nguyên ký hiệu pháp lý, mã tiêu chuẩn, số phần trăm để hiển thị đẹp trên video.
 * - `ttsText` : chuẩn hóa cách đọc tiếng Việt tự nhiên cho VieNeu-TTS (48 kHz, song ngữ Anh-Việt).
 */

export const DEMO_SCENES = [
  {
    id: '01_auth_and_dashboard',
    chapter: 'Phần 1',
    title: 'Đăng nhập phân quyền RBAC & Bàn làm việc Điều hành',
    subtitle:
      'Xác thực RBAC & bảo vệ redirect an toàn. Dashboard hiển thị thời gian thực: Xã viên, Vùng trồng, Tồn kho, Công nợ, Tiến độ OCOP (QĐ 148/1489) & Trung tâm Tác nghiệp.',
    ttsText:
      'Xin chào quý thầy cô và các bạn. Sau đây là phần trình diễn chi tiết toàn bộ quy trình nghiệp vụ của hệ thống quản trị Hợp tác xã nông nghiệp và số hóa hồ sơ OCOP. Trước tiên, hệ thống xác thực người dùng theo phân quyền vai trò chặt chẽ và bảo vệ chuyển hướng an toàn. Sau khi đăng nhập, Dashboard tổng hợp thời gian thực toàn bộ chỉ số của Hợp tác xã, đồng thời chuyển sang trung tâm tác nghiệp để cán bộ theo dõi các đầu việc đang chờ duyệt như nhật ký canh tác và phiếu xuất kho.',
  },
  {
    id: '02_members_workflow',
    chapter: 'Phần 2',
    title: 'Hồ sơ pháp lý HTX & Quản lý Xã viên (Luật HTX 2023)',
    subtitle:
      'Số hóa hồ sơ pháp lý HTX, danh bạ xã viên (chính thức / liên kết), biểu mẫu thêm xã viên mới và hồ sơ chi tiết từng xã viên theo Luật HTX số 17/2023/QH15.',
    ttsText:
      'Ở phân hệ quản trị Hợp tác xã theo Luật Hợp tác xã năm 2023, cán bộ quản lý đầy đủ hồ sơ pháp lý và danh bạ ba mươi xã viên chính thức cùng liên kết. Người dùng có thể lọc nhanh theo loại xã viên hoặc trạng thái, mở biểu mẫu kết nạp xã viên mới với đầy đủ thông tin định danh và cam kết góp vốn, cũng như xem hồ sơ chi tiết và lịch sử gắn bó của từng thành viên mà không bao giờ xóa cứng dữ liệu lịch sử.',
  },
  {
    id: '03_capital_and_profit',
    chapter: 'Phần 3',
    title: 'Sổ Vốn Điều lệ (Trần 30%) & Phân phối Thặng dư',
    subtitle:
      'Theo dõi vốn đã góp (1,3 tỷ ₫), tự động cảnh báo trần 30% thành viên liên kết (Đ.74 Luật HTX 2023), biểu mẫu ghi nhận góp vốn đồng bộ Sổ quỹ & Phân phối thặng dư.',
    ttsText:
      'Tiếp theo là sổ vốn điều lệ. Hệ thống thống kê chính xác tổng vốn đã góp là một tỷ ba trăm triệu đồng và tự động tính tỷ lệ vốn của khối thành viên liên kết, hiện đang ở mức mười hai phần trăm, đảm bảo dưới trần ba mươi phần trăm theo điều bảy mươi tư Luật Hợp tác xã năm 2023. Khi mở biểu mẫu ghi nhận góp vốn, hệ thống tự kiểm tra ngưỡng trần và đồng bộ bút toán thẳng sang sổ quỹ. Kết thúc năm tài chính, phân hệ phân phối thặng dư hỗ trợ lập phương án chia lợi nhuận minh bạch cho từng xã viên.',
  },
  {
    id: '04_farm_plots_and_webgis',
    chapter: 'Phần 4',
    title: 'Quản lý Thửa đất, Vùng trồng & Bản đồ Số WebGIS',
    subtitle:
      'Mở biểu mẫu thêm thửa đất mới (mã PUC, diện tích, trạng thái cách ly PHI) và thao tác trực tiếp trên Bản đồ số WebGIS: phóng to, chuyển lớp vệ tinh, xem chi tiết thửa đất.',
    ttsText:
      'Chuyển sang phân hệ sản xuất nông nghiệp số. Đầu tiên tại màn hình vùng trồng và thửa đất, kỹ sư có thể mở biểu mẫu thêm thửa đất mới, gắn mã số vùng trồng, chọn xã viên phụ trách, cấu hình trạng thái cách ly an toàn và vẽ ranh giới trực tiếp trên bản đồ. Khi chuyển sang chế độ bản đồ số WebGIS, hệ thống trực quan hóa toàn bộ mười tám thửa đất với khả năng phóng to, thu nhỏ, chuyển sang lớp ảnh vệ tinh và bấm vào từng vùng trồng để xem diện tích cũng như cảnh báo an toàn thu hoạch.',
  },
  {
    id: '05_seasons_and_agrochemicals',
    chapter: 'Phần 5',
    title: 'Kế hoạch Mùa vụ & Kho Tri thức Thuốc BVTV',
    subtitle:
      'Thiết lập mùa vụ gắn mã vùng trồng (PUC) và sản lượng hợp đồng bao tiêu; Kho tri thức Thuốc BVTV hỗ trợ kiểm soát hoạt chất, thời gian cách ly PHI và cảnh báo phối trộn.',
    ttsText:
      'Tại phân hệ kế hoạch mùa vụ, Hợp tác xã quản lý sáu vụ sản xuất gắn với mã vùng trồng và định mức sản lượng theo hợp đồng bao tiêu. Đi kèm là kho tri thức thuốc bảo vệ thực vật, cho phép tra cứu hoạt chất, số ngày cách ly an toàn theo tiêu chuẩn VietGAP và kiểm tra nhanh khả năng tương thích khi phối trộn nhằm phòng ngừa rủi ro dư lượng trước khi phun thuốc.',
  },
  {
    id: '06_field_entry_workflow',
    chapter: 'Phần 6',
    title: 'Tác nghiệp Ngoài đồng (Ghi Nhật ký Canh tác Điện tử)',
    subtitle:
      'Giao diện tác nghiệp ngoài đồng tối ưu cho điện thoại/máy tính: chọn thửa đất, loại hoạt động canh tác, nhập vật tư, liều lượng, GPS và tự động tính ngày cách ly an toàn PHI.',
    ttsText:
      'Đây là màn hình tác nghiệp ngoài đồng dành cho xã viên và cán bộ kỹ thuật. Người dùng lần lượt chọn thửa đất canh tác, chọn loại công việc như tưới nước, bón phân hay phun thuốc bảo vệ thực vật, nhập vật tư sử dụng, liều lượng và ghi chú thực địa. Với hoạt động phun thuốc, hệ thống bắt buộc tọa độ GPS và tự động tính toán số ngày cách ly an toàn trước thu hoạch theo chuẩn VietGAP.',
  },
  {
    id: '07_ics_post_audit_workflow',
    chapter: 'Phần 7',
    title: 'Hậu kiểm Nhật ký Canh tác & Kiểm soát An toàn PHI (ICS)',
    subtitle:
      'Lọc 21 nhật ký chờ hậu kiểm, mở chi tiết từng bản ghi kiểm tra tọa độ GPS, ảnh hiện trường, hoạt chất BVTV, thời gian cách ly PHI và quy trình kỹ sư duyệt/từ chối.',
    ttsText:
      'Sau khi xã viên gửi nhật ký từ ngoài đồng, toàn bộ bản ghi được chuyển về hàng đợi hậu kiểm của kỹ sư nông nghiệp. Tại đây, cán bộ có thể lọc riêng hai mươi mốt nhật ký đang chờ duyệt, mở xem chi tiết từng phiếu để đối chiếu hoạt chất, liều lượng, tọa độ GPS và mốc ngày được phép thu hoạch an toàn, trước khi quyết định phê duyệt hoặc yêu cầu xã viên chỉnh sửa kèm lý do cụ thể.',
  },
  {
    id: '08_harvest_gs1_and_public_qr',
    chapter: 'Phần 8',
    title: 'Thu hoạch, Lô Tem GS1 & Truy xuất Nguồn gốc QR Công khai',
    subtitle:
      'Phân loại chất lượng KCS (Loại A/B, độ ngọt Brix), sinh lô tem GS1 và trang Truy xuất nguồn gốc QR công khai theo chuẩn TCVN 12850:2019 (không cần đăng nhập).',
    ttsText:
      'Khi thửa đất đã vượt qua thời gian cách ly an toàn, hệ thống cho phép ghi nhận thu hoạch và phân loại chất lượng dựa trên độ ngọt Brix cùng tỷ lệ đồng đều để tạo lô hàng chuẩn GS1. Mỗi lô đều sinh mã QR công khai. Người tiêu dùng chỉ cần quét mã là truy cập thẳng trang truy xuất nguồn gốc, xem đầy đủ thông tin vùng trồng, lịch sử chăm sóc và kiểm định chất lượng mà không cần đăng nhập.',
  },
  {
    id: '09_inventory_fefo_and_products',
    chapter: 'Phần 9',
    title: 'Kho Vật tư FEFO & Sản phẩm OCOP gắn Nhóm ngành (SP01)',
    subtitle:
      'Quản lý vật tư theo nguyên tắc FEFO/FIFO, phiếu xuất kho chờ duyệt và danh mục Sản phẩm OCOP (Sweet Palermo) liên kết trực tiếp mã nhóm ngành SP01 sang hồ sơ đánh giá.',
    ttsText:
      'Ở phân hệ kho vật tư, Hợp tác xã quản lý tồn kho hai mươi mã vật tư nông nghiệp theo nguyên tắc hết hạn trước xuất trước, theo dõi các phiếu xuất kho đang chờ duyệt và định mức an toàn. Sang danh mục sản phẩm OCOP, các sản phẩm ớt chuông Sweet Palermo Đà Lạt đã được nâng cấp gắn trực tiếp mã nhóm sản phẩm SP01, giúp đồng bộ tự động và lọc đúng phiên bản bộ tiêu chí khi lập hồ sơ đánh giá.',
  },
  {
    id: '10_ocop_dynamic_criteria',
    chapter: 'Phần 10',
    title: 'Bộ Tiêu chí OCOP Động (QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg)',
    subtitle:
      'Kiến trúc khung tiêu chí & phiên bản động: quản lý cây 3 phần điểm, trọng số, điều kiện bắt buộc và ngưỡng xếp hạng sao mà không cần sửa mã nguồn khi chính sách thay đổi.',
    ttsText:
      'Một cải tiến cốt lõi của hệ thống là phân hệ Bộ tiêu chí OCOP động, bám sát Quyết định 148 và văn bản sửa đổi Quyết định 1489 của Thủ tướng Chính phủ. Cán bộ quản trị có thể cấu hình nhiều khung tiêu chí, nhiều phiên bản, cập nhật cây chỉ tiêu, thang điểm tối đa, tiêu chí bắt buộc khống chế và ngưỡng xếp hạng sao hoàn toàn bằng dữ liệu, sẵn sàng thích ứng khi nhà nước cập nhật quy định mới.',
  },
  {
    id: '11_ocop_dossier_full_workflow',
    chapter: 'Phần 11',
    title: 'Lập Hồ sơ OCOP, Tự đánh giá, Tải Minh chứng MinIO & Xuất PDF',
    subtitle:
      'Cải tiến mới: Wizard chọn phiên bản tiêu chí động, form thông tin bổ sung (extra_fields), upload PDF thật lên MinIO (SHA-256) nâng DALAT-003 từ 77,5% → 82,6%, Checklist & Xuất PDF/ZIP.',
    ttsText:
      'Bây giờ là luồng trọng tâm về hồ sơ và tự đánh giá OCOP với đầy đủ các cải tiến mới. Trước tiên tại màn hình tạo hồ sơ mới, hệ thống chỉ cho phép chọn một phiên bản bộ tiêu chí đang phát hành tương thích với mã nhóm sản phẩm. Khi mở hồ sơ DALAT-003 đang ở mức bảy mươi bảy phẩy năm phần trăm, giao diện hiển thị động điểm số theo từng nhóm tiêu chí, các tiêu chí bắt buộc, cùng vùng thông tin bổ sung tùy biến theo phiên bản. Chuyển sang kho minh chứng số, chúng ta thực hiện tải lên trực tiếp tệp PDF bảo hộ nhãn hiệu lên kho MinIO. Hệ thống tự động băm SHA-256 để chống giả mạo và lập tức cập nhật tiến độ hồ sơ tăng từ bảy mươi bảy phẩy năm lên tám mươi hai phẩy sáu phần trăm. Cuối cùng là kiểm tra checklist mười bốn mục minh chứng và các phương thức xuất bộ hồ sơ PDF, Word và gói ZIP nộp hội đồng.',
  },
  {
    id: '12_finance_reports_and_audit',
    chapter: 'Phần 12',
    title: 'Tài chính (TT 71/2024), Báo cáo 6 Tab & Kiểm toán SHA-256',
    subtitle:
      'Sổ quỹ TK 111/112, BCTC cân đối B01-B02-B03 (TT 71/2024/TT-BTC), Radar OCOP động, Trung tâm Báo cáo Tổng hợp 6 tab (Excel/PDF/In) & Kiểm tra toàn vẹn chuỗi băm SHA-256.',
    ttsText:
      'Khép lại buổi trình diễn là nhóm phân hệ tài chính, báo cáo và kiểm toán. Hệ thống quản lý sổ quỹ tiền mặt và ngân hàng theo Thông tư 71 năm 2024 của Bộ Tài chính, cung cấp biểu đồ Radar đa trụ cột động cho phân tích OCOP. Trung tâm báo cáo tổng hợp tích hợp trọn vẹn sáu nhóm báo cáo, hỗ trợ lọc theo tháng và kênh quỹ, cùng đầy đủ ba phương thức xuất Excel, tải PDF và in trực tiếp. Cuối cùng, trang nhật ký kiểm toán xác minh tính toàn vẹn chuỗi băm SHA-256 cho toàn bộ dữ liệu nghiệp vụ. Xin chân thành cảm ơn quý thầy cô và các bạn đã theo dõi.',
  },
];
