import type { FarmingLog, PrecheckCriterion } from '@/types/agriculture';

export type CorrectionSectionKey = 'date' | 'material' | 'gps' | 'photo';

export interface FarmerIssueGuide {
  code: string;
  section: CorrectionSectionKey;
  severity: 'FAIL' | 'WARN';
  emoji: string;
  shortChip: string;
  title: string;
  instruction: string;
  jumpLabel: string;
  farmerCanFix: boolean;
}

const SECTION_LABELS: Record<CorrectionSectionKey, string> = {
  date: 'Ngày làm',
  material: 'Thuốc / Vật tư',
  gps: 'Vị trí GPS',
  photo: 'Ảnh chụp',
};

export function getCorrectionSectionLabel(section: CorrectionSectionKey): string {
  return SECTION_LABELS[section];
}

function mapCheckToGuide(chk: PrecheckCriterion): FarmerIssueGuide | null {
  if (chk.status !== 'FAIL' && chk.status !== 'WARN') return null;
  if (chk.is_policy_gate || chk.code === 'policy_spraying_review') return null;

  const severity: 'FAIL' | 'WARN' = chk.status === 'FAIL' ? 'FAIL' : 'WARN';
  const detail = String(chk.detail || '').toLowerCase();

  switch (chk.code) {
    case 'photo_evidence': {
      const isMissing = detail.includes('thiếu ảnh') || chk.metrics?.type === 'photo_missing';
      const isDuplicate = detail.includes('trùng') || detail.includes('tương đồng') || chk.metrics?.type === 'photo_duplicate';
      return {
        code: chk.code,
        section: 'photo',
        severity,
        emoji: '📷',
        shortChip: isMissing ? 'Thiếu ảnh' : isDuplicate ? 'Ảnh bị trùng' : 'Ảnh chưa đạt',
        title: isMissing
          ? 'Chưa có ảnh chụp tại vườn'
          : isDuplicate
          ? 'Ảnh đang giống với phiếu khác'
          : 'Ngày chụp trên ảnh chưa khớp ngày làm',
        instruction: isMissing
          ? 'Bấm "Chụp / Thêm ảnh mới" để bổ sung ảnh thực tế ngoài vườn (hoặc ảnh bao bì thuốc).'
          : isDuplicate
          ? 'Xóa ảnh cũ đang dùng lại rồi chụp một tấm ảnh mới ngay tại vườn để xác nhận.'
          : 'Kiểm tra lại ngày làm việc hoặc chụp lại ảnh mới đúng với lần chăm sóc này.',
        jumpLabel: 'Đi tới chỗ Ảnh',
        farmerCanFix: true,
      };
    }

    case 'gps_boundary': {
      const isMissing = Boolean(chk.metrics?.missing_coords) || detail.includes('thiếu tọa độ');
      return {
        code: chk.code,
        section: 'gps',
        severity,
        emoji: '📍',
        shortChip: isMissing ? 'Thiếu GPS' : 'Sai vị trí GPS',
        title: isMissing ? 'Chưa có vị trí GPS tại ruộng' : 'Vị trí GPS đang lệch khỏi thửa đất',
        instruction:
          'Bấm "Lấy lại tọa độ GPS" khi đứng ở ruộng, hoặc bấm "Dùng GPS thửa" nếu ghi lại ở nhà / sóng yếu.',
        jumpLabel: 'Đi tới chỗ GPS',
        farmerCanFix: true,
      };
    }

    case 'dosage_sanity': {
      const isUnder = detail.includes('dưới liều') || detail.includes('tối thiểu');
      return {
        code: chk.code,
        section: 'material',
        severity,
        emoji: '⚖️',
        shortChip: isUnder ? 'Liều hơi ít' : 'Liều quá cao',
        title: isUnder ? 'Lượng thuốc / phân đang ít hơn thường lệ' : 'Lượng thuốc / phân vượt mức khuyến cáo',
        instruction:
          'Kiểm tra lại con số đã gõ và đơn vị (g/kg hay ml/Lít) — hay bị gõ nhầm thêm số 0 hoặc nhầm đơn vị.',
        jumpLabel: 'Đi tới Thuốc / Vật tư',
        farmerCanFix: true,
      };
    }

    case 'stock_quota_reconciliation': {
      const missingSlip = detail.includes('chưa ghi nhận phiếu xuất kho');
      if (missingSlip) {
        return {
          code: chk.code,
          section: 'material',
          severity,
          emoji: '📦',
          shortChip: 'Chờ kho lập phiếu',
          title: 'Kho HTX chưa ghi phiếu xuất cho vật tư này',
          instruction:
            'Việc này cần Thủ kho / Cán bộ HTX lập phiếu xuất kho bổ sung. Nếu thuốc do bà con tự mua ngoài thì đánh dấu "Mua ngoài", còn nếu lấy từ kho HTX thì KHÔNG đổi thành mua ngoài.',
          jumpLabel: 'Xem lại Thuốc / Vật tư',
          farmerCanFix: false,
        };
      }
      return {
        code: chk.code,
        section: 'material',
        severity,
        emoji: '⚖️',
        shortChip: 'Vượt lượng đã lấy',
        title: 'Tổng lượng ghi dùng đang nhiều hơn lượng đã lấy ở kho HTX',
        instruction:
          'Kiểm tra xem có gõ nhầm số lượng / đơn vị (vd: 260g gõ nhầm 2.600g) hay không. Nếu lấy thêm ở kho thì báo Thủ kho lập phiếu xuất bổ sung.',
        jumpLabel: 'Đi tới Thuốc / Vật tư',
        farmerCanFix: true,
      };
    }

    case 'material_identity':
      return {
        code: chk.code,
        section: 'material',
        severity,
        emoji: '🏷️',
        shortChip: 'Cần rõ nhãn thuốc',
        title: 'Thuốc / vật tư mua ngoài cần rõ thông tin',
        instruction: 'Ghi đúng tên thuốc trên bao bì và bổ sung ảnh chụp rõ mặt trước/sau nhãn thuốc.',
        jumpLabel: 'Đi tới Thuốc / Vật tư',
        farmerCanFix: true,
      };

    case 'banned_and_compatibility':
      return {
        code: chk.code,
        section: 'material',
        severity,
        emoji: '⚠️',
        shortChip: 'Thuốc không hợp nhau',
        title: 'Các loại thuốc pha chung có thể gây xung đột / bị hạn chế',
        instruction: 'Nên tách thành 2 lần phun riêng biệt hoặc bỏ bớt loại thuốc gây xung đột theo hướng dẫn của Kỹ sư.',
        jumpLabel: 'Đi tới Thuốc / Vật tư',
        farmerCanFix: true,
      };

    case 'timestamp_grace': {
      const isOffline = Boolean(chk.metrics?.is_offline_delayed_sync) || detail.includes('mất sóng');
      return {
        code: chk.code,
        section: 'date',
        severity,
        emoji: '📅',
        shortChip: isOffline ? 'Gửi trễ do mất sóng' : 'Ghi trễ hạn',
        title: isOffline ? 'Phiếu gửi lên muộn do mất mạng' : 'Ngày làm đang cách ngày gửi quá xa',
        instruction: isOffline
          ? 'Chỉ cần ghi ngắn lý do mất sóng ở ô giải trình phía dưới rồi gửi lại.'
          : 'Nếu chọn nhầm ngày làm thì sửa lại đúng ngày; nếu đúng ngày làm thật thì ghi rõ lý do nộp muộn ở ô giải trình.',
        jumpLabel: 'Đi tới Ngày làm',
        farmerCanFix: true,
      };
    }

    case 'phi_and_harvest_conflict':
      return {
        code: chk.code,
        section: 'date',
        severity,
        emoji: '⏳',
        shortChip: 'Sát ngày thu hoạch',
        title: 'Thời gian cách ly thuốc đang chạm lịch thu hoạch',
        instruction: 'Kiểm tra lại ngày phun và số ngày cách ly in trên nhãn thuốc; trao đổi lại với Kỹ sư nếu cần lùi ngày hái.',
        jumpLabel: 'Đi tới Ngày làm',
        farmerCanFix: true,
      };

    default:
      return null;
  }
}

function fallbackGuidesFromReason(reason?: string | null): FarmerIssueGuide[] {
  const txt = String(reason || '').toLowerCase();
  if (!txt) return [];
  const guides: FarmerIssueGuide[] = [];

  if (/(ảnh|chụp|mờ|trùng|bao bì)/.test(txt)) {
    guides.push({
      code: 'reason_photo',
      section: 'photo',
      severity: 'FAIL',
      emoji: '📷',
      shortChip: 'Cần sửa ảnh',
      title: 'Kỹ sư yêu cầu kiểm tra lại ảnh chụp',
      instruction: 'Xóa ảnh bị mờ/trùng và chụp lại ảnh mới rõ nét tại vườn.',
      jumpLabel: 'Đi tới chỗ Ảnh',
      farmerCanFix: true,
    });
  }
  if (/(gps|tọa độ|vị trí|ranh giới|mép thửa)/.test(txt)) {
    guides.push({
      code: 'reason_gps',
      section: 'gps',
      severity: 'FAIL',
      emoji: '📍',
      shortChip: 'Cần sửa GPS',
      title: 'Kỹ sư yêu cầu xác nhận lại vị trí GPS',
      instruction: 'Bấm "Lấy lại tọa độ GPS" tại ruộng hoặc chọn "Dùng GPS thửa".',
      jumpLabel: 'Đi tới chỗ GPS',
      farmerCanFix: true,
    });
  }
  if (/(liều|đơn vị|số lượng|thuốc|vật tư|phân|xuất kho|pha)/.test(txt)) {
    guides.push({
      code: 'reason_material',
      section: 'material',
      severity: 'FAIL',
      emoji: '⚖️',
      shortChip: 'Cần sửa thuốc/số lượng',
      title: 'Kỹ sư yêu cầu kiểm tra lại thuốc / số lượng',
      instruction: 'Đối chiếu lại tên thuốc, con số và đơn vị (g/kg/ml/Lít) rồi cập nhật lại cho đúng.',
      jumpLabel: 'Đi tới Thuốc / Vật tư',
      farmerCanFix: true,
    });
  }
  if (/(ngày|trễ|cách ly|phi|thu hoạch)/.test(txt)) {
    guides.push({
      code: 'reason_date',
      section: 'date',
      severity: 'WARN',
      emoji: '📅',
      shortChip: 'Cần xem ngày làm',
      title: 'Kỹ sư yêu cầu kiểm tra lại ngày thực hiện',
      instruction: 'Chọn lại đúng ngày làm thực tế hoặc ghi rõ lý do nộp muộn ở ô giải trình.',
      jumpLabel: 'Đi tới Ngày làm',
      farmerCanFix: true,
    });
  }

  return guides;
}

/**
 * Translates technical precheck flags (or fallback rejection text) into plain-language
 * farmer instructions mapped to the exact editable section of CorrectRejectedLogModal.
 */
export function buildFarmerIssueGuides(log: FarmingLog): FarmerIssueGuide[] {
  const checks = log.precheck_results?.checks || [];
  const mapped: FarmerIssueGuide[] = [];
  const seenSections = new Set<string>();

  for (const chk of checks) {
    const g = mapCheckToGuide(chk);
    if (g) {
      mapped.push(g);
      seenSections.add(g.section);
    }
  }

  // Merge any extra cues explicitly mentioned in the engineer's rejection reason
  const fromReason = fallbackGuidesFromReason(log.rejection_reason);
  for (const fg of fromReason) {
    if (!seenSections.has(fg.section)) {
      mapped.push(fg);
      seenSections.add(fg.section);
    }
  }

  return mapped.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'FAIL' ? -1 : 1));
}

export function groupGuidesBySection(
  guides: FarmerIssueGuide[]
): Record<CorrectionSectionKey, FarmerIssueGuide[]> {
  return {
    date: guides.filter((g) => g.section === 'date'),
    material: guides.filter((g) => g.section === 'material'),
    gps: guides.filter((g) => g.section === 'gps'),
    photo: guides.filter((g) => g.section === 'photo'),
  };
}
