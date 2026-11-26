export interface AgriculturalPreset {
  name: string;
  lat: number;
  lng: number;
  desc: string;
}

// Danh sách các vùng nông nghiệp trọng điểm & vùng xa phổ biến (Giúp cán bộ/xã viên nhảy nhanh 1-click)
export const AGRICULTURAL_PRESETS: AgriculturalPreset[] = [
  { name: 'Đà Lạt (Trung tâm)', lat: 11.9404, lng: 108.4583, desc: 'Vùng chuyên canh rau hoa công nghệ cao' },
  { name: 'Lạc Dương (Đạ Sar / Đạ Nhim)', lat: 12.0234, lng: 108.5123, desc: 'Cà phê Arabica / Cây ăn trái ôn đới vùng cao' },
  { name: 'Đơn Dương (Ka Đô / Tu Tra / D\'Ran)', lat: 11.8312, lng: 108.5678, desc: 'Vùng rau củ VietGAP / Nhà kính thâm canh' },
  { name: 'Đức Trọng (Liên Nghĩa / Phú Hội)', lat: 11.7245, lng: 108.3756, desc: 'Vùng lúa chất lượng cao & nấm dược liệu OCOP' },
  { name: 'Lâm Hà (Nam Ban / Mê Linh)', lat: 11.8542, lng: 108.2314, desc: 'Vùng chè OCOP & dâu tằm tơ / Mắc ca' },
  { name: 'Bảo Lộc / Di Linh', lat: 11.5432, lng: 107.8091, desc: 'Thủ phủ trà Ô Long & cà phê Robusta' },
  { name: 'Đắk Lắk (Buôn Ma Thuột / Krông Pắk)', lat: 12.6667, lng: 108.0383, desc: 'Vùng sầu riêng OCOP & cà phê Tây Nguyên' },
  { name: 'Gia Lai (Pleiku / Chư Sê)', lat: 13.9833, lng: 108.0, desc: 'Vùng hồ tiêu & chuối xuất khẩu' },
];

// Hàm bóc tách tọa độ GPS tự động khi người dùng dán text
export const parseCoordinates = (input: string): { lat: number; lng: number } | null => {
  if (!input) return null;
  const trimmed = input.trim().replace(/[;]/g, ',');
  const match = trimmed.match(/^([-+]?\d{1,3}(?:\.\d+)?)[,\s]+([-+]?\d{1,3}(?:\.\d+)?)$/);
  if (match) {
    const lat = parseFloat(match[1]);
    const lng = parseFloat(match[2]);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }
  return null;
};
