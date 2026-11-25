export interface GlossaryEntry {
  term: string;
  plainTitle: string;
  explanation: string;
}

export const PLAIN_LANGUAGE_GLOSSARY: Record<string, GlossaryEntry> = {
  PHI: {
    term: 'PHI (Pre-Harvest Interval)',
    plainTitle: 'Thời gian cách ly an toàn thuốc BVTV',
    explanation: 'Số ngày tối thiểu phải chờ sau khi phun thuốc bảo vệ thực vật mới được phép thu hoạch để đảm bảo không còn dư lượng độc hại.',
  },
  BOM: {
    term: 'BOM (Bill of Materials)',
    plainTitle: 'Định mức vật tư đầu vào theo mùa vụ',
    explanation: 'Bảng dự trù số lượng phân bón, giống và thuốc BVTV cần dùng cho từng giai đoạn của mùa vụ.',
  },
  FEFO: {
    term: 'FEFO (First Expired, First Out)',
    plainTitle: 'Xuất kho lô sắp hết hạn trước',
    explanation: 'Nguyên tắc xuất vật tư có hạn sử dụng gần nhất ra trước để tránh tồn kho quá hạn gây lãng phí.',
  },
  PUC_QUOTA: {
    term: 'PUC Quota',
    plainTitle: 'Trần sản lượng vùng trồng',
    explanation: 'Sản lượng tối đa dự kiến của vùng trồng nhằm phát hiện nông sản trà trộn từ bên ngoài vào mã vùng trồng HTX.',
  },
  GS1: {
    term: 'GS1 / QR Traceability',
    plainTitle: 'Mã lô truy xuất nguồn gốc chuẩn quốc gia',
    explanation: 'Mã định danh duy nhất gắn trên từng lô nông sản giúp người mua quét QR xem toàn bộ nhật ký trồng trọt.',
  },
  SHA256: {
    term: 'SHA-256 / Merkle Root',
    plainTitle: 'Dấu vân tay chống sửa đổi dữ liệu',
    explanation: 'Mã kiểm tra tự động giúp phát hiện ngay nếu chứng từ, sổ quỹ hoặc nhật ký bị chỉnh sửa trái phép.',
  },
  BRIX: {
    term: 'Độ ngọt Brix',
    plainTitle: 'Độ ngọt tự nhiên của nông sản',
    explanation: 'Chỉ số đo bằng khúc xạ kế (ví dụ >= 7.0°Bx) để phân loại nông sản đạt chuẩn Loại 1 (Grade A).',
  },
};

export function getPlainExplanation(key: keyof typeof PLAIN_LANGUAGE_GLOSSARY): string {
  const entry = PLAIN_LANGUAGE_GLOSSARY[key];
  return entry ? `${entry.plainTitle}: ${entry.explanation}` : '';
}
