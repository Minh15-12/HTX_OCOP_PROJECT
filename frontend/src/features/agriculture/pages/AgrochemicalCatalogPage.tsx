import React, { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FlaskConical,
  Plus,
  Upload,
  Printer,
  Download,
  FileSpreadsheet,
  ShieldAlert,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Send,
  Loader2,
  BookOpen,
  GitCompare,
  Eye,
  Package,
} from 'lucide-react';
import {
  fetchCatalogIngredients,
  fetchCatalogVersions,
  fetchCompatibilityRules,
  fetchWarehouseCatalogAudit,
  publishCatalogVersion,
  type WarehouseCatalogAuditData,
} from '@/services/agrochemicalApi';
import type { AgrochemicalIngredient, CatalogVersion, TankMixRule } from '@/types/agriculture';
import { useAuthStore } from '@/stores/authStore';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useToast } from '@/components/ui/ToastNotification';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { getVietnamDateString } from '@/utils/formatters';
import { CatalogVersionImportModal } from '../components/catalog/CatalogVersionImportModal';
import { CatalogVersionDiffModal } from '../components/catalog/CatalogVersionDiffModal';
import { PromoteIngredientModal } from '../components/catalog/PromoteIngredientModal';
import { CompatibilityRulesTab } from '../components/catalog/CompatibilityRulesTab';
import { IcsPolicyConfigForm } from '../components/catalog/IcsPolicyConfigForm';
import { IngredientDetailDrawer } from '../components/catalog/IngredientDetailDrawer';
import { WarehouseCatalogAuditBanner } from '../components/catalog/WarehouseCatalogAuditBanner';
import { TankMixSimulatorPanel } from '../components/catalog/TankMixSimulatorPanel';

type CatalogTabKey = 'versions' | 'ingredients' | 'rules' | 'simulator' | 'ics_policy';

export const AgrochemicalCatalogPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { hasRole } = useAuthStore();
  const { activeCooperative } = useTenantContextStore();
  const printRef = useRef<HTMLDivElement>(null);

  const isSystemAdmin = hasRole(['SYSTEM_ADMIN', 'ADMIN']);
  const canManageCoop = hasRole(['SYSTEM_ADMIN', 'ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'AGRICULTURE_OFFICER']);

  const [activeTab, setActiveTab] = useState<CatalogTabKey>('versions');
  const [selectedDate, setSelectedDate] = useState<string>(getVietnamDateString());
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ALLOWED' | 'BANNED' | 'RESTRICTED'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'NATIONAL' | 'COOP'>('ALL');
  const [search, setSearch] = useState('');

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [selectedIngredient, setSelectedIngredient] = useState<AgrochemicalIngredient | null>(null);
  const [diffVersion, setDiffVersion] = useState<CatalogVersion | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const {
    data: versions = [],
    isLoading: versionsLoading,
    error: versionsError,
  } = useQuery<CatalogVersion[]>({
    queryKey: ['agrochemical-versions'],
    queryFn: fetchCatalogVersions,
  });

  const {
    data: ingredients = [],
    isLoading: ingredientsLoading,
    error: ingredientsError,
  } = useQuery<AgrochemicalIngredient[]>({
    queryKey: ['agrochemical-ingredients', selectedDate, statusFilter],
    queryFn: () =>
      fetchCatalogIngredients({
        date: selectedDate || undefined,
        regulatory_status: statusFilter !== 'ALL' ? statusFilter : undefined,
      }),
  });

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

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['agrochemical-versions'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-ingredients'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-rules'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-warehouse-audit'] });
  };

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

  const handlePublish = async (ver: CatalogVersion) => {
    if (!isSystemAdmin) return;
    if (
      !confirm(
        `Ban hành chính thức phiên bản ${ver.version_code} (${ver.legal_document_no || ver.name})? Phiên bản đang hiệu lực trước đó sẽ chuyển sang RETIRED.`
      )
    ) {
      return;
    }
    try {
      setPublishingId(ver.id);
      await publishCatalogVersion(ver.id);
      showToast(`Đã ban hành phiên bản ${ver.version_code} thành công!`, 'success');
      refreshAll();
    } catch (err: any) {
      showToast(err?.message || 'Không thể ban hành phiên bản danh mục.', 'error');
    } finally {
      setPublishingId(null);
    }
  };

  const handleExportExcel = () => {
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

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(printRef.current, `Kho_Tri_Thuc_Thuoc_BVTV_${selectedDate}.pdf`, {
        format: 'a4',
        orientation: 'landscape',
        scale: 2,
      });
      showToast('Đã tải tệp PDF danh mục Thuốc BVTV!', 'success');
    } catch {
      showToast('Chuyển sang chế độ In/Lưu PDF của trình duyệt.', 'warning');
      window.print();
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6 pb-20 text-slate-800">
      {/* Header & R-SYS-011 Multi-Modal Export */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <FlaskConical className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900">
              Kho Tri Thức Nông Dược &amp; Tương Kỵ Tank-Mix (Có Phiên Bản)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Tra cứu theo thời gian thực tại ngày sử dụng • {activeCooperative?.legal_name || 'Hợp tác xã'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>In tài liệu</span>
          </button>
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 text-emerald-700" />}
            <span>Tải PDF (.pdf)</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Tải Excel (.xlsx)</span>
          </button>

          {canManageCoop && (
            <button
              type="button"
              onClick={() => setIsPromoteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm/Chuẩn hóa Thuốc HTX</span>
            </button>
          )}

          {isSystemAdmin && (
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Import Thông tư mới</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white rounded-t-2xl border-b border-slate-200 px-3 pt-2 flex gap-2 overflow-x-auto print:hidden">
        {[
          { key: 'versions', label: `Phiên bản Thông tư (${versions.length})` },
          { key: 'ingredients', label: `Hoạt chất hợp chuẩn & Cấm (${ingredients.length})` },
          { key: 'rules', label: `Ma trận Tương kỵ Tank-Mix (${rules.length})` },
          { key: 'simulator', label: 'Mô phỏng Phối trộn (Simulator)' },
          { key: 'ics_policy', label: 'Quy chế & Ngưỡng Hậu kiểm ICS' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key as CatalogTabKey)}
            className={`px-4 py-3 border-b-2 text-xs font-bold whitespace-nowrap cursor-pointer transition ${
              activeTab === t.key
                ? 'border-emerald-700 text-emerald-800 bg-emerald-50/50 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div ref={printRef} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        {/* TAB 1: VERSIONS */}
        {activeTab === 'versions' && (
          <div className="space-y-4">
            {versionsLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 bg-slate-100 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : versionsError ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>{(versionsError as any)?.message || 'Không thể tải danh sách phiên bản Thông tư.'}</span>
              </div>
            ) : versions.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                <BookOpen className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                Chưa có phiên bản Danh mục Thuốc BVTV nào được phát hành.
              </div>
            ) : (
              <div className="space-y-3">
                {versions.map((ver) => (
                  <div
                    key={ver.id}
                    className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4 print:break-inside-avoid ${
                      ver.status === 'PUBLISHED'
                        ? 'bg-emerald-50/50 border-emerald-300'
                        : ver.status === 'SCHEDULED'
                        ? 'bg-blue-50/40 border-blue-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-full bg-white border border-slate-300 text-slate-900">
                          {ver.version_code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                            ver.status === 'PUBLISHED'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : ver.status === 'SCHEDULED'
                              ? 'bg-blue-100 text-blue-900 border-blue-300'
                              : ver.status === 'RETIRED'
                              ? 'bg-slate-200 text-slate-700 border-slate-300'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                        >
                          {ver.status === 'PUBLISHED' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {ver.status}
                        </span>
                        {ver.legal_document_no && (
                          <span className="text-xs font-bold text-slate-700">{ver.legal_document_no}</span>
                        )}
                      </div>
                      <h4 className="text-sm font-black text-slate-900 whitespace-normal break-words">{ver.name}</h4>
                      <p className="text-xs text-slate-500">
                        Hiệu lực từ <strong>{ver.effective_from}</strong>
                        {ver.effective_to ? ` đến ${ver.effective_to}` : ' (đang lưu hành hiện tại)'} • Được phép:{' '}
                        <strong className="text-emerald-700">{ver.allowed_count ?? '-'}</strong> • Cấm:{' '}
                        <strong className="text-rose-700">{ver.banned_count ?? '-'}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                      <button
                        type="button"
                        onClick={() => setDiffVersion(ver)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        <GitCompare className="w-3.5 h-3.5 text-emerald-700" />
                        <span>So sánh Diff</span>
                      </button>

                      {isSystemAdmin && (ver.status === 'DRAFT' || ver.status === 'SCHEDULED') && (
                        <button
                          type="button"
                          disabled={publishingId === ver.id}
                          onClick={() => handlePublish(ver)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {publishingId === ver.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                          <span>Ban hành chính thức</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: INGREDIENTS */}
        {activeTab === 'ingredients' && (
          <div className="space-y-4">
            <WarehouseCatalogAuditBanner
              audit={warehouseAudit}
              ingredients={ingredients}
              canManageCoop={canManageCoop}
              onLinked={refreshAll}
            />

            <div className="flex flex-wrap items-center gap-2.5 print:hidden">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm hoạt chất, biệt dược, cây trồng, mã IRAC/FRAC..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                <span className="font-bold text-slate-500">Hiệu lực:</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent font-bold text-slate-800 focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
              >
                <option value="ALL">Mọi pháp quy</option>
                <option value="ALLOWED">✅ ALLOWED</option>
                <option value="RESTRICTED">⚠ RESTRICTED</option>
                <option value="BANNED">🚫 BANNED</option>
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
              >
                <option value="ALL">Mọi nhóm chế phẩm</option>
                <option value="BIO">Sinh học (BIO)</option>
                <option value="CHEMICAL">Hóa học (CHEMICAL)</option>
                <option value="MINERAL">Khoáng (MINERAL)</option>
                <option value="FERTILIZER">Phân lá (FERTILIZER)</option>
              </select>
              <select
                value={scopeFilter}
                onChange={(e) => setScopeFilter(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
              >
                <option value="ALL">Mọi phạm vi</option>
                <option value="NATIONAL">Danh mục Quốc gia</option>
                <option value="COOP">Từ điển riêng HTX</option>
              </select>
            </div>

            {ingredientsLoading ? (
              <div className="h-48 bg-slate-100 rounded-xl animate-pulse" />
            ) : ingredientsError ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {(ingredientsError as any)?.message || 'Không thể tải danh sách hoạt chất.'}
              </div>
            ) : filteredIngredients.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                Không tìm thấy hoạt chất nào phù hợp với điều kiện lọc.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border border-slate-200 text-xs">
                  <thead className="bg-slate-100 [display:table-header-group]">
                    <tr>
                      <th className="p-2.5 border border-slate-200 font-black min-w-[160px]">Tên hoạt chất / Biệt dược</th>
                      <th className="p-2.5 border border-slate-200 font-black min-w-[110px]">Pháp quy</th>
                      <th className="p-2.5 border border-slate-200 font-black min-w-[100px]">IRAC / Dạng</th>
                      <th className="p-2.5 border border-slate-200 font-black min-w-[80px]">PHI mặc định</th>
                      <th className="p-2.5 border border-slate-200 font-black min-w-[130px]">Liều khuyến cáo</th>
                      <th className="p-2.5 border border-slate-200 font-black min-w-[180px]">Đặc tính, MRL &amp; An toàn</th>
                      <th className="p-2.5 border border-slate-200 font-black text-center min-w-[90px] print:hidden">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIngredients.map((ing) => {
                      const linkedMats = warehouseAudit?.linked_materials_by_ingredient?.[ing.id] || [];
                      const hasMrl = Boolean(ing.mrl_limits && Object.keys(ing.mrl_limits).length > 0);
                      return (
                      <tr key={ing.id} className="hover:bg-slate-50 print:break-inside-avoid">
                        <td className="p-2.5 border border-slate-200 whitespace-normal break-words">
                          <strong className="text-slate-900 block">{ing.canonical_name}</strong>
                          {ing.aliases && ing.aliases.length > 0 && (
                            <span className="text-[11px] text-slate-500 block">
                              Biệt dược: {ing.aliases.join(', ')}
                            </span>
                          )}
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {ing.cooperative_id && (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                Từ điển riêng HTX
                              </span>
                            )}
                            {linkedMats.length > 0 && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <Package className="w-2.5 h-2.5" />
                                {linkedMats.length} SKU kho
                              </span>
                            )}
                            {hasMrl && (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                Có MRL
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-2.5 border border-slate-200 whitespace-normal break-words">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-black border ${
                              ing.regulatory_status === 'BANNED'
                                ? 'bg-rose-100 text-rose-900 border-rose-300'
                                : ing.regulatory_status === 'RESTRICTED'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {ing.regulatory_status === 'BANNED' && <ShieldAlert className="w-3 h-3" />}
                            {ing.regulatory_status}
                          </span>
                          <span className="block text-[10.5px] text-slate-500 mt-0.5">{ing.category}</span>
                        </td>
                        <td className="p-2.5 border border-slate-200 font-mono text-[11px] whitespace-normal break-words">
                          <div>{ing.resistance_group || '—'}</div>
                          <div className="text-slate-500">{ing.formulation || '—'}</div>
                        </td>
                        <td className="p-2.5 border border-slate-200 font-bold whitespace-normal break-words">
                          {ing.default_phi_days} ngày
                        </td>
                        <td className="p-2.5 border border-slate-200 whitespace-normal break-words">
                          {ing.recommended_dose_min != null || ing.recommended_dose_max != null
                            ? `${ing.recommended_dose_min ?? ''}-${ing.recommended_dose_max ?? ''} ${ing.dose_unit || ''}`.trim()
                            : 'Theo nhãn NSX'}
                        </td>
                        <td className="p-2.5 border border-slate-200 whitespace-normal break-words text-[11px] text-slate-600">
                          {ing.compatibility_tags && ing.compatibility_tags.length > 0 && (
                            <div className="font-mono text-[10px] text-slate-700 mb-0.5">
                              [{ing.compatibility_tags.join(', ')}]
                            </div>
                          )}
                          {Array.isArray(ing.crop_scopes) && ing.crop_scopes.length > 0 && (
                            <div className="text-[10px] text-emerald-800 font-semibold mb-0.5">
                              Cây trồng: {ing.crop_scopes.join(', ')}
                            </div>
                          )}
                          {ing.safety_notes || '—'}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-center print:hidden">
                          <button
                            type="button"
                            onClick={() => setSelectedIngredient(ing)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 font-bold text-[11px] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{ing.cooperative_id && canManageCoop ? 'Xem / Sửa' : 'Chi tiết'}</span>
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: COMPATIBILITY RULES */}
        {activeTab === 'rules' && (
          <>
            {rulesLoading ? (
              <div className="h-40 bg-slate-100 rounded-xl animate-pulse" />
            ) : rulesError ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {(rulesError as any)?.message || 'Không thể tải danh sách quy tắc tương kỵ Tank-Mix.'}
              </div>
            ) : (
              <CompatibilityRulesTab rules={rules} ingredients={ingredients} canManageRules={canManageCoop} onRefresh={refreshAll} />
            )}
          </>
        )}

        {/* TAB 4: TANK-MIX SIMULATOR */}
        {activeTab === 'simulator' && <TankMixSimulatorPanel ingredients={ingredients} />}

        {/* TAB 5: DYNAMIC ICS POLICY CONFIG */}
        {activeTab === 'ics_policy' && (
          <IcsPolicyConfigForm canEdit={canManageCoop} onSavedAndRecalculated={refreshAll} />
        )}
      </div>

      <CatalogVersionImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onSuccess={refreshAll}
      />

      <CatalogVersionDiffModal
        targetVersion={diffVersion}
        allVersions={versions}
        onClose={() => setDiffVersion(null)}
      />

      <PromoteIngredientModal
        isOpen={isPromoteOpen}
        onClose={() => setIsPromoteOpen(false)}
        onSuccess={refreshAll}
      />

      <IngredientDetailDrawer
        ingredient={selectedIngredient}
        rules={rules}
        linkedMaterials={
          selectedIngredient ? warehouseAudit?.linked_materials_by_ingredient?.[selectedIngredient.id] || [] : []
        }
        canManageCoop={canManageCoop}
        onClose={() => setSelectedIngredient(null)}
        onUpdated={refreshAll}
      />
    </div>
  );
};

export default AgrochemicalCatalogPage;
