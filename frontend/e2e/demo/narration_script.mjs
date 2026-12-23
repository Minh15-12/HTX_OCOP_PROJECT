/**
 * Kịch bản lời bình (VieNeu-TTS) & phụ đề cho video demo THỰC THI THẬT 100% (v3 — 14 phân cảnh).
 * Mọi thao tác đều bấm Lưu / Gửi / Duyệt / Ghi sổ / Tải lên thật qua giao diện người dùng.
 * Sau khi kết thúc quay, CSDL được khôi phục nguyên trạng từ bản sao lưu PostgreSQL sạch.
 */

export const DEMO_SCENES = [
  {
    id: '01_auth_and_dashboard',
    chapter: 'Phần 1',
    title: 'Đăng nhập RBAC & Bàn làm việc Điều hành thời gian thực',
    subtitle:
      'Xác thực RBAC thật, bảo vệ redirect an toàn. Dashboard hiển thị số liệu sống từ CSDL: Xã viên (30), Vùng trồng (18), Tồn kho, Công nợ, Tiến độ OCOP & Trung tâm Tác nghiệp.',
    ttsText:
      'Xin chào quý thầy cô và các bạn. Đây là bản trình diễn thực thi thật toàn bộ hệ thống quản trị Hợp tác xã nông nghiệp và số hóa hồ sơ OCOP. Mọi thao tác thêm mới, phê duyệt, ghi sổ kế toán và tải minh chứng đều được bấm trực tiếp trên giao diện và lưu thật vào cơ sở dữ liệu. Trước tiên, chúng ta đăng nhập bằng tài khoản quản trị Hợp tác xã và xem bàn làm việc điều hành tổng hợp theo thời gian thực.',
  },
  {
    id: '02_members_and_capital_real',
    chapter: 'Phần 2',
    title: 'Quản trị Xã viên & Ghi nhận Góp vốn thật (Luật HTX 2023)',
    subtitle:
      'Xem hồ sơ pháp lý HTX, lọc & mở chi tiết xã viên, thực hiện ghi nhận góp vốn điều lệ qua Wizard 3 bước — tự động kiểm tra trần 30% thành viên liên kết và cập nhật số vốn ngay.',
    ttsText:
      'Tại phân hệ quản trị Hợp tác xã, chúng ta xem hồ sơ pháp lý, lọc danh bạ xã viên chính thức và mở chi tiết một hồ sơ thành viên. Tiếp theo tại sổ vốn điều lệ, hệ thống đang theo dõi một tỷ ba trăm triệu đồng vốn góp, với tỷ lệ thành viên liên kết ở mức mười hai phần trăm, an toàn dưới trần ba mươi phần trăm của Luật Hợp tác xã năm 2023. Chúng ta thực hiện quy trình ghi nhận góp vốn ba bước, bấm xác nhận để lưu bút toán thật vào sổ vốn và đồng bộ sang sổ quỹ.',
  },
  {
    id: '03_farm_plots_webgis_real',
    chapter: 'Phần 3',
    title: 'Vùng trồng, Bản đồ Vệ tinh WebGIS & Kiểm soát Cách ly PHI',
    subtitle:
      'Thao tác thật trên Bản đồ số WebGIS (Google Satellite Hybrid HD): phóng to, chuyển lớp bản đồ, lọc trạng thái An toàn / Cách ly PHI / Nghỉ vụ và bấm trực tiếp xem chi tiết từng thửa đất.',
    ttsText:
      'Chuyển sang phân hệ sản xuất nông nghiệp số. Trên bản đồ số WebGIS phân giải cao, toàn bộ mười tám thửa đất canh tác được hiển thị trực quan kèm ranh giới mã số vùng trồng và trạng thái an toàn thu hoạch. Kỹ sư có thể chuyển lớp ảnh vệ tinh, lọc riêng các thửa đang cách ly an toàn, phóng to trực tiếp vào từng nhà màng và mở biểu mẫu thêm thửa đất mới để vẽ ranh giới trực tiếp trên bản đồ.',
  },
  {
    id: '04_seasons_and_agrochemicals',
    chapter: 'Phần 4',
    title: 'Kế hoạch Mùa vụ & Kho Tri thức Thuốc BVTV',
    subtitle:
      'Quản lý sáu mùa vụ gắn mã vùng trồng (PUC) và sản lượng hợp đồng bao tiêu; tra cứu hoạt chất BVTV, ngày cách ly PHI và công cụ kiểm tra tương thích phối trộn.',
    ttsText:
      'Tại màn hình kế hoạch mùa vụ, Hợp tác xã theo dõi sáu vụ sản xuất gắn với mã vùng trồng và sản lượng định mức theo hợp đồng bao tiêu. Kế tiếp là kho tri thức thuốc bảo vệ thực vật, cho phép tra cứu hoạt chất, thời gian cách ly an toàn và kiểm tra nhanh nguy cơ xung đột khi phối trộn thuốc nhằm đảm bảo tuân thủ tiêu chuẩn VietGAP.',
  },
  {
    id: '05_field_entry_and_ics_approve',
    chapter: 'Phần 5',
    title: 'Tác nghiệp Ngoài đồng & Hậu kiểm Nhật ký PHI (ICS)',
    subtitle:
      'Thực hiện ghi nhật ký canh tác tại giao diện ngoài đồng, sau đó chuyển sang Sổ hậu kiểm kỹ sư lọc 21 bản ghi chờ duyệt, mở chi tiết GPS/PHI và xem luồng phê duyệt thực tế.',
    ttsText:
      'Bây giờ là quy trình khép kín giữa xã viên ngoài đồng và kỹ sư hậu kiểm. Trên giao diện tác nghiệp ngoài đồng, xã viên chọn thửa đất, chọn loại hoạt động canh tác, nhập vật tư, liều lượng và ghi chú thực tế. Khi dữ liệu được gửi về hệ thống, kỹ sư vào sổ hậu kiểm nhật ký, kiểm tra tọa độ GPS, thời gian cách ly an toàn và thực hiện phê duyệt trực tiếp trên màn hình.',
  },
  {
    id: '06_harvest_gs1_and_public_qr',
    chapter: 'Phần 6',
    title: 'Thu hoạch KCS, Lô Tem GS1 & Truy xuất QR Công khai',
    subtitle:
      'Theo dõi sản lượng thu hoạch phân loại A/B, độ ngọt Brix, mở tem mã vạch GS1 / QR Code và truy cập trang Truy xuất nguồn gốc công khai theo chuẩn TCVN 12850:2019.',
    ttsText:
      'Khi thửa đất đủ ngày cách ly an toàn, hệ thống ghi nhận thu hoạch, phân loại chất lượng loại A, loại B theo độ ngọt Brix và sinh lô hàng chuẩn GS1. Mỗi lô đều có mã QR công khai. Khi người tiêu dùng quét mã, trang truy xuất nguồn gốc hiển thị ngay đầy đủ thông tin vùng trồng, lịch sử chăm sóc và kiểm định an toàn thực phẩm mà không cần đăng nhập.',
  },
  {
    id: '07_inventory_fefo_and_products',
    chapter: 'Phần 7',
    title: 'Kho Vật tư FEFO & Sản phẩm OCOP gắn Nhóm ngành (SP01)',
    subtitle:
      'Quản lý hai mươi mã vật tư theo nguyên tắc FEFO/FIFO, theo dõi phiếu xuất kho chờ duyệt và danh mục sản phẩm OCOP Sweet Palermo gắn mã nhóm ngành SP01.',
    ttsText:
      'Sang phân hệ kho vật tư, Hợp tác xã quản lý tồn kho hai mươi mã vật tư nông nghiệp theo nguyên tắc hết hạn trước xuất trước và kiểm soát các phiếu xuất kho đang chờ duyệt. Tại danh mục sản phẩm OCOP, các sản phẩm ớt chuông Sweet Palermo Đà Lạt được chuẩn hóa đầy đủ thông tin và gắn trực tiếp mã nhóm ngành SP01 để liên kết động sang bộ tiêu chí đánh giá.',
  },
  {
    id: '08_finance_real_income_expense',
    chapter: 'Phần 8',
    title: 'Kế toán Thu Chi Thật: Lập Nháp → Duyệt → Ghi sổ (TT 71/2024)',
    subtitle:
      'Thao tác thật 100% trọn vòng đời chứng từ: Lập Phiếu Thu 15.000.000 ₫ (TK 112) → Duyệt → Ghi sổ; Lập Phiếu Chi 5.000.000 ₫ (TK 111) → Duyệt → Ghi sổ. Xem số dư Sổ quỹ đổi ngay trên màn hình.',
    ttsText:
      'Đây là phần thao tác kế toán thật theo đúng Thông tư 71 năm 2024 của Bộ Tài chính. Trước tiên, chúng ta bấm lập phiếu thu mới trị giá mười lăm triệu đồng qua kênh chuyển khoản ngân hàng, lưu thành phiếu nháp, sau đó lần lượt bấm duyệt và ghi sổ. Ngay lập tức, hệ thống sinh định khoản kép tự động và cộng thẳng mười lăm triệu vào số dư sổ quỹ. Tiếp theo, chúng ta tiếp tục lập một phiếu chi năm triệu đồng bằng tiền mặt, bấm duyệt và ghi sổ để kiểm chứng số dư giảm trừ chính xác theo thời gian thực.',
  },
  {
    id: '09_finance_debts_journal_bctc',
    chapter: 'Phần 9',
    title: 'Công nợ, Sổ Nhật ký Chung, BCTC (B01-B02-B03) & Thặng dư',
    subtitle:
      'Đối soát các bút toán kép vừa ghi sổ trong Sổ Nhật ký chung, kiểm tra Công nợ phải thu/phải trả, Báo cáo tài chính cân đối B01-B02-B03 và phương án Phân phối thặng dư.',
    ttsText:
      'Sau khi ghi sổ phiếu thu và phiếu chi, chúng ta chuyển sang tab sổ nhật ký chung và sổ kế toán để kiểm chứng các bút toán kép vừa phát sinh tự động. Tiếp đó là màn hình theo dõi công nợ phải thu, phải trả, bảng cân đối kế toán B01-HTX cân đối tuyệt đối tài sản và nguồn vốn, cùng màn hình phân phối thặng dư cuối năm cho các xã viên.',
  },
  {
    id: '10_ocop_dynamic_criteria',
    chapter: 'Phần 10',
    title: 'Bộ Tiêu chí OCOP Động (QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg)',
    subtitle:
      'Quản lý khung pháp lý, phiên bản tiêu chí động, cây 3 phần điểm, trọng số, tiêu chí bắt buộc khống chế và ngưỡng xếp hạng sao mà không phải sửa mã nguồn.',
    ttsText:
      'Ở phân hệ số hóa OCOP, bộ tiêu chí được thiết kế hoàn toàn động theo Quyết định 148 và văn bản sửa đổi Quyết định 1489 của Thủ tướng Chính phủ. Cán bộ quản trị có thể quản lý nhiều khung tiêu chí, nhiều phiên bản phát hành, cấu hình cây chỉ tiêu, thang điểm và điều kiện bắt buộc hoàn toàn bằng dữ liệu.',
  },
  {
    id: '11_ocop_real_upload_ui',
    chapter: 'Phần 11',
    title: 'Hồ sơ OCOP DALAT-003: Tải lên PDF thật qua UI & Lưu MinIO',
    subtitle:
      '100% thao tác trực tiếp trên giao diện (không gọi API ngầm): mở modal Thêm minh chứng, chọn tệp PDF MC07, bấm Lưu minh chứng -> tính băm SHA-256 & tiến độ nhảy thật từ 77,5% lên 82,6%.',
    ttsText:
      'Bây giờ là thao tác tải minh chứng thật hoàn toàn trên giao diện hồ sơ OCOP DALAT-003. Đầu tiên tại màn hình tạo hồ sơ mới, hệ thống chỉ hiển thị phiên bản bộ tiêu chí đang phát hành tương thích với mã nhóm sản phẩm. Sau đó khi mở hồ sơ DALAT-003 đang ở mức bảy mươi bảy phẩy năm phần trăm, chúng ta chuyển sang kho minh chứng, mở hộp thoại thêm minh chứng, chọn chỉ tiêu TC-C.3.1, đính kèm trực tiếp tệp PDF bảo hộ nhãn hiệu từ máy tính và bấm lưu minh chứng. Hệ thống tự tải tệp lên kho MinIO, tính mã băm SHA-256 chống giả mạo và lập tức nâng tiến độ hồ sơ lên tám mươi hai phẩy sáu phần trăm ngay trước mắt.',
  },
  {
    id: '12_ocop_checklist_and_export',
    chapter: 'Phần 12',
    title: 'Checklist 14 mục minh chứng & Xuất Bộ hồ sơ PDF/DOCX/ZIP',
    subtitle:
      'Mở xem trước Checklist 14 mục minh chứng (tự động nhảy 11/14 → 12/14 sau khi tải MC07), chuyển sang Tab Bộ Hồ sơ và xem đầy đủ các tùy chọn kết xuất PDF, DOCX và gói ZIP.',
    ttsText:
      'Sau khi tệp minh chứng được lưu thành công, chúng ta mở tab Checklist để kiểm tra trạng thái mười bốn mục hồ sơ bắt buộc đã tự động cập nhật từ mười một lên mười hai trên mười bốn mục. Tiếp theo tại tab bộ hồ sơ, cán bộ có thể chọn xuất từng biểu mẫu chuẩn như Biểu số một, Biểu số hai, bản tự đánh giá hoặc trọn bộ hồ sơ định dạng PDF, Word và gói nén ZIP để nộp hội đồng OCOP.',
  },
  {
    id: '13_reports_all_6_tabs',
    chapter: 'Phần 13',
    title: 'Báo cáo Sẵn sàng OCOP (Radar) & Trung tâm Báo cáo 6 Tab',
    subtitle:
      'Biểu đồ Radar đa trụ cột động (3 sao Cấp Tỉnh theo QĐ 1489) và Trung tâm Báo cáo Tổng hợp 6 tab — thử lọc trực tiếp Sổ quỹ kênh TK 112, BCTC, Mùa vụ, Tồn kho FEFO và Tiến độ OCOP.',
    ttsText:
      'Tại phân hệ báo cáo, trang phân tích sẵn sàng OCOP hiển thị biểu đồ Radar đa trụ cột theo đúng phiên bản tiêu chí đang chọn và phân tích khoảng trống điểm số cần bổ sung. Sang trung tâm báo cáo tổng hợp sáu tab, chúng ta thử lọc nhanh sổ quỹ theo kênh ngân hàng TK 112, xem báo cáo tài chính, mùa vụ canh tác, báo cáo tồn kho vật tư FEFO mới bổ sung và tiến độ thực tế của cả bốn hồ sơ OCOP, kèm đầy đủ ba phương thức xuất Excel, tải PDF và in trực tiếp.',
  },
  {
    id: '14_audit_verify_and_settings',
    chapter: 'Phần 14',
    title: 'Xác minh Chuỗi băm Kiểm toán SHA-256 & Cài đặt Hệ thống',
    subtitle:
      'Bấm nút xác minh toàn vẹn Hash Chain SHA-256 trực tiếp trên Nhật ký Kiểm toán để chứng minh mọi giao dịch thu chi, kho và OCOP vừa thực hiện đều liền mạch chống sửa đổi.',
    ttsText:
      'Cuối cùng tại nhật ký kiểm toán, toàn bộ thao tác thu chi, ghi sổ kế toán và tải minh chứng chúng ta vừa thực hiện đều được ghi nhận đầy đủ. Chúng ta bấm nút xác minh toàn vẹn chuỗi băm SHA-256 ngay trên màn hình để hệ thống tự kiểm tra từ bản ghi đầu tiên đến bản ghi mới nhất, chứng minh dữ liệu liền mạch và an toàn chống chỉnh sửa trái phép. Xin chân thành cảm ơn quý thầy cô và các bạn đã theo dõi.',
  },
];
