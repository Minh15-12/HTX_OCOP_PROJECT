import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteDraftCatalogVersion,
  downloadCatalogVersionDocument,
  fetchCatalogIngredientsWithMeta,
  fetchCatalogVersions,
  fetchCompatibilityRules,
  fetchIcsPolicy,
  fetchWarehouseCatalogAudit,
  publishCatalogVersion,
  updateCatalogVersion,
  uploadCatalogVersionDocument,
  type WarehouseCatalogAuditData,
} from '@/services/agrochemicalApi';
import type { AgrochemicalIngredient, CatalogVersion, IcsPolicyConfig, TankMixRule } from '@/types/agriculture';
import { useAuthStore } from '@/stores/authStore';
import { useToast } from '@/components/ui/ToastNotification';
import { exportToExcel } from '@/utils/exportUtils';
import { getVietnamDateString } from '@/utils/formatters';

export type CatalogTabKey = 'versions' | 'ingredients' | 'rules' | 'simulator' | 'ics_policy';

export function useAgrochemicalCatalogData() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { hasRole } = useAuthStore();

  // Đồng bộ RBAC với Backend AgrochemicalCatalogController::isGlobalCatalogAdmin() (Single-Cooperative Scope)
  const isGlobalCatalogAdmin = hasRole(['SYSTEM_ADMIN', 'ADMIN', 'CRITERIA_ADMIN', 'HTX_OWNER']);
  const canManageCoop = hasRole([
    'SYSTEM_ADMIN',
    'ADMIN',
    'CRITERIA_ADMIN',
    'HTX_OWNER',
    'HTX_DIRECTOR',
    'AGRICULTURE_OFFICER',
  ]);

  const [activeTab, setActiveTab] = useState<CatalogTabKey>('versions');
  const [selectedDate, setSelectedDate] = useState<string>(getVietnamDateString());
  const [pinnedVersionId, setPinnedVersionId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ALLOWED' | 'BANNED' | 'RESTRICTED'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'NATIONAL' | 'COOP'>('ALL');
  const [search, setSearch] = useState('');

  const [busyVersionId, setBusyVersionId] = useState<string | null>(null);

  const {
    data: versions = [],
    isLoading: versionsLoading,
    error: versionsError,
  } = useQuery<CatalogVersion[]>({
    queryKey: ['agrochemical-versions'],
    queryFn: fetchCatalogVersions,
  });

  const {
    data: ingredientBundle,
    isLoading: ingredientsLoading,
    error: ingredientsError,
  } = useQuery<{ ingredients: AgrochemicalIngredient[]; catalogVersion: CatalogVersion | null }>({
    queryKey: ['agrochemical-ingredients', selectedDate, pinnedVersionId, statusFilter],
    queryFn: () =>
      fetchCatalogIngredientsWithMeta({
        date: pinnedVersionId ? undefined : selectedDate || undefined,
        version_id: pinnedVersionId || undefined,
        regulatory_status: statusFilter !== 'ALL' ? statusFilter : undefined,
      }),
  });

  const ingredients = ingredientBundle?.ingredients ?? [];
  const resolvedCatalogVersion = ingredientBundle?.catalogVersion ?? null;

  const {
    data: rules = [],
    isLoading: rulesLoading,
    error: rulesError,
  } = useQuery<TankMixRule[]>({
    queryKey: ['agrochemical-rules'],
    queryFn: fetchCompatibilityRules,
  });

  const { data: warehouseAudit } = useQuery<WarehouseCatalogAuditData>({
    queryKey: ['agrochemical-warehouse-audit'],
    queryFn: fetchWarehouseCatalogAudit,
  });

  const { data: icsPolicy } = useQuery<IcsPolicyConfig>({
    queryKey: ['ics-policy'],
    queryFn: fetchIcsPolicy,
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['agrochemical-versions'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-ingredients'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-rules'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-warehouse-audit'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-draft-ingredients'] });
  };

  const activePublishedVersion = useMemo(
    () => versions.find((v) => v.status === 'PUBLISHED') ?? null,
    [versions]
  );

  const filteredIngredients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ingredients.filter((ing) => {
      if (categoryFilter !== 'ALL' && (ing.category || '').toUpperCase() !== categoryFilter) {
        return false;
      }
      if (scopeFilter === 'NATIONAL' && ing.cooperative_id) return false;
      if (scopeFilter === 'COOP' && !ing.cooperative_id) return false;
      if (!q) return true;
      return (
        ing.canonical_name.toLowerCase().includes(q) ||
        (ing.resistance_group || '').toLowerCase().includes(q) ||
        (ing.aliases || []).some((a) => a.toLowerCase().includes(q)) ||
        (ing.crop_scopes || []).some((c) => String(c).toLowerCase().includes(q))
      );
    });
  }, [ingredients, search, categoryFilter, scopeFilter]);

  const handleInspectVersionIngredients = (ver: CatalogVersion) => {
    setPinnedVersionId(ver.id);
    if (ver.effective_from) {
      setSelectedDate(ver.effective_from);
    }
    setActiveTab('ingredients');
  };

  const handleClearPinnedVersion = () => {
    setPinnedVersionId(null);
    setSelectedDate(getVietnamDateString());
  };

  const handlePublishVersion = async (ver: CatalogVersion) => {
    if (!isGlobalCatalogAdmin) return;
    if (
      !confirm(
        `Ban hành chính thức phiên bản ${ver.version_code} (${ver.legal_document_no || ver.name})?\n\n` +
          `• Phiên bản đang hiệu lực trước đó sẽ chuyển sang RETIRED.\n` +
          `• Hệ thống sẽ tự động quét Kho Vật tư HTX và đình chỉ xuất kho mọi SKU chứa hoạt chất mới bị CẤM.`
      )
    ) {
      return;
    }
    try {
      setBusyVersionId(ver.id);
      await publishCatalogVersion(ver.id);
      showToast(`Đã ban hành phiên bản ${ver.version_code} và kích hoạt quét kho!`, 'success');
      refreshAll();
    } catch (err: any) {
      showToast(err?.message || 'Không thể ban hành phiên bản danh mục.', 'error');
    } finally {
      setBusyVersionId(null);
    }
  };

  const handleToggleScheduleVersion = async (ver: CatalogVersion, nextStatus: 'DRAFT' | 'SCHEDULED') => {
    if (!isGlobalCatalogAdmin) return;
    try {
      setBusyVersionId(ver.id);
      await updateCatalogVersion(ver.id, { status: nextStatus });
      showToast(
        nextStatus === 'SCHEDULED'
          ? `Đã hẹn lịch tự kích hoạt phiên bản ${ver.version_code} vào ngày ${ver.effective_from}!`
          : `Đã hủy hẹn lịch và đưa ${ver.version_code} về Bản nháp (DRAFT) để tiếp tục chỉnh sửa.`,
        'success'
      );
      refreshAll();
    } catch (err: any) {
      showToast(err?.message || 'Không thể thay đổi trạng thái lịch kích hoạt.', 'error');
    } finally {
      setBusyVersionId(null);
    }
  };

  const handleDeleteDraftVersion = async (ver: CatalogVersion) => {
    if (!isGlobalCatalogAdmin || ver.status !== 'DRAFT') return;
    if (
      !confirm(
        `Xóa vĩnh viễn bản nháp ${ver.version_code} (${ver.name})?\nThao tác chỉ áp dụng cho bản nháp chưa ban hành và chưa gắn Nhật ký canh tác.`
      )
    ) {
      return;
    }
    try {
      setBusyVersionId(ver.id);
      await deleteDraftCatalogVersion(ver.id);
      if (pinnedVersionId === ver.id) {
        setPinnedVersionId(null);
      }
      showToast(`Đã xóa bản nháp phiên bản ${ver.version_code}.`, 'info');
      refreshAll();
    } catch (err: any) {
      showToast(err?.message || 'Không thể xóa bản nháp phiên bản.', 'error');
    } finally {
      setBusyVersionId(null);
    }
  };

  const handleUploadVersionDocument = async (ver: CatalogVersion, file: File) => {
    if (!isGlobalCatalogAdmin) return;
    try {
      setBusyVersionId(ver.id);
      await uploadCatalogVersionDocument(ver.id, file);
      showToast(`Đã đính kèm tệp văn bản gốc "${file.name}" (kèm mã băm SHA-256) cho ${ver.version_code}!`, 'success');
      refreshAll();
    } catch (err: any) {
      showToast(err?.message || 'Không thể tải lên tệp văn bản Thông tư.', 'error');
    } finally {
      setBusyVersionId(null);
    }
  };

  const handleDownloadVersionDocument = async (ver: CatalogVersion) => {
    try {
      setBusyVersionId(ver.id);
      await downloadCatalogVersionDocument(ver.id, ver.source_document?.original_name || `${ver.version_code}.pdf`);
      showToast(`Đang tải tệp Thông tư gốc ${ver.version_code}!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể tải tệp văn bản Thông tư gốc.', 'error');
    } finally {
      setBusyVersionId(null);
    }
  };

  const handleExportExcelByActiveTab = () => {
    if (activeTab === 'versions') {
      if (versions.length === 0) {
        showToast('Chưa có dữ liệu phiên bản Thông tư để xuất Excel.', 'warning');
        return;
      }
      const rows = versions.map((v, idx) => ({
        STT: idx + 1,
        'Mã phiên bản': v.version_code,
        'Số văn bản pháp lý': v.legal_document_no || '',
        'Tên phiên bản': v.name,
        'Trạng thái': v.status,
        'Hiệu lực từ': v.effective_from,
        'Hiệu lực đến': v.effective_to || 'Đang lưu hành',
        'Số hoạt chất ALLOWED': v.allowed_count ?? 0,
        'Số hoạt chất RESTRICTED': v.restricted_count ?? 0,
        'Số hoạt chất BANNED': v.banned_count ?? 0,
        'Nguồn công báo': v.source_url || '',
      }));
      exportToExcel(rows, `Phien_Ban_Thong_Tu_BVTV_${selectedDate}`, 'PhienBanThongTu');
      showToast('Đã xuất danh sách Phiên bản Thông tư ra Excel!', 'success');
      return;
    }

    if (activeTab === 'rules') {
      if (rules.length === 0) {
        showToast('Chưa có quy tắc tương kỵ để xuất Excel.', 'warning');
        return;
      }
      const rows = rules.map((r, idx) => ({
        STT: idx + 1,
        'Mã quy tắc': r.rule_code,
        'Phạm vi': r.is_system_locked ? 'Khóa chuẩn Hệ thống' : r.cooperative_id ? 'Mở rộng HTX' : 'Chuẩn hệ thống',
        'Kiểu đối chiếu': r.match_type,
        'Vế trái': r.left_key,
        'Vế phải': r.right_key,
        'Khoảng cách (ngày)': r.window_days ?? '',
        'Mức độ': r.severity,
        'Trạng thái': r.is_active ? 'Đang bật' : 'Đang tắt',
        'Lý do kỹ thuật': r.reason,
        'Khuyến nghị': r.recommendation || '',
      }));
      exportToExcel(rows, `Ma_Tran_Tuong_Ky_TankMix_${selectedDate}`, 'TuongKyTankMix');
      showToast('Đã xuất Ma trận Tương kỵ Tank-Mix ra Excel!', 'success');
      return;
    }

    if (activeTab === 'ics_policy' && icsPolicy) {
      const rows = [
        { 'Thông số': 'Chuẩn GPS hợp lệ Xanh (m)', 'Giá trị': icsPolicy.gps_tolerance_meters },
        { 'Thông số': 'Ngưỡng GPS lệch nghiêm trọng Đỏ (m)', 'Giá trị': icsPolicy.gps_red_escalation_meters },
        { 'Thông số': 'Khung ân hạn ghi trễ Xanh (giờ)', 'Giá trị': icsPolicy.backdate_grace_hours },
        { 'Thông số': 'Ngưỡng ghi lùi sâu Đỏ (giờ)', 'Giá trị': icsPolicy.backdate_red_escalation_hours },
        { 'Thông số': 'Thời gian bảo vệ thiên địch (ngày)', 'Giá trị': icsPolicy.biocontrol_protection_days },
        { 'Thông số': 'Cảnh báo phun loãng (×)', 'Giá trị': icsPolicy.dose_lower_ratio_alert },
        { 'Thông số': 'Vượt liều/kho Vàng (×)', 'Giá trị': icsPolicy.dose_warn_ratio_alert },
        { 'Thông số': 'Vượt liều/kho Đỏ (×)', 'Giá trị': icsPolicy.dose_upper_ratio_alert },
        { 'Thông số': 'Độ nhạy trùng ảnh dHash (bit)', 'Giá trị': icsPolicy.phash_hamming_warn_threshold },
        { 'Thông số': 'Gửi dồn dập (phiếu / cửa sổ phút)', 'Giá trị': `${icsPolicy.burst_log_count_threshold} / ${icsPolicy.burst_log_window_minutes}p` },
        { 'Thông số': 'Ép mọi phiếu Phun thuốc vào Luồng Vàng', 'Giá trị': icsPolicy.force_spraying_yellow_lane ? 'Bật' : 'Tắt' },
      ];
      exportToExcel(rows, `Quy_Che_Nguong_ICS_${selectedDate}`, 'QuyCheICS');
      showToast('Đã xuất bảng Quy chế Ngưỡng ICS ra Excel!', 'success');
      return;
    }

    if (filteredIngredients.length === 0) {
      showToast('Không có dữ liệu hoạt chất để xuất Excel!', 'warning');
      return;
    }
    const rows = filteredIngredients.map((ing, idx) => ({
      STT: idx + 1,
      'Tên hoạt chất chuẩn': ing.canonical_name,
      'Trạng thái pháp quy': ing.regulatory_status,
      'Nhóm chế phẩm': ing.category,
      'Mã nhóm kháng (IRAC/FRAC)': ing.resistance_group || 'N/A',
      'Dạng thuốc': ing.formulation || 'N/A',
      'PHI mặc định (ngày)': ing.default_phi_days,
      'Liều khuyến cáo':
        ing.recommended_dose_min != null || ing.recommended_dose_max != null
          ? `${ing.recommended_dose_min ?? ''}-${ing.recommended_dose_max ?? ''} ${ing.dose_unit || ''}`.trim()
          : 'Theo nhãn',
      'Tên thương mại / Biệt dược': (ing.aliases || []).join(', '),
      'Phạm vi': ing.cooperative_id ? 'Từ điển riêng HTX' : 'Danh mục Quốc gia',
      'Ghi chú an toàn': ing.safety_notes || '',
    }));
    exportToExcel(rows, `Danh_Muc_Thuoc_BVTV_${selectedDate}`, 'KhoTriThucBVTV');
    showToast('Đã xuất danh mục Thuốc BVTV ra Excel thành công!', 'success');
  };

  return {
    isGlobalCatalogAdmin,
    canManageCoop,
    activeTab,
    setActiveTab,
    selectedDate,
    setSelectedDate: (next: string) => {
      setPinnedVersionId(null);
      setSelectedDate(next);
    },
    pinnedVersionId,
    resolvedCatalogVersion,
    activePublishedVersion,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    scopeFilter,
    setScopeFilter,
    search,
    setSearch,
    versions,
    versionsLoading,
    versionsError,
    ingredients,
    filteredIngredients,
    ingredientsLoading,
    ingredientsError,
    rules,
    rulesLoading,
    rulesError,
    warehouseAudit,
    busyVersionId,
    refreshAll,
    handleInspectVersionIngredients,
    handleClearPinnedVersion,
    handlePublishVersion,
    handleToggleScheduleVersion,
    handleDeleteDraftVersion,
    handleUploadVersionDocument,
    handleDownloadVersionDocument,
    handleExportExcelByActiveTab,
  };
}
