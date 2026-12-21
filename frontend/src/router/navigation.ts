import {
  LayoutDashboard,
  Building2,
  Users,
  Wallet,
  TrendingUp,
  Sprout,
  Calendar,
  BookOpen,
  Wheat,
  Package,
  Warehouse,
  Receipt,
  Award,
  FileCheck,
  ClipboardCheck,
  BarChart3,
  History,
  ShieldCheck,
  Coins,
  Settings,
  CheckSquare,
  Vote,
  Smartphone,
  FlaskConical,
} from 'lucide-react';

export interface NavItem {
  title: string;
  path: string;
  icon?: any;
  badge?: {
    text: string | number;
    color: 'green' | 'amber' | 'red' | 'blue';
  };
  roles?: string[];
  hidden?: boolean;
  isOutOfScope?: boolean;
}

/**
 * ============================================================================
 * QUY TẮC QUẢN LÝ PHẠM VI HỆ THỐNG HTX-OCOP (SCOPE BOUNDARY RULE)
 * ============================================================================
 * Căn cứ Quyết định 148/QĐ-TTg, QĐ 1489/QĐ-TTg và Luật HTX 2023:
 * 3 tính năng sau NẰM NGOÀI PHẠM VI CỐT LÕI của phần mềm HTX chuẩn bị hồ sơ OCOP:
 * 1. 'Đại hội & Biểu quyết' (/meetings): Quản trị nội bộ HTX sâu.
 * 2. 'Hội đồng thẩm định' (/ocop/evaluation): Thuộc thẩm quyền Cơ quan Nhà nước (UBND huyện/tỉnh).
 * 3. 'Quyết định & Cấp sao' (/ocop/decisions): Thuộc thẩm quyền ban hành của UBND huyện/tỉnh.
 *
 * MẶC ĐỊNH: BỊ ẨN KHỎI THANH ĐIỀU HƯỚNG (DEFAULT = HIDDEN).
 * 
 * NẾU CẦN HIỂN THỊ LẠI:
 * - Cách 1: Chạy Console trình duyệt: localStorage.setItem('htx_ocop_enable_out_of_scope_modules', 'true'); window.location.reload();
 * - Cách 2: Đổi giá trị mặc định của hàm isOutOfScopeModulesEnabled() dưới đây thành true.
 * ============================================================================
 */
export const isOutOfScopeModulesEnabled = (): boolean => {
  try {
    const override = localStorage.getItem('htx_ocop_enable_out_of_scope_modules');
    if (override !== null) {
      return override === 'true';
    }
  } catch {}
  return false; // Mặc định luôn ẩn theo mục tiêu chuẩn bị hồ sơ OCOP của HTX
};

export interface NavGroup {
  groupTitle: string;
  items: NavItem[];
}

export const navigationConfig: NavGroup[] = [
  {
    groupTitle: 'TỔNG QUAN',
    items: [
      {
        title: 'Bàn làm việc tổng quan',
        path: '/dashboard',
        icon: LayoutDashboard,
      },
    ],
  },
  {
    groupTitle: 'QUẢN TRỊ HTX',
    items: [
      {
        title: 'Hồ sơ pháp lý HTX',
        path: '/cooperative',
        icon: Building2,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_BOARD_MEMBER', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'AGRICULTURE_OFFICER', 'STOREKEEPER', 'HTX_STAFF', 'OCOP_PREPARER', 'AUDITOR'],
      },
      {
        title: 'Xã viên HTX',
        path: '/members',
        icon: Users,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'ACCOUNTANT', 'STOREKEEPER', 'AGRICULTURE_OFFICER', 'AUDITOR'],
      },
      {
        title: 'Đại hội & Biểu quyết',
        path: '/meetings',
        icon: Vote,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_BOARD_MEMBER', 'HTX_SUPERVISOR'],
        hidden: !isOutOfScopeModulesEnabled(),
        isOutOfScope: true,
      },
      {
        title: 'Sổ vốn điều lệ',
        path: '/capital',
        icon: Wallet,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT'],
      },
      {
        title: 'Phân phối thặng dư',
        path: '/profit-distribution',
        icon: TrendingUp,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'HTX_MEMBER'],
      },
    ],
  },
  {
    groupTitle: 'SẢN XUẤT NÔNG NGHIỆP',
    items: [
      {
        title: 'Vùng trồng & Thửa đất',
        path: '/agriculture/plots',
        icon: Sprout,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER', 'OCOP_PREPARER'],
      },
      {
        title: 'Kế hoạch Mùa vụ',
        path: '/agriculture/seasons',
        icon: Calendar,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER', 'OCOP_PREPARER'],
      },
      {
        title: 'Tác nghiệp ngoài đồng',
        path: '/agriculture/field-entry',
        icon: Smartphone,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER', 'HTX_MEMBER'],
      },
      {
        title: 'Hậu kiểm nhật ký & PHI',
        path: '/agriculture/logs',
        icon: BookOpen,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER'],
      },
      {
        title: 'Thu hoạch & Lô tem GS1',
        path: '/agriculture/harvests',
        icon: Wheat,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER', 'OCOP_PREPARER'],
      },
      {
        title: 'Kho Tri thức Thuốc BVTV',
        path: '/agriculture/agrochemical-catalog',
        icon: FlaskConical,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER'],
      },
    ],
  },
  {
    groupTitle: 'KHO VẬT TƯ & SẢN PHẨM',
    items: [
      {
        title: 'Vật tư & Nông cụ',
        path: '/inventory/materials',
        icon: Warehouse,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'STOREKEEPER', 'ACCOUNTANT', 'AGRICULTURE_OFFICER', 'AUDITOR'],
      },
      {
        title: 'Sản phẩm OCOP',
        path: '/inventory/products',
        icon: Package,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'STOREKEEPER', 'AGRICULTURE_OFFICER', 'HTX_STAFF', 'HTX_MEMBER', 'OCOP_PREPARER'],
      },
    ],
  },
  {
    groupTitle: 'HỒ SƠ & ĐÁNH GIÁ OCOP (QĐ 148)',
    items: [
      {
        title: 'Bộ Tiêu chí OCOP',
        path: '/ocop/criteria',
        icon: CheckSquare,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'AGRICULTURE_OFFICER', 'HTX_STAFF', 'HTX_MEMBER', 'OCOP_PREPARER', 'RECEIVING_REVIEWER', 'EVIDENCE_REVIEWER', 'EVALUATOR', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY', 'AUTHORITY', 'CRITERIA_ADMIN'],
      },
      {
        title: 'Hồ sơ & Tự đánh giá',
        path: '/ocop/dossiers',
        icon: Award,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'OCOP_PREPARER', 'RECEIVING_REVIEWER', 'EVIDENCE_REVIEWER', 'EVALUATOR', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY', 'AUTHORITY', 'AUDITOR'],
      },
      {
        title: 'Kho Minh chứng số',
        path: '/ocop/evidences',
        icon: FileCheck,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'OCOP_PREPARER', 'RECEIVING_REVIEWER', 'EVIDENCE_REVIEWER', 'EVALUATOR', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY'],
      },
      {
        title: 'Hội đồng thẩm định',
        path: '/ocop/evaluation',
        icon: ClipboardCheck,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'CHAIRMAN', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY', 'EVALUATOR'],
        hidden: !isOutOfScopeModulesEnabled(),
        isOutOfScope: true,
      },
      {
        title: 'Quyết định & Cấp sao',
        path: '/ocop/decisions',
        icon: ShieldCheck,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'CHAIRMAN', 'COUNCIL_CHAIR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY', 'EVALUATOR', 'AUTHORITY'],
        hidden: !isOutOfScopeModulesEnabled(),
        isOutOfScope: true,
      },
      {
        title: 'Báo cáo sẵn sàng OCOP',
        path: '/ocop/reports',
        icon: BarChart3,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'HTX_STAFF', 'OCOP_PREPARER', 'COUNCIL_CHAIR', 'COUNCIL_SECRETARY', 'AUTHORITY', 'AUDITOR'],
      },
    ],
  },
  {
    groupTitle: 'TÀI CHÍNH & HỆ THỐNG',
    items: [
      {
        title: 'Sổ quỹ & Quyết toán',
        path: '/finance',
        icon: Coins,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'AUDITOR'],
      },
      {
        title: 'Báo cáo tổng hợp',
        path: '/reports',
        icon: BarChart3,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'AGRICULTURE_OFFICER', 'HTX_STAFF', 'OCOP_PREPARER', 'COUNCIL_CHAIR', 'COUNCIL_SECRETARY', 'AUTHORITY', 'CRITERIA_ADMIN', 'AUDITOR', 'REPORT_VIEWER'],
      },
      {
        title: 'Nhật ký kiểm toán',
        path: '/audit',
        icon: History,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_SUPERVISOR', 'AUDITOR'],
      },
      {
        title: 'Cài đặt hệ thống',
        path: '/system/settings',
        icon: Settings,
        roles: ['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER'],
      },
    ],
  },
];

