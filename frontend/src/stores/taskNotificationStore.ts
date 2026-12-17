import { useState, useEffect } from 'react';
import { tokenStorage } from '@/services/tokenStorage';
import { isOutOfScopeModulesEnabled } from '@/router/navigation';
import { getVietnamDateString } from '@/utils/formatters';

export type TaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO';
export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SNOOZED';
export type TaskCategory = 'FINANCE' | 'MEMBER' | 'INVENTORY' | 'OCOP' | 'AGRICULTURE';

export type TaskActionType =
  | 'REFUND_CAPITAL'
  | 'APPROVE_MEMBER'
  | 'RESTOCK_INVENTORY'
  | 'APPROVE_STOCK_ISSUE'
  | 'APPROVE_STOCK_RECEIPT'
  | 'DISPATCH_BIOLOGICAL'
  | 'UPLOAD_EVIDENCE'
  | 'VIEW_PLOT_QUARANTINE'
  | 'SCHEDULE_HARVEST'
  | 'RENEW_OCOP'
  | 'COLLECT_DEBT'
  | 'VIEW_MEETING'
  | 'SUBMIT_OCOP'
  | 'REVIEW_FARMING_LOG';

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  category: TaskCategory;
  categoryLabel: string;
  priority: TaskPriority;
  priorityLabel: string;
  status: TaskStatus;
  dueLabel: string;
  isOverdue?: boolean;
  timeAgo: string;
  link: string;
  actionType: TaskActionType;
  actionLabel: string;
  quickAction?: boolean;
  meta?: {
    memberName?: string;
    memberCode?: string;
    amount?: number;
    materialName?: string;
    materialCode?: string;
    dossierCode?: string;
    dossierName?: string;
    expiryDate?: string;
    plotCode?: string;
    plotName?: string;
    areaM2?: number;
    quarantineUntil?: string;
    quarantineReason?: string;
    daysRemaining?: number;
    debtorName?: string;
    partnerName?: string;
    debtCode?: string;
    dueDate?: string;
    overdueDays?: number;
    meetingTitle?: string;
    meetingDate?: string;
    location?: string;
    productName?: string;
    productCode?: string;
    ocopStars?: number;
    currentStock?: number;
    reorderThreshold?: number;
    unit?: string;
  };
  completedAt?: string;
  resolutionNote?: string;
}

const STORAGE_KEY = 'htx_ocop_actionable_tasks';
const EVENT_NAME = 'htx_tasks_updated';

export const DEFAULT_TASKS: TaskItem[] = [];

export interface TaskDerivationContext {
  pendingMembers?: any[];
  lowStockMaterials?: any[];
  pendingOcopApplications?: any[];
  pendingStockIssues?: any[];
  pendingStockReceipts?: any[];
  pendingFarmingLogs?: any[];
  plots?: any[];
  products?: any[];
  receivables?: any[];
  harvests?: any[];
  meetings?: any[];
}

/**
 * Derive actionable tasks dynamically from real business records across all 5 HTX modules
 */
export function deriveActionableTasks(
  param1: any[] | TaskDerivationContext = [],
  param2: any[] = [],
  param3: any[] = []
): TaskItem[] {
  let ctx: TaskDerivationContext = {};

  if (!Array.isArray(param1) && typeof param1 === 'object') {
    ctx = param1;
  } else {
    ctx = {
      pendingMembers: Array.isArray(param1) ? param1 : [],
      lowStockMaterials: param2 || [],
      pendingOcopApplications: param3 || [],
    };
  }

  const {
    pendingMembers = [],
    lowStockMaterials = [],
    pendingOcopApplications = [],
    pendingStockIssues = [],
    pendingStockReceipts = [],
    pendingFarmingLogs = [],
    plots = [],
    products = [],
    receivables = [],
    harvests = [],
    meetings = [],
  } = ctx;

  const generated: TaskItem[] = [];
  const now = new Date();
  const todayStr = getVietnamDateString(now);

  // 0. Phân hệ NÔNG NGHIỆP: Tác vụ ngoài đồng mới chờ hậu kiểm ICS
  if (pendingFarmingLogs.length > 0) {
    const anomalyCount = pendingFarmingLogs.filter((l) => l.is_backdated || l.is_gps_verified === false).length;
    const latest = pendingFarmingLogs[0];
    generated.push({
      id: `task-field-logs-pending-${pendingFarmingLogs.length}-${anomalyCount}`,
      title: `Hậu kiểm ${pendingFarmingLogs.length} nhật ký tác vụ ngoài đồng mới`,
      description: `${anomalyCount > 0 ? `Có ${anomalyCount} bản ghi bất thường (ghi lùi >48h hoặc GPS lệch ranh giới). ` : ''}Mới nhất: thửa ${latest?.plot_code || 'N/A'} ngày ${latest?.activity_date || ''}. Cần Ban Kỹ thuật ICS thẩm định VietGAP.`,
      category: 'AGRICULTURE',
      categoryLabel: 'Hậu kiểm Nhật ký & PHI',
      priority: anomalyCount > 0 ? 'CRITICAL' : 'HIGH',
      priorityLabel: anomalyCount > 0 ? 'Bất thường ICS' : 'Chờ hậu kiểm',
      status: 'PENDING',
      dueLabel: 'Cần thẩm định ICS',
      isOverdue: anomalyCount > 0,
      timeAgo: 'Từ thực địa',
      link: '/agriculture/logs?tab=all_logs&ics=SUBMITTED',
      actionType: 'REVIEW_FARMING_LOG',
      actionLabel: 'Mở bàn hậu kiểm',
      quickAction: false,
      meta: {
        plotCode: latest?.plot_code,
      },
    });
  }

  // 1. Phân hệ NÔNG NGHIỆP: Cảnh báo thửa đất đang cách ly thuốc BVTV (VietGAP PHI)
  plots.forEach((plot) => {
    const isQuarantine =
      plot.is_in_quarantine ||
      plot.status === 'IN_QUARANTINE' ||
      (plot.quarantine_until && plot.quarantine_until >= todayStr);

    if (isQuarantine && plot.quarantine_until) {
      const diffDays = Math.ceil(
        (new Date(plot.quarantine_until).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
      );

      generated.push({
        id: `task-phi-${plot.id || plot.plot_code}`,
        title: `Cảnh báo VietGAP: Thửa ${plot.plot_code} đang cách ly thuốc BVTV (PHI)`,
        description: `Thửa đất thuộc khu vực ${plot.unit_name || plot.unit_code || 'HTX'} đang trong thời gian cách ly an toàn đến ngày ${plot.quarantine_until} (còn ${Math.max(1, diffDays)} ngày). Tuyệt đối nghiêm cấm thu hoạch trước hạn!`,
        category: 'AGRICULTURE',
        categoryLabel: 'Canh tác & VietGAP PHI',
        priority: 'CRITICAL',
        priorityLabel: 'VietGAP PHI',
        status: 'PENDING',
        dueLabel: `Cách ly đến ${plot.quarantine_until}`,
        isOverdue: false,
        timeAgo: 'Giám sát an toàn',
        link: '/agriculture/plots',
        actionType: 'VIEW_PLOT_QUARANTINE',
        actionLabel: 'Xem nhật ký cách ly',
        quickAction: true,
        meta: {
          plotCode: plot.plot_code,
          quarantineUntil: plot.quarantine_until,
          daysRemaining: diffDays,
        },
      });
    }
  });

  // 2. Phân hệ SẢN PHẨM OCOP: Cảnh báo chu kỳ chứng nhận 36 tháng (Quyết định 148 & 1489)
  products.forEach((prod) => {
    const isExplicitExpired = prod.ocop_status === 'EXPIRED_RENEWAL';
    let daysRemaining: number | null = null;
    let isExpired = false;
    let isExpiringSoon = false;

    if (prod.expiry_date) {
      const diffMs = new Date(prod.expiry_date).getTime() - now.getTime();
      daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      isExpired = daysRemaining <= 0;
      isExpiringSoon = !isExpired && daysRemaining <= 180; // Dưới 6 tháng (180 ngày)
    }

    if (isExplicitExpired || isExpired) {
      generated.push({
        id: `task-ocop-exp-${prod.id || prod.product_code}`,
        title: `Chứng nhận OCOP 36 tháng đã hết hạn: ${prod.product_name}`,
        description: `Sản phẩm ${prod.product_code} đã hết hiệu lực chứng nhận theo QĐ 148/QĐ-TTg (${prod.expiry_date || 'Quá hạn 3 năm'}). Cần lập hồ sơ tái đánh giá gia hạn theo QĐ 1489/QĐ-TTg.`,
        category: 'OCOP',
        categoryLabel: 'Chứng nhận OCOP 36T',
        priority: 'CRITICAL',
        priorityLabel: 'Hết hạn 36T',
        status: 'PENDING',
        dueLabel: 'Hết hạn chứng nhận',
        isOverdue: true,
        timeAgo: 'Cần tái đánh giá',
        link: '/ocop/dossiers/create',
        actionType: 'RENEW_OCOP',
        actionLabel: 'Lập hồ sơ tái đánh giá',
        quickAction: true,
        meta: {
          productName: prod.product_name,
          productCode: prod.product_code,
          expiryDate: prod.expiry_date,
        },
      });
    } else if (isExpiringSoon && daysRemaining !== null) {
      generated.push({
        id: `task-ocop-warn-${prod.id || prod.product_code}`,
        title: `Nhắc hạn OCOP 36 tháng: ${prod.product_name} (còn ${daysRemaining} ngày)`,
        description: `Chứng nhận OCOP cấp sao sẽ hết hạn vào ngày ${prod.expiry_date}. HTX cần rà soát chỉ tiêu và lập hồ sơ tái đánh giá trước 6 tháng theo quy định.`,
        category: 'OCOP',
        categoryLabel: 'Chứng nhận OCOP 36T',
        priority: 'HIGH',
        priorityLabel: 'Sắp hết hạn',
        status: 'PENDING',
        dueLabel: `Hạn: ${prod.expiry_date}`,
        isOverdue: false,
        timeAgo: `Còn ${daysRemaining} ngày`,
        link: '/ocop/dossiers/create',
        actionType: 'RENEW_OCOP',
        actionLabel: 'Chuẩn bị gia hạn OCOP',
        quickAction: true,
        meta: {
          productName: prod.product_name,
          productCode: prod.product_code,
          expiryDate: prod.expiry_date,
          daysRemaining,
        },
      });
    }
  });

  // 3. Phân hệ TÀI CHÍNH: Cảnh báo công nợ phải thu quá hạn
  receivables.forEach((rec) => {
    if (rec.debtType === 'RECEIVABLE' && rec.status !== 'SETTLED' && rec.dueDate) {
      const isOverdue = new Date(rec.dueDate) < now;
      if (isOverdue) {
        const remaining = Number(rec.remainingAmount || rec.totalAmount || 0);
        generated.push({
          id: `task-debt-${rec.id || rec.debtCode}`,
          title: `Công nợ quá hạn: ${rec.debtorName} (${remaining.toLocaleString('vi-VN')} ₫)`,
          description: `Khoản phải thu ${rec.debtCode ? `[${rec.debtCode}] ` : ''}của đối tác/xã viên ${rec.debtorName} đã quá hạn ngày ${rec.dueDate}. Kế toán cần đối soát và gửi thông báo nhắc nợ.`,
          category: 'FINANCE',
          categoryLabel: 'Kế toán & Công nợ',
          priority: 'HIGH',
          priorityLabel: 'Nợ quá hạn',
          status: 'PENDING',
          dueLabel: `Hạn chót: ${rec.dueDate}`,
          isOverdue: true,
          timeAgo: 'Quá hạn thanh toán',
          link: '/finance',
          actionType: 'COLLECT_DEBT',
          actionLabel: 'Xem sổ công nợ',
          quickAction: true,
          meta: {
            debtorName: rec.debtorName,
            debtCode: rec.debtCode,
            amount: remaining,
            dueDate: rec.dueDate,
          },
        });
      }
    }
  });

  // 4. Phân hệ XÃ VIÊN & ĐẠI HỘI: Lịch họp ĐHĐCĐ / HĐQT sắp tới (chỉ khi phân hệ được bật)
  if (isOutOfScopeModulesEnabled()) {
    meetings.forEach((m) => {
      if (m.status === 'PLANNED' && m.meeting_date) {
        const meetTime = new Date(m.meeting_date).getTime();
        const diffDays = Math.ceil((meetTime - now.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays >= 0 && diffDays <= 7) {
          generated.push({
            id: `task-meet-${m.id}`,
            title: `Lịch họp HTX sắp tới: ${m.title}`,
            description: `Cuộc họp ${m.meeting_type === 'ANNUAL' ? 'Đại hội thành viên thường niên' : 'Hội đồng quản trị'} sẽ diễn ra vào ngày ${m.meeting_date} (còn ${diffDays === 0 ? 'hôm nay' : `${diffDays} ngày`}). Cần chuẩn bị tài liệu và kiểm tra cổng biểu quyết.`,
            category: 'MEMBER',
            categoryLabel: 'Họp ĐHĐCĐ & Biểu quyết',
            priority: 'INFO',
            priorityLabel: 'Lịch họp',
            status: 'PENDING',
            dueLabel: `Họp ngày ${m.meeting_date}`,
            isOverdue: false,
            timeAgo: diffDays === 0 ? 'Hôm nay' : `Còn ${diffDays} ngày`,
            link: '/meetings',
            actionType: 'VIEW_MEETING',
            actionLabel: 'Xem phòng họp & biểu quyết',
            quickAction: false,
            meta: {
              meetingTitle: m.title,
              meetingDate: m.meeting_date,
            },
          });
        }
      }
    });
  }

  // 5. Phân hệ XÃ VIÊN: Duyệt đơn gia nhập xã viên mới
  pendingMembers.forEach((m) => {
    const memberName = m.full_name || m.identity_information?.full_name || m.member_code || 'Xã viên mới';
    generated.push({
      id: `task-mem-${m.id || m.member_code}`,
      title: `Duyệt đơn gia nhập xã viên: ${memberName}`,
      description: `Hồ sơ đăng ký gia nhập HTX đang chờ duyệt. Vốn cam kết: ${Number(m.committed_capital || 0).toLocaleString('vi-VN')} ₫.`,
      category: 'MEMBER',
      categoryLabel: 'Quản lý Xã viên',
      priority: 'HIGH',
      priorityLabel: 'Chờ duyệt',
      status: 'PENDING',
      dueLabel: 'Trong ngày hôm nay',
      timeAgo: m.join_date ? `Đăng ký ${m.join_date}` : 'Gần đây',
      link: '/members',
      actionType: 'APPROVE_MEMBER',
      actionLabel: 'Xem & Phê duyệt',
      quickAction: true,
      meta: {
        memberName,
        memberCode: m.member_code,
        amount: Number(m.committed_capital || 0),
      },
    });
  });

  // 6. Phân hệ KHO VẬT TƯ: Cảnh báo tồn kho dưới ngưỡng an toàn
  lowStockMaterials.forEach((mat) => {
    generated.push({
      id: `task-mat-${mat.id || mat.materialCode}`,
      title: `${mat.materialName || 'Vật tư'} dưới ngưỡng tồn kho an toàn`,
      description: `Tồn kho hiện tại còn ${mat.stockQty || 0} ${mat.unit || 'đơn vị'} (ngưỡng an toàn tối thiểu là ${mat.minSafetyStock || 0} ${mat.unit || ''}). Cần lập phiếu nhập kho.`,
      category: 'INVENTORY',
      categoryLabel: 'Quản lý Kho vật tư',
      priority: 'MEDIUM',
      priorityLabel: 'Cảnh báo kho',
      status: 'PENDING',
      dueLabel: 'Cần bổ sung',
      timeAgo: 'Cảnh báo tự động',
      link: '/inventory/materials',
      actionType: 'RESTOCK_INVENTORY',
      actionLabel: 'Tạo phiếu nhập kho',
      quickAction: false,
      meta: {
        materialName: mat.materialName,
        materialCode: mat.materialCode,
      },
    });
  });

  // 6b. Phân hệ KHO VẬT TƯ: Phiếu xuất kho (bao gồm phiếu xuất nợ từ BOM mùa vụ) đang chờ duyệt
  pendingStockIssues.forEach((iss) => {
    const isBomCredit = Boolean(iss.crop_season_id || iss.is_credit);
    const seasonLabel = iss.crop_season_name ? ` — Vụ: ${iss.crop_season_name}` : '';
    const memberLabel = iss.member_name ? ` cho ${iss.member_name}` : '';
    const amountVal = Number(iss.total_amount || 0);
    generated.push({
      id: `task-issue-${iss.id}`,
      title: `Duyệt phiếu ${isBomCredit ? 'xuất nợ BOM' : 'xuất kho'} ${iss.issue_number || ''}${seasonLabel}`,
      description: `Phiếu đề nghị xuất kho${memberLabel} trị giá ${amountVal.toLocaleString('vi-VN')} ₫ đang chờ Thủ kho kiểm tra FEFO & phê duyệt xuất kho.`,
      category: 'INVENTORY',
      categoryLabel: 'Kho Vật tư & BOM',
      priority: isBomCredit ? 'CRITICAL' : 'HIGH',
      priorityLabel: isBomCredit ? 'Xuất nợ BOM chờ duyệt' : 'Phiếu xuất chờ duyệt',
      status: 'PENDING',
      dueLabel: iss.issue_date ? `Ngày lập ${iss.issue_date}` : 'Chờ xử lý ngay',
      timeAgo: 'Chờ duyệt xuất kho',
      link: `/inventory/materials?tab=issues&status=SUBMITTED&highlight=${iss.id}`,
      actionType: 'APPROVE_STOCK_ISSUE',
      actionLabel: 'Mở phiếu chờ duyệt',
      quickAction: false,
      meta: {
        memberName: iss.member_name,
        amount: amountVal,
      },
    });
  });

  // 6c. Phân hệ KHO VẬT TƯ: Phiếu nhập kho đang chờ KCS & duyệt nhập tồn
  pendingStockReceipts.forEach((rcp) => {
    const amountVal = Number(rcp.total_amount || 0);
    generated.push({
      id: `task-receipt-${rcp.id}`,
      title: `Duyệt phiếu nhập kho ${rcp.receipt_number || ''}`,
      description: `Phiếu nhập kho ngày ${rcp.receipt_date || '—'} trị giá ${amountVal.toLocaleString('vi-VN')} ₫ đang chờ kiểm tra và phê duyệt nhập tồn.`,
      category: 'INVENTORY',
      categoryLabel: 'Quản lý Kho vật tư',
      priority: 'HIGH',
      priorityLabel: 'Phiếu nhập chờ duyệt',
      status: 'PENDING',
      dueLabel: rcp.receipt_date || 'Trong ngày',
      timeAgo: 'Chờ duyệt nhập kho',
      link: `/inventory/materials?tab=receipts&status=SUBMITTED&highlight=${rcp.id}`,
      actionType: 'APPROVE_STOCK_RECEIPT',
      actionLabel: 'Kiểm tra & Duyệt nhập',
      quickAction: false,
      meta: {
        amount: amountVal,
      },
    });
  });

  // 7. Phân hệ OCOP: Hoàn thiện hồ sơ đánh giá đang soạn thảo
  pendingOcopApplications.forEach((app) => {
    const productName = app.product?.name || app.product_name || app.code || 'Sản phẩm OCOP';
    generated.push({
      id: `task-ocop-${app.id || app.code}`,
      title: `Hoàn thiện hồ sơ & minh chứng OCOP: ${productName}`,
      description: `Hồ sơ đang ở trạng thái ${app.status || 'DRAFT'}. Cần rà soát và tải lên các minh chứng VietGAP / kết quả kiểm nghiệm đạt chuẩn.`,
      category: 'OCOP',
      categoryLabel: 'Quản lý Hồ sơ OCOP',
      priority: 'HIGH',
      priorityLabel: 'Hồ sơ OCOP',
      status: 'PENDING',
      dueLabel: 'Hạn chót mùa vụ',
      timeAgo: 'Hồ sơ đang mở',
      link: app.id ? `/ocop/dossiers/${app.id}` : '/ocop/dossiers',
      actionType: 'UPLOAD_EVIDENCE',
      actionLabel: 'Tải lên minh chứng',
      quickAction: false,
      meta: {
        dossierCode: app.code,
        dossierName: productName,
      },
    });
  });

  return generated;
}

function getTasksStorageKey(): string {
  return tokenStorage.getTenantScopedKey(STORAGE_KEY);
}

function getStoredTasks(): TaskItem[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
    const raw = localStorage.getItem(getTasksStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to parse stored tasks:', e);
  }
  return [];
}

function saveTasks(tasks: TaskItem[]) {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem(getTasksStorageKey(), JSON.stringify(tasks));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: tasks }));
  } catch (e) {
    console.error('Failed to save tasks:', e);
  }
}

export function useTaskNotificationStore() {
  const [tasks, setTasks] = useState<TaskItem[]>(getStoredTasks);

  useEffect(() => {
    const handleUpdate = () => {
      setTasks(getStoredTasks());
    };

    window.addEventListener(EVENT_NAME, handleUpdate);
    window.addEventListener('tenant-context-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(EVENT_NAME, handleUpdate);
      window.removeEventListener('tenant-context-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const pendingTasks = tasks.filter((t) => t.status === 'PENDING' || t.status === 'IN_PROGRESS');
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED');
  const snoozedTasks = tasks.filter((t) => t.status === 'SNOOZED');
  const criticalTasks = pendingTasks.filter((t) => t.priority === 'CRITICAL');

  const pendingCount = pendingTasks.length;
  const totalCount = tasks.length;
  const completedPercent = totalCount > 0 ? Math.round((completedTasks.length / totalCount) * 100) : 100;

  const completeTask = (taskId: string, resolutionNote?: string) => {
    const updated = tasks.map((t) => {
      if (t.id === taskId) {
        return {
          ...t,
          status: 'COMPLETED' as TaskStatus,
          completedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' hôm nay',
          resolutionNote: resolutionNote || 'Đã xử lý dứt điểm thành công.',
        };
      }
      return t;
    });
    saveTasks(updated);
    setTasks(updated);
  };

  const snoozeTask = (taskId: string) => {
    const updated = tasks.map((t) => {
      if (t.id === taskId) {
        return {
          ...t,
          status: 'SNOOZED' as TaskStatus,
          dueLabel: 'Nhắc lại vào ngày mai',
        };
      }
      return t;
    });
    saveTasks(updated);
    setTasks(updated);
  };

  const dismissTask = (taskId: string) => {
    const updated = tasks.filter((t) => t.id !== taskId);
    saveTasks(updated);
    setTasks(updated);
  };

  const markAllAsRead = () => {
    const updated = tasks.map((t) => ({
      ...t,
      status: 'COMPLETED' as TaskStatus,
      completedAt: 'Vừa xong',
      resolutionNote: 'Đánh dấu hoàn thành toàn bộ hàng loạt.',
    }));
    saveTasks(updated);
    setTasks(updated);
  };

  const resetDefaultTasks = () => {
    saveTasks(DEFAULT_TASKS);
    setTasks(DEFAULT_TASKS);
  };

  const syncLiveTasks = (liveTasks: TaskItem[]) => {
    const existing = getStoredTasks();
    const existingMap = new Map(existing.map((t) => [t.id, t]));

    const merged: TaskItem[] = liveTasks.map((live) => {
      const prev = existingMap.get(live.id);
      if (prev && (prev.status === 'COMPLETED' || prev.status === 'SNOOZED')) {
        return {
          ...live,
          status: prev.status,
          completedAt: prev.completedAt,
          resolutionNote: prev.resolutionNote,
        };
      }
      return live;
    });

    // CRIT-26: bỏ qua khi nội dung không đổi để tránh vòng lặp render vô hạn
    if (JSON.stringify(merged) === JSON.stringify(existing)) {
      return;
    }
    saveTasks(merged);
    setTasks(merged);
  };

  return {
    tasks,
    pendingTasks,
    completedTasks,
    snoozedTasks,
    criticalTasks,
    pendingCount,
    totalCount,
    completedPercent,
    completeTask,
    snoozeTask,
    dismissTask,
    markAllAsRead,
    resetDefaultTasks,
    syncLiveTasks,
  };
}
