import React, { useMemo } from 'react';
import { OcopDossier, EvidenceItem } from '../../../../services/ocopService';
import {
  buildCriteriaGroupsFromDossier,
  buildStarRulesFromVersion,
  calculateDynamicOcopScores,
} from '../../utils/dynamicCriteriaHelper';
import { formatGroupTitle } from '../../utils/groupTheme';
import { safePercent } from '../../utils/ocopScoring';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface BieuMau02PrintViewProps {
  dossier: OcopDossier;
  scores?: Record<string, number>;
  explanations?: Record<string, string>;
  evidences?: EvidenceItem[];
}

export const BieuMau02PrintView: React.FC<BieuMau02PrintViewProps> = ({
  dossier,
  scores = {},
  explanations = {},
  evidences = [],
}) => {
  const { activeCooperative } = useTenantContextStore();
  const currentDate = new Date();
  const day = currentDate.getDate().toString().padStart(2, '0');
  const month = (currentDate.getMonth() + 1).toString().padStart(2, '0');
  const year = currentDate.getFullYear();
  const provinceName = activeCooperative?.province || 'Tỉnh';

  const getExp = (code: string, _fallback?: string) =>
    explanations[code]?.trim() || 'Chưa có thuyết minh tự đánh giá cho chỉ tiêu này.';

  const criteriaGroups = useMemo(
    () => buildCriteriaGroupsFromDossier(dossier.criteriaVersionDetail),
    [dossier.criteriaVersionDetail]
  );

  const starRules = useMemo(
    () => buildStarRulesFromVersion(dossier.criteriaVersionDetail),
    [dossier.criteriaVersionDetail]
  );

  const dynamicCalc = useMemo(
    () => calculateDynamicOcopScores(criteriaGroups, scores, {}, starRules),
    [criteriaGroups, scores, starRules]
  );

  const legalBasisNote =
    (dossier.criteriaVersionDetail as any)?.source_reference?.legal_basis ||
    'Quyết định số 148/QĐ-TTg ngày 24/02/2023 và sửa đổi theo Quyết định số 1489/QĐ-TTg ngày 06/07/2025';

  const groupSummaries = dynamicCalc.groupSummaries;
  const totalScore = dynamicCalc.totalScore;
  const totalMaxScore = dynamicCalc.totalMaxScore;

  // Căn cứ tóm tắt của từng nhóm: lấy thuyết minh của chỉ tiêu đầu tiên trong nhóm có nội dung
  const getGroupBasis = (group?: (typeof criteriaGroups)[number]) => {
    const withText = group?.indicators.find((ind) => explanations[ind.code]?.trim());
    return getExp(withText?.code ?? group?.indicators[0]?.code ?? '');
  };

  // Verbatim 14 Evidence Requirements from Quyết định số 148/QĐ-TTg Phụ lục II Biểu số 02
  const standardEvidenceRequirements = [
    {
      tt: '1',
      name: 'Giấy đăng ký kinh doanh',
      req: 'Bản sao có công chứng, chứng minh hoạt động kinh doanh hợp pháp (đối với các đơn vị/cá nhân có đăng ký kinh doanh)',
      matchKeywords: ['đăng ký kinh doanh', 'dkkd', 'pháp lý', 'thành lập', 'giấy phép'],
      category: 'LEGAL',
    },
    {
      tt: '2',
      name: 'Giấy đủ điều kiện sản xuất',
      req: 'Bản sao có công chứng (đối với sản phẩm cần phải có giấy chứng nhận theo quy định hiện hành)',
      matchKeywords: ['đủ điều kiện', 'attp', 'an toàn thực phẩm', 'vietgap', 'vicb'],
      category: 'LEGAL',
    },
    {
      tt: '3',
      name: 'Nguồn gốc nguyên liệu, liên kết chuỗi',
      req: 'Bản sao tài liệu: Giấy xác nhận, hợp đồng, hóa đơn... chứng minh việc mua bán nguyên vật liệu, hợp đồng, thỏa thuận liên kết',
      matchKeywords: ['vùng trồng', 'mẫu 01-puc', 'puc', 'thửa đất', 'liên kết chuỗi', 'bao tiêu', 'thanh toán tiền nông sản', 'nông dân', 'hộ'],
      category: 'PROCESS',
    },
    {
      tt: '4',
      name: 'Công bố chất lượng sản phẩm',
      req: 'Bản sao tài liệu, chứng minh chất lượng sản phẩm được công bố',
      matchKeywords: ['công bố', 'tccs', 'tiêu chuẩn cơ sở'],
      category: 'QUALITY',
    },
    {
      tt: '5',
      name: 'Phiếu kết quả kiểm tra chỉ tiêu an toàn thực phẩm theo tiêu chuẩn công bố',
      req: 'Bản sao tài liệu, chứng minh đạt tiêu chuẩn vệ sinh an toàn thực phẩm',
      matchKeywords: ['kiểm nghiệm', 'quatest', 'pasteur', 'kcs', 'dư lượng', 'brix'],
      category: 'QUALITY',
    },
    {
      tt: '6',
      name: 'Mã số mã vạch, tem truy xuất nguồn gốc',
      req: 'Bản sao tài liệu, chứng minh mã, tem, sở hữu thương hiệu...',
      matchKeywords: ['mã vạch', 'gs1', 'truy xuất', 'qr', 'tem'],
      category: 'PROCESS',
    },
    {
      tt: '7',
      name: 'Sở hữu trí tuệ',
      req: 'Giấy chứng nhận đăng ký về sở hữu trí tuệ: nhãn hiệu, chỉ dẫn địa lý, nhãn hiệu tập thể, nhãn hiệu chứng nhận, kiểu dáng,...',
      matchKeywords: ['sở hữu trí tuệ', 'nhãn hiệu', 'shtt', 'chỉ dẫn địa lý', 'thương hiệu'],
      category: 'LEGAL',
    },
    {
      tt: '8',
      name: 'Bảo vệ môi trường',
      req: 'Bản sao hồ sơ, thủ tục về môi trường theo quy định; hình ảnh minh chứng về thực hiện giải pháp bảo vệ môi trường',
      matchKeywords: ['môi trường', 'bvmt', 'nước thải', 'chất thải', 'cam kết'],
      category: 'PROCESS',
    },
    {
      tt: '9',
      name: 'Hệ thống quản lý chất lượng tiên tiến, kiểm soát chất lượng',
      req: 'Bản sao tài liệu: chứng nhận Hệ thống quản lý chất lượng tiên tiến, chứng minh hệ thống quản lý đạt tiêu chuẩn',
      matchKeywords: ['vietgap', 'iso', 'haccp', 'globalgap', 'quản lý chất lượng'],
      category: 'QUALITY',
    },
    {
      tt: '10',
      name: 'Kế toán',
      req: 'Bản sao tài liệu, minh chứng hoạt động kế toán của cơ sở',
      matchKeywords: ['kế toán', 'báo cáo tài chính', 'sổ sách', 'vốn góp', 'doanh thu'],
      category: 'LEGAL',
    },
    {
      tt: '11',
      name: 'Phát triển thị trường, hoạt động quảng bá, xúc tiến thương mại',
      req: 'Bản sao tài liệu: Hợp đồng, cam kết, xác nhận về phân phối sản phẩm, xuất khẩu sản phẩm, hoạt động xúc tiến thương mại...',
      matchKeywords: ['thị trường', 'phân phối', 'siêu thị', 'xúc tiến', 'hợp đồng bán'],
      category: 'PROCESS',
    },
    {
      tt: '12',
      name: 'Câu chuyện về sản phẩm',
      req: 'Bản sao tờ rơi, hình ảnh, phim, ghi âm... minh chứng về câu chuyện của sản phẩm',
      matchKeywords: ['câu chuyện', 'story', 'thuyết minh', 'truyền thông', 'giới thiệu'],
      category: 'OTHER',
    },
    {
      tt: '13',
      name: 'Kế hoạch kiểm soát nội bộ',
      req: 'Bản sao kế hoạch kiểm soát nội bộ/Hồ sơ minh chứng về kế hoạch kiểm soát nội bộ',
      matchKeywords: ['kiểm soát nội bộ', 'phi', 'cách ly', 'kcs', 'nhật ký canh tác', 'giám sát'],
      category: 'PROCESS',
    },
    {
      tt: '14',
      name: 'Giải thưởng của sản phẩm, bình chọn của các tổ chức uy tín trong nước và quốc tế...',
      req: 'Bản sao tài liệu, minh chứng về các thành tích, giải thưởng, bình chọn...',
      matchKeywords: ['giải thưởng', 'thành tích', 'bình chọn', 'vinh danh', 'chứng nhận'],
      category: 'OTHER',
    },
  ];

  const activeEvidenceRequirements = useMemo(() => {
    const customSchema = (dossier.criteriaVersionDetail as any)?.evidence_checklist_schema;
    if (Array.isArray(customSchema) && customSchema.length > 0) {
      return customSchema.map((item: any, idx: number) => ({
        tt: String(item.stt ?? idx + 1),
        name: String(item.label || item.code || `Minh chứng ${idx + 1}`),
        req:
          String(item.requirement || '').trim() ||
          (String(item.mandatory_level || '').toUpperCase() === 'OPTIONAL'
            ? 'Tài liệu khuyến khích bổ sung theo bộ tiêu chí hiện hành'
            : 'Tài liệu minh chứng bắt buộc theo bộ tiêu chí phiên bản áp dụng'),
        matchKeywords: Array.isArray(item.keywords) && item.keywords.length > 0
          ? item.keywords.map((k: any) => String(k).toLowerCase())
          : [String(item.code || '').toLowerCase(), String(item.label || '').toLowerCase()].filter(Boolean),
        category: String(item.code || ''),
      }));
    }
    return standardEvidenceRequirements;
  }, [dossier.criteriaVersionDetail]);

  const evidenceRows = useMemo(() => {
    const usedIds = new Set<string>();

    return activeEvidenceRequirements.map((req: any) => {
      const matched = (evidences || []).find((ev) => {
        if (usedIds.has(ev.id)) return false;
        const titleLower = (ev.title || '').toLowerCase();
        const fileLower = (ev.fileName || '').toLowerCase();
        const keywordMatch = req.matchKeywords.some((kw: string) => kw && (titleLower.includes(kw) || fileLower.includes(kw)));
        const categoryMatch = ev.category === req.category;
        return keywordMatch || categoryMatch;
      });

      if (matched) {
        usedIds.add(matched.id);
        const hashStr = matched.fileHashSha256 || '';
        const shortHash = hashStr ? `${hashStr.substring(0, 8)}...${hashStr.substring(hashStr.length - 6)}` : 'Chưa băm SHA-256';
        return {
          tt: req.tt,
          name: req.name,
          req: req.req,
          file: matched.fileName || matched.title,
          hash: shortHash,
          fullHash: hashStr,
          isAttached: true,
        };
      }

      return {
        tt: req.tt,
        name: req.name,
        req: req.req,
        file: '(Đang bổ sung trong đợt thẩm định)',
        hash: '-',
        fullHash: '',
        isAttached: false,
      };
    });
  }, [evidences, activeEvidenceRequirements]);

  return (
    <div className="nd30-document nd30-a4-page text-[13pt] text-black">
      {/* Top Reference Note */}
      <div className="text-right text-[11pt] italic text-slate-700 mb-1">
        BIỂU SỐ 2: BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM
        <br />
        <span className="text-[10pt]">(Ban hành kèm theo {legalBasisNote})</span>
      </div>

      {/* 2-Column Administrative Header */}
      <table className="w-full border-none mb-3" style={{ borderCollapse: 'collapse' }}>
        <tbody>
          <tr>
            <td className="w-[45%] align-top text-center p-0">
              <p className="text-[12pt] font-bold uppercase tracking-tight">
                {dossier.subjectName || 'HỢP TÁC XÃ NÔNG NGHIỆP'}
              </p>
              <div className="w-28 border-b border-black mx-auto mt-1 mb-1"></div>
              <p className="text-[12pt] text-slate-800">
                Số: {dossier.code ? `${dossier.code}/BC-OCOP` : '......./BC-OCOP'}
              </p>
            </td>
            <td className="w-[55%] align-top text-center p-0">
              <p className="text-[12pt] font-bold uppercase tracking-tight">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </p>
              <p className="text-[13pt] font-bold tracking-normal">
                Độc lập - Tự do - Hạnh phúc
              </p>
              <div className="w-40 border-b border-black mx-auto mt-1 mb-2"></div>
              <p className="text-[13pt] italic">
                {provinceName}, ngày {day} tháng {month} năm {year}
              </p>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Title */}
      <div className="text-center my-4 space-y-1">
        <h2 className="text-[15pt] font-bold uppercase tracking-tight">
          BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM
        </h2>
        <p className="text-[12pt] italic text-slate-700">
          (Dành cho chủ thể có sản phẩm đăng ký)
        </p>
      </div>

      {/* ===================== PHẦN I ===================== */}
      <div className="space-y-2 mt-4 text-[13pt]">
        <div className="text-center font-bold uppercase text-[13pt]">
          <p>Phần I</p>
          <p>THÔNG TIN CHUNG</p>
        </div>

        <div className="space-y-1.5 pl-2 leading-relaxed">
          <p>
            1. Tên chủ thể: <strong>{dossier.subjectName}</strong>
          </p>
          <p>
            2. Loại hình tổ chức: <strong>Hợp tác xã nông nghiệp</strong>
          </p>
          <p>
            3. Địa chỉ: {dossier.address}
          </p>
          <p>
            4. Điện thoại: {dossier.phone}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Email: {dossier.email}
          </p>
          <div>
            <p>5. Tên người đại diện pháp luật:</p>
            <div className="pl-6 space-y-0.5">
              <p>- Họ tên: <strong>{dossier.representative || 'Người đại diện theo pháp luật'}</strong></p>
              <p>- Giới tính: Nam;&nbsp;&nbsp;&nbsp;&nbsp;Dân tộc: Kinh</p>
              <p>- Địa chỉ thường trú: {dossier.address}</p>
            </div>
          </div>
          <p>
            6. Ngày thành lập/đăng ký kinh doanh: {dossier.establishedDate || 'Chưa cập nhật'};&nbsp;&nbsp;&nbsp;&nbsp;Số giấy đăng ký: {dossier.cooperativeCode || activeCooperative?.cooperative_code || 'Chưa cập nhật'} do Cơ quan Đăng ký kinh doanh cấp.
          </p>
          <div>
            <p>7. Tên sản phẩm/dịch vụ, mô tả về quy cách sản phẩm, tiêu chuẩn:</p>
            <p className="pl-6 text-justify">
              <strong>{dossier.productName}</strong>. {dossier.productCategory ? `Sản phẩm thuộc phân nhóm ${dossier.productCategory}.` : ''} Sản phẩm nông nghiệp chất lượng cao được sản xuất theo quy trình kiểm soát an toàn thực phẩm VietGAP (TCVN 11892-1:2017), đóng gói bao bì quy chuẩn có gắn mã số mã vạch và tem QR code truy xuất nguồn gốc chuẩn GS1 (TCVN 12850:2019).
            </p>
            <p className="pl-6 italic text-[12pt] mt-1">Đánh dấu (x) vào mục tương ứng (theo minh chứng đính kèm):</p>
            <div className="pl-8 space-y-1 text-[12.5pt] mt-0.5">
              {(() => {
                const hasEvMatch = (keywords: string[]) =>
                  evidences.some((ev) => {
                    const text = `${ev.title || ''} ${ev.category || ''} ${ev.criterionCode || ''} ${ev.fileName || ''}`.toLowerCase();
                    return keywords.some((kw) => text.includes(kw));
                  });
                const renderBox = (checked: boolean) => (
                  <span className="inline-block w-3.5 h-3.5 border border-black text-center text-[9pt] leading-3.5 font-bold mr-1">
                    {checked ? 'X' : '\u00A0'}
                  </span>
                );
                return (
                  <>
                    <p>
                      a) Giấy đăng ký kinh doanh: {renderBox(hasEvMatch(['đăng ký kinh doanh', 'dkkd', 'giấy phép', 'thành lập']))}
                    </p>
                    <p>
                      b) Đã công bố chất lượng cơ sở: {renderBox(hasEvMatch(['công bố', 'tccs', 'tiêu chuẩn cơ sở']))}
                    </p>
                    <div>
                      <p>c) Đã có các điều kiện sản xuất theo quy định:</p>
                      <div className="pl-6 space-y-0.5">
                        <p>
                          - Giấy đủ điều kiện vệ sinh an toàn thực phẩm theo quy định của pháp luật cho sản xuất sản phẩm:{' '}
                          {renderBox(hasEvMatch(['an toàn thực phẩm', 'attp', 'đủ điều kiện', 'kiểm nghiệm']))}
                        </p>
                        <p>
                          - Giấy chứng nhận đủ điều kiện sản xuất bắt buộc theo quy định cho sản phẩm (VietGAP / GlobalGAP / HACCP):{' '}
                          {renderBox(hasEvMatch(['vietgap', 'globalgap', 'haccp', 'iso']))}
                        </p>
                      </div>
                    </div>
                    <div>
                      <p>d) Đã có đăng ký sở hữu trí tuệ:</p>
                      <div className="pl-6 space-y-0.5">
                        <p>
                          - Giấy chứng nhận đăng ký nhãn hiệu:{' '}
                          {renderBox(hasEvMatch(['nhãn hiệu', 'sở hữu trí tuệ', 'shtt']))}
                        </p>
                        <p>
                          - Giấy chứng nhận quyền sử dụng chỉ dẫn địa lý, nhãn hiệu tập thể, nhãn hiệu chứng nhận:{' '}
                          {renderBox(hasEvMatch(['chỉ dẫn địa lý', 'nhãn hiệu tập thể', 'nhãn hiệu chứng nhận']))}
                        </p>
                        <p>
                          - Giấy chứng nhận đăng ký kiểu dáng công nghiệp:{' '}
                          {renderBox(hasEvMatch(['kiểu dáng công nghiệp']))}
                        </p>
                        <p>
                          - Khác (Mã số mã vạch GS1 Việt Nam):{' '}
                          {renderBox(hasEvMatch(['gs1', 'mã vạch', 'truy xuất', 'qr']))}
                        </p>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          <div>
            <p>8. Lịch sử hình thành của chủ thể (nêu các giai đoạn hình thành và phát triển):</p>
            <p className="pl-6 text-justify">
              {dossier.subjectName} được thành lập và hoạt động theo quy định của Luật Hợp tác xã số 17/2023/QH15, chú trọng xây dựng chuỗi liên kết bền vững với các hộ thành viên nông dân, phát huy tối đa lợi thế đất đai, khí hậu và kinh nghiệm canh tác bản địa để tạo ra nông sản đặc trưng chất lượng cao.
            </p>
          </div>

          <div>
            <p>9. Cơ cấu tổ chức của chủ thể:</p>
            <p className="pl-6 text-justify">
              Hội đồng quản trị và Ban Kiểm soát hoạt động theo Điều lệ Hợp tác xã; các bộ phận chuyên môn trực thuộc gồm: Kế toán - Tài chính, Kỹ thuật nông nghiệp VietGAP, Thu hoạch - Kiểm soát chất lượng (KCS) và Kinh doanh phát triển thị trường OCOP.
            </p>
          </div>
        </div>
      </div>

      {/* ===================== PHẦN II ===================== */}
      <div className="nd30-page-break space-y-2 text-[13pt]">
        <div className="text-center font-bold uppercase text-[13pt]">
          <p>Phần II</p>
          <p>KẾT QUẢ THỰC HIỆN PHƯƠNG ÁN SẢN XUẤT KINH DOANH</p>
        </div>

        <p className="italic text-[12pt] text-justify text-slate-800">
          Nội dung yêu cầu: Đánh giá kết quả triển khai phương án sản xuất, kinh doanh của chủ thể theo Phương án sản xuất, kinh doanh khi đăng ký tham gia Chương trình OCOP.
        </p>

        <div className="space-y-2 pl-2 text-justify leading-relaxed">
          <p>
            <strong>- Tổ chức vùng nguyên liệu, công nghệ sản xuất, sơ chế, chế biến, đóng gói sản phẩm của chủ thể:</strong>{' '}
            {dossier.rawMaterialInfo?.location_text ? (
              <>
                Vùng nguyên liệu: <strong>{dossier.rawMaterialInfo.location_text}</strong>
                {dossier.rawMaterialInfo.area_ha ? ` (Quy mô: ${dossier.rawMaterialInfo.area_ha}` : ''}
                {dossier.rawMaterialInfo.annual_yield ? `${dossier.rawMaterialInfo.area_ha ? ', ' : ' ('}Sản lượng: ${dossier.rawMaterialInfo.annual_yield}` : ''}
                {(dossier.rawMaterialInfo.area_ha || dossier.rawMaterialInfo.annual_yield) ? '). ' : '. '}
              </>
            ) : (
              'Vùng nguyên liệu tập trung được cấp mã số vùng trồng (PUC), '
            )}
            100% diện tích canh tác tuân thủ quy trình an toàn sinh học và kiểm soát thời gian cách ly thuốc BVTV (PHI) nghiêm ngặt. Hệ thống thu hoạch, sơ chế và đóng gói đáp ứng tiêu chuẩn an toàn thực phẩm.
          </p>
          <p>
            <strong>- Sự thay đổi về chất lượng sản phẩm:</strong> Chất lượng đồng đều, tiêu chuẩn cơ sở TCCS, kiểm nghiệm an toàn thực phẩm và dinh dưỡng định kỳ. Bao bì tem nhãn đầy đủ thông tin, dán tem QR Code GS1 truy xuất nguồn gốc minh bạch.
          </p>
          <p>
            <strong>- Thị trường phân phối sản phẩm:</strong> Ký kết hợp đồng bao tiêu và cung ứng cho hệ thống đối tác phân phối, siêu thị và chuỗi bán lẻ nông sản an toàn.
          </p>
          <p>
            <strong>- Kết quả sản xuất, kinh doanh:</strong> Tạo việc làm và thu nhập ổn định cho các thành viên và lao động tại cơ sở, chấp hành đầy đủ nghĩa vụ thuế và tích cực đóng góp xây dựng nông thôn mới.
          </p>
        </div>
      </div>

      {/* ===================== PHẦN III ===================== */}
      <div className="space-y-3 mt-4 text-[13pt]">
        <div className="text-center font-bold uppercase text-[13pt]">
          <p>Phần III</p>
          <p>ĐÁNH GIÁ KẾT QUẢ THỰC HIỆN THEO BỘ TIÊU CHÍ SẢN PHẨM OCOP</p>
        </div>

        <div className="space-y-1 pl-2 text-justify">
          <p>- Căn cứ vào Bộ tiêu chí đánh giá, phân hạng sản phẩm OCOP tương ứng với sản phẩm đăng ký, chủ thể tự đánh giá về kết quả (điểm số) có thể đạt theo thứ tự từng tiêu chí.</p>
          <p>- Mô tả, chứng minh về kết quả tương ứng (mô tả, tài liệu minh chứng cho nội dung mô tả).</p>
        </div>

        {/* 3-Part Summary Score Table */}
        <table className="w-full border-collapse border border-black text-[12pt] my-2">
          <thead style={{ display: 'table-header-group' }}>
            <tr className="bg-slate-50 font-bold break-inside-avoid">
              <th className="border border-black p-1.5 text-center">Phần / Nhóm Tiêu chí</th>
              <th className="border border-black p-1.5 text-center w-24">Điểm Tối Đa</th>
              <th className="border border-black p-1.5 text-center w-28">Điểm Tự Chấm</th>
              <th className="border border-black p-1.5 text-center w-24">Tỷ Lệ (%)</th>
              <th className="border border-black p-1.5 text-center">Căn cứ tóm tắt minh chứng</th>
            </tr>
          </thead>
          <tbody>
            {groupSummaries.map((g, idx) => (
              <tr key={g.code} className="break-inside-avoid">
                <td className="border border-black p-1.5 font-bold break-words whitespace-normal">
                  {formatGroupTitle(g)}
                </td>
                <td className="border border-black p-1.5 text-center">{g.max.toFixed(1)}</td>
                <td className="border border-black p-1.5 text-center font-bold">{g.actual.toFixed(1)}</td>
                <td className="border border-black p-1.5 text-center">{g.percent.toFixed(1)}%</td>
                <td className="border border-black p-1.5 text-[11pt] break-words whitespace-normal">
                  {getGroupBasis(criteriaGroups[idx])}
                </td>
              </tr>
            ))}
            <tr className="bg-slate-50 font-bold break-inside-avoid">
              <td className="border border-black p-1.5 uppercase text-center">TỔNG ĐIỂM TỰ ĐÁNH GIÁ</td>
              <td className="border border-black p-1.5 text-center">{totalMaxScore.toFixed(1)}</td>
              <td className="border border-black p-1.5 text-center text-[13pt] font-black">{totalScore.toFixed(1)}</td>
              <td className="border border-black p-1.5 text-center">{safePercent(totalScore, totalMaxScore).toFixed(1)}%</td>
              <td className="border border-black p-1.5 text-center font-bold break-words whitespace-normal">
                ĐỀ NGHỊ PHÂN HẠNG {dossier.targetStar || 4} SAO OCOP
              </td>
            </tr>
          </tbody>
        </table>

        {/* Bảng chi tiết chỉ tiêu động theo đúng phiên bản tiêu chí của hồ sơ */}
        <table className="w-full border-collapse border border-black text-[11pt] mt-3">
          <thead style={{ display: 'table-header-group' }}>
            <tr className="bg-slate-50 font-bold break-inside-avoid">
              <th className="border border-black p-1 text-center w-10">STT</th>
              <th className="border border-black p-1 text-center w-28">Mã chỉ tiêu</th>
              <th className="border border-black p-1">Nội dung chỉ tiêu</th>
              <th className="border border-black p-1 text-center w-20">Điểm tối đa</th>
              <th className="border border-black p-1 text-center w-20">Điểm tự chấm</th>
              <th className="border border-black p-1">Căn cứ minh chứng</th>
            </tr>
          </thead>
          <tbody>
            {criteriaGroups.flatMap((g) => g.indicators).map((ind, idx) => (
              <tr key={ind.code} className="break-inside-avoid">
                <td className="border border-black p-1 text-center">{idx + 1}</td>
                <td className="border border-black p-1 font-bold break-words whitespace-normal">
                  {ind.code}
                  {ind.isMandatory ? ' (*)' : ''}
                </td>
                <td className="border border-black p-1 break-words whitespace-normal">{ind.name}</td>
                <td className="border border-black p-1 text-center">{Number(ind.maxScore ?? 0).toFixed(1)}</td>
                <td className="border border-black p-1 text-center font-bold">
                  {Number(scores[ind.code] ?? 0).toFixed(1)}
                </td>
                <td className="border border-black p-1 text-[10.5pt] break-words whitespace-normal">
                  {getExp(ind.code)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Verbatim 14 Evidence Table from docx */}
        <div className="pt-2">
          <p className="font-bold text-[12.5pt] mb-1">
            - Tài liệu minh chứng kèm theo vào phụ lục của Báo cáo, tham khảo hướng dẫn theo bảng dưới đây:
          </p>
          <table className="w-full border-collapse border border-black text-[11pt]">
            <thead>
              <tr className="bg-slate-50 font-bold">
                <th className="border border-black p-1 text-center w-10">TT</th>
                <th className="border border-black p-1 text-center w-48">Nội dung</th>
                <th className="border border-black p-1 text-center">Yêu cầu ({dossier.criteriaVersionDetail?.version_code || 'QĐ 148/QĐ-TTg'})</th>
                <th className="border border-black p-1 text-center w-40">Tập tin số hóa & Mã SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {evidenceRows.map((r) => (
                <tr key={r.tt}>
                  <td className="border border-black p-1 text-center font-bold">{r.tt}</td>
                  <td className="border border-black p-1 font-bold">{r.name}</td>
                  <td className="border border-black p-1 text-slate-800">{r.req}</td>
                  <td className="border border-black p-1 text-[10pt]">
                    <span className="font-bold text-slate-900 break-words">{r.file}</span>
                    <br />
                    <span className="text-[8.5pt] font-mono text-slate-700 break-all whitespace-normal">
                      [{r.fullHash || (r.isAttached ? 'Chưa băm SHA-256' : '-')}]
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===================== PHẦN IV ===================== */}
      <div className="nd30-page-break space-y-2 text-[13pt]">
        <div className="text-center font-bold uppercase text-[13pt]">
          <p>Phần IV</p>
          <p>KẾ HOẠCH SẢN XUẤT, KINH DOANH</p>
        </div>

        <p className="italic text-[12pt] text-slate-700">
          Trình bày những định hướng, kế hoạch của chủ sở hữu trong thời gian tới về phát triển sản phẩm, tổ chức sản xuất, thị trường:
        </p>

        <div className="space-y-1.5 pl-2 text-justify leading-relaxed">
          <p>
            1. <strong>Định hướng phát triển sản phẩm:</strong> Tiếp tục nâng cao chất lượng sản phẩm <strong>{dossier.productName}</strong>, chuẩn hóa quy trình sơ chế đóng gói và đa dạng hóa các dòng sản phẩm nhằm gia tăng giá trị thương hiệu OCOP.
          </p>
          <p>
            2. <strong>Kế hoạch tổ chức sản xuất:</strong> Mở rộng thêm diện tích canh tác liên kết với các hộ thành viên nông dân, từng bước chuyển đổi nâng cấp theo tiêu chuẩn nông nghiệp tốt VietGAP/GlobalGAP; đầu tư nâng cấp kho bảo quản lạnh nông sản.
          </p>
          <p>
            3. <strong>Phát triển thị trường:</strong> Duy trì và mở rộng thị phần tại chuỗi siêu thị, cửa hàng nông sản sạch và sàn thương mại điện tử; hoàn thiện hồ sơ mã số vùng trồng (PUC) và tem nhãn chuẩn GS1, phấn đấu đạt phân hạng <strong>{Math.min(5, (dossier.targetStar || 4) + 1)} SAO OCOP</strong> trong chu kỳ đánh giá tiếp theo.
          </p>
        </div>

        {/* Signature */}
        <table className="w-full border-none mt-8" style={{ borderCollapse: 'collapse' }}>
          <tbody>
            <tr>
              <td className="w-1/2"></td>
              <td className="w-1/2 align-top text-center p-0">
                <p className="italic text-[13pt]">
                  {provinceName}, ngày {day} tháng {month} năm {year}
                </p>
                <p className="font-bold text-[13pt] uppercase mt-1">
                  ĐẠI DIỆN THEO PHÁP LUẬT CỦA CƠ SỞ
                </p>
                <p className="italic text-[12pt]">
                  (Ký, họ tên, đóng dấu)
                </p>
                <div className="h-20 flex items-center justify-center">
                  
                </div>
                <p className="font-bold text-[13pt] uppercase text-black">
                  {dossier.representative || 'NGƯỜI ĐẠI DIỆN THEO PHÁP LUẬT'}
                </p>
                <p className="text-[11.5pt] text-slate-700">Giám đốc Hợp tác xã</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
