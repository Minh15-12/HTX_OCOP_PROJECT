// Căn cứ pháp lý: Quyết định số 148/QĐ-TTg ngày 24/02/2023 của Thủ tướng Chính phủ
// Ban hành Bộ tiêu chí và quy trình đánh giá, phân hạng sản phẩm Chương trình OCOP
// Hệ thống gồm 06 nhóm ngành hàng và 26 bộ tiêu chí sản phẩm chuyên biệt

export interface OcopProductSet {
  id: string; // 'SET-01' -> 'SET-26'
  setNumber: number; // 1 -> 26
  name: string;
  groupCode: string;
  examples: string;
  description?: string;
}

export interface OcopCategoryGroup {
  code: string;
  name: string;
  shortName: string;
  description: string;
  sets: OcopProductSet[];
}

export const OCOP_6_NHOM_NGANH_HANG: OcopCategoryGroup[] = [
  {
    code: 'FOOD',
    name: 'Thực phẩm (Rau củ quả, lương thực, thịt trứng, thủy sản, đồ ăn nhanh)',
    shortName: 'Thực phẩm',
    description: 'Các sản phẩm nông, thủy sản tươi sống, thô sơ chế và chế biến',
    sets: [
      {
        id: 'SET-01',
        setNumber: 1,
        name: 'Rau, củ, quả, hạt tươi',
        groupCode: 'FOOD',
        examples: 'Ớt chuông Sweet Palermo, Dâu tây Hana, Xà lách thủy canh, Cà chua bi, Sầu riêng...',
        description: 'Các loại rau ăn lá, ăn củ, ăn quả, nấm tươi, quả tươi và hạt tươi sống chưa qua chế biến nhiệt.',
      },
      {
        id: 'SET-02',
        setNumber: 2,
        name: 'Thịt, thủy sản, trứng, sữa tươi',
        groupCode: 'FOOD',
        examples: 'Cá hồi Sa Pa, Tôm sú tươi, Trứng gà thả vườn, Sữa tươi tiệt trùng nguyên kem...',
        description: 'Sản phẩm gia súc, gia cầm, thủy hải sản tươi sống và sữa tươi sơ chế.',
      },
      {
        id: 'SET-03',
        setNumber: 3,
        name: 'Gạo, ngũ cốc, hạt sơ chế khác',
        groupCode: 'FOOD',
        examples: 'Gạo ST25, Gạo lứt huyết rồng, Hạt sen sấy, Đậu xanh xát vỏ...',
        description: 'Lương thực thô, ngũ cốc hạt qua sơ chế, làm sạch, đóng gói hút chân không.',
      },
      {
        id: 'SET-04',
        setNumber: 4,
        name: 'Mật ong, mật khác và nông sản thực phẩm khác',
        groupCode: 'FOOD',
        examples: 'Mật ong hoa bạc hà, Mật hoa dừa, Mật mía nguyên chất...',
        description: 'Các loại mật ong rừng, mật nuôi tự nhiên và mật chiết xuất thực vật.',
      },
      {
        id: 'SET-05',
        setNumber: 5,
        name: 'Đồ ăn nhanh',
        groupCode: 'FOOD',
        examples: 'Khô gà lá chanh, Bánh tráng sấy giòn, Hạt điều rang muối ăn liền...',
        description: 'Sản phẩm tiện lợi, mở gói ăn ngay phục vụ người tiêu dùng.',
      },
      {
        id: 'SET-06',
        setNumber: 6,
        name: 'Sản phẩm chế biến từ gạo, ngũ cốc',
        groupCode: 'FOOD',
        examples: 'Bún khô Ba Bể, Miến dong Na Rì, Bánh phở tráng thủ công...',
        description: 'Mì, bún, miến, phở, bánh làm từ bột gạo hoặc ngũ cốc lên men/sấy khô.',
      },
      {
        id: 'SET-07',
        setNumber: 7,
        name: 'Sản phẩm chế biến từ rau, củ, quả, hạt',
        groupCode: 'FOOD',
        examples: 'Hồng treo gió Đà Lạt, Mứt dâu tằm, Nước ép cô đặc, Rau củ sấy giòn...',
        description: 'Các sản phẩm sấy khô, mứt, dầm giấm, lên men từ rau củ quả địa phương.',
      },
      {
        id: 'SET-08',
        setNumber: 8,
        name: 'Sản phẩm chế biến từ thịt, thủy sản, trứng, sữa, mật ong và nông sản khác',
        groupCode: 'FOOD',
        examples: 'Lạp xưởng hun khói, Chả cá thát lát, Giò bê Nam Đàn, Sữa chua lên men...',
        description: 'Chế biến sâu từ nguyên liệu động vật và thủy hải sản.',
      },
      {
        id: 'SET-09',
        setNumber: 9,
        name: 'Tương, nước mắm, gia vị dạng lỏng khác',
        groupCode: 'FOOD',
        examples: 'Nước mắm truyền thống Phú Quốc, Tương bần nếp cái hoa vàng, Giấm táo mèo...',
        description: 'Nước chấm, nước mắm, tương ủ truyền thống dạng lỏng.',
      },
      {
        id: 'SET-10',
        setNumber: 10,
        name: 'Gia vị khác (muối, hành, tỏi, tiêu...)',
        groupCode: 'FOOD',
        examples: 'Tiêu Phú Quốc, Tỏi đen Lý Sơn, Muối tôm Tây Ninh, Mắc khén Tây Bắc...',
        description: 'Các loại gia vị khô, tinh dầu gia vị, thảo mộc nấu ăn đặc sản.',
      },
      {
        id: 'SET-11',
        setNumber: 11,
        name: 'Chè tươi, chè chế biến',
        groupCode: 'FOOD',
        examples: 'Chè Shan tuyết Suối Giàng, Chè Tân Cương Thái Nguyên, Trà Oolong Mộc Sương...',
        description: 'Búp chè tươi, trà xanh sao sấy, trà lên men từ cây chè (Camellia sinensis).',
      },
      {
        id: 'SET-12',
        setNumber: 12,
        name: 'Sản phẩm trà từ thực vật khác',
        groupCode: 'FOOD',
        examples: 'Trà hoa vàng Ba Chẽ, Trà Atisô Đà Lạt, Trà hoa cúc chi, Trà khổ qua rừng...',
        description: 'Trà thảo mộc từ hoa, lá, củ của các loài thực vật không phải chè.',
      },
      {
        id: 'SET-13',
        setNumber: 13,
        name: 'Cà phê, ca cao',
        groupCode: 'FOOD',
        examples: 'Cà phê Arabica Cầu Đất, Cà phê Robusta Buôn Ma Thuột, Bột ca cao nguyên chất Bến Tre...',
        description: 'Hạt cà phê nhân, cà phê rang xay, hạt ca cao và socola thủ công.',
      },
    ],
  },
  {
    code: 'BEVERAGE',
    name: 'Đồ uống (Rượu truyền thống, nước khoáng, nước tinh khiết, nước giải khát)',
    shortName: 'Đồ uống',
    description: 'Đồ uống có cồn và không cồn phục vụ giải khát',
    sets: [
      {
        id: 'SET-14',
        setNumber: 14,
        name: 'Rượu trắng',
        groupCode: 'BEVERAGE',
        examples: 'Rượu men lá Bằng Phúc, Rượu Kim Sơn, Rượu ngô men lá Hà Giang...',
        description: 'Rượu chưng cất truyền thống từ ngũ cốc men lá bản địa.',
      },
      {
        id: 'SET-15',
        setNumber: 15,
        name: 'Đồ uống có cồn khác',
        groupCode: 'BEVERAGE',
        examples: 'Rượu vang sim Phú Quốc, Rượu vang mận Tả Van, Bia thủ công thảo mộc...',
        description: 'Rượu vang quả lên men, rượu hoa quả ngâm ủ, bia thủ công.',
      },
      {
        id: 'SET-16',
        setNumber: 16,
        name: 'Nước khoáng thiên nhiên, nước tinh khiết',
        groupCode: 'BEVERAGE',
        examples: 'Nước khoáng ngầm Đảnh Thạnh, Nước suối nguồn Tiên Cảnh...',
        description: 'Nước khai thác từ nguồn khoáng ngầm tự nhiên hoặc đóng chai tinh khiết.',
      },
      {
        id: 'SET-17',
        setNumber: 17,
        name: 'Đồ uống không cồn khác',
        groupCode: 'BEVERAGE',
        examples: 'Nước ép chanh leo đóng lon, Nước dừa xiêm đóng chai, Nước gấc lên men không cồn...',
        description: 'Các loại nước giải khát thảo mộc đóng chai, nước hoa quả thanh trùng.',
      },
    ],
  },
  {
    code: 'HERBAL',
    name: 'Thảo dược (Dược liệu, thực phẩm chức năng, thuốc YHCT, mỹ phẩm thảo dược)',
    shortName: 'Thảo dược',
    description: 'Các sản phẩm dược liệu, chăm sóc sức khỏe và sắc đẹp từ thiên nhiên',
    sets: [
      {
        id: 'SET-18',
        setNumber: 18,
        name: 'Thực phẩm chức năng, thuốc dược liệu, thuốc y học cổ truyền',
        groupCode: 'HERBAL',
        examples: 'Cao cà gai leo, Viên nang sâm Ngọc Linh, Cao xạ đen, Trà hòa tan bổ phế...',
        description: 'Sản phẩm hỗ trợ điều trị, bồi bổ sức khỏe được kiểm nghiệm chỉ tiêu dược lý.',
      },
      {
        id: 'SET-19',
        setNumber: 19,
        name: 'Mỹ phẩm có thành phần từ thảo dược',
        groupCode: 'HERBAL',
        examples: 'Nước cất hoa hồng hữu cơ, Xà bông thảo dược nghệ mật ong, Dầu gội bồ kết cô đặc...',
        description: 'Mỹ phẩm dưỡng da, tóc, vệ sinh cá nhân chiết xuất thảo mộc.',
      },
      {
        id: 'SET-20',
        setNumber: 20,
        name: 'Tinh dầu và thảo dược khác',
        groupCode: 'HERBAL',
        examples: 'Tinh dầu tràm gió Huế, Tinh dầu sả chanh, Quế thanh sấy khô Trà Bồng...',
        description: 'Tinh dầu nguyên chất chưng cất từ thân, lá, vỏ cây dược liệu.',
      },
    ],
  },
  {
    code: 'HANDICRAFT',
    name: 'Thủ công mỹ nghệ (Mây tre đan, gốm sứ, dệt thêu, gỗ mỹ nghệ, vải may mặc)',
    shortName: 'Thủ công mỹ nghệ',
    description: 'Sản phẩm mang giá trị văn hóa, bản sắc và kỹ nghệ truyền thống',
    sets: [
      {
        id: 'SET-21',
        setNumber: 21,
        name: 'Thủ công mỹ nghệ',
        groupCode: 'HANDICRAFT',
        examples: 'Gốm Bát Tràng, Mây tre đan Phú Vinh, Đồ gỗ chạm khắc Đồng Kỵ, Nón lá sen...',
        description: 'Đồ lưu niệm, trang trí nội thất gia dụng chế tác thủ công tinh xảo.',
      },
      {
        id: 'SET-22',
        setNumber: 22,
        name: 'Vải, may mặc',
        groupCode: 'HANDICRAFT',
        examples: 'Lụa tơ tằm Vạn Phúc, Thổ cẩm dệt tay người Dao, Khăn rằn Nam Bộ...',
        description: 'Sợi, vải dệt, trang phục truyền thống và sản phẩm may mặc bản địa.',
      },
    ],
  },
  {
    code: 'FLORA_FAUNA',
    name: 'Sinh vật cảnh (Hoa, cây cảnh, động vật cảnh)',
    shortName: 'Sinh vật cảnh',
    description: 'Hoa cảnh, cây phong thủy và động vật nuôi làm cảnh',
    sets: [
      {
        id: 'SET-23',
        setNumber: 23,
        name: 'Hoa',
        groupCode: 'FLORA_FAUNA',
        examples: 'Hoa Lan Hồ Điệp Đà Lạt, Hoa Ly Vạn Thành, Hoa Hồng Pháp Sa Đéc...',
        description: 'Hoa cắt cành, hoa chậu trang trí công nghệ cao.',
      },
      {
        id: 'SET-24',
        setNumber: 24,
        name: 'Cây cảnh',
        groupCode: 'FLORA_FAUNA',
        examples: 'Cây Bonsai thế cổ, Cây tùng La Hán, Sen đá trang trí mini...',
        description: 'Cây kiểng uốn thế, cây cảnh lá, cây xanh trang trí đô thị/nhà ở.',
      },
      {
        id: 'SET-25',
        setNumber: 25,
        name: 'Động vật cảnh',
        groupCode: 'FLORA_FAUNA',
        examples: 'Cá Koi nhân giống nội địa, Cá Dĩa cảnh, Chim cảnh sinh sản...',
        description: 'Động vật thủy sinh, cá cảnh và chim thú nuôi làm cảnh hợp pháp.',
      },
    ],
  },
  {
    code: 'TOURISM',
    name: 'Dịch vụ du lịch cộng đồng, du lịch sinh thái và điểm du lịch',
    shortName: 'Dịch vụ du lịch',
    description: 'Du lịch trải nghiệm nông nghiệp, văn hóa làng nghề và sinh thái',
    sets: [
      {
        id: 'SET-26',
        setNumber: 26,
        name: 'Dịch vụ du lịch cộng đồng, du lịch sinh thái và điểm du lịch',
        groupCode: 'TOURISM',
        examples: 'Điểm du lịch trải nghiệm canh tác Nông nghiệp Công nghệ cao HTX Tân Tiến, Homestay Bản Lác...',
        description: 'Tour tham quan trang trại, homestay sinh thái, trải nghiệm làng nghề truyền thống.',
      },
    ],
  },
];

// Danh sách phẳng 26 bộ sản phẩm
export const ALL_26_OCOP_PRODUCT_SETS: OcopProductSet[] = OCOP_6_NHOM_NGANH_HANG.flatMap(
  (group) => group.sets
);

/**
 * Tìm nhóm ngành và bộ sản phẩm dựa trên tên category hoặc subCategory
 */
export function findOcopCategoryMeta(categoryName?: string, subCategoryName?: string) {
  let matchedGroup = OCOP_6_NHOM_NGANH_HANG.find(
    (g) =>
      g.name === categoryName ||
      g.shortName === categoryName ||
      categoryName?.startsWith(g.shortName)
  );

  let matchedSet = ALL_26_OCOP_PRODUCT_SETS.find(
    (s) =>
      s.name === subCategoryName ||
      s.id === subCategoryName ||
      (subCategoryName && s.name.includes(subCategoryName))
  );

  if (!matchedGroup && matchedSet) {
    matchedGroup = OCOP_6_NHOM_NGANH_HANG.find((g) => g.code === matchedSet?.groupCode);
  }

  return {
    group: matchedGroup,
    set: matchedSet,
    availableSets: matchedGroup ? matchedGroup.sets : ALL_26_OCOP_PRODUCT_SETS,
  };
}
