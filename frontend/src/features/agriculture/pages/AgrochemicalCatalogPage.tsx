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
} from 'lucide-react';
import {
  fetchCatalogIngredients,
  fetchCatalogVersions,
  fetchCompatibilityRules,
  publishCatalogVersion,
} from '@/services/agrochemicalApi';
import type { AgrochemicalIngredient, CatalogVersion, TankMixRule } from '@/types/agriculture';
import { useAuthStore } from '@/stores/authStore';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useToast } from '@/components/ui/ToastNotification';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { getVietnamDateString } from '@/utils/formatters';
import { CatalogVersionImportModal } from '../components/catalog/CatalogVersionImportModal';
import { PromoteIngredientModal } from '../components/catalog/PromoteIngredientModal';
import { CompatibilityRulesTab } from '../components/catalog/CompatibilityRulesTab';
import { IcsPolicyConfigForm } from '../components/catalog/IcsPolicyConfigForm';

type CatalogTabKey = 'versions' | 'ingredients' | 'rules' | 'ics_policy';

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
  const [search, setSearch] = useState('');

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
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

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['agrochemical-versions'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-ingredients'] });
    queryClient.invalidateQueries({ queryKey: ['agrochemical-rules'] });
  };

  const filteredIngredients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ingredients;
    return ingredients.filter(
      (ing) =>
        ing.canonical_name.toLowerCase().includes(q) ||
        (ing.resistance_group || '').toLowerCase().includes(q) ||
        (ing.aliases || []).some((a) => a.toLowerCase().includes(q))
    );
  }, [ingredients, search]);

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

                    {isSystemAdmin && (ver.status === 'DRAFT' || ver.status === 'SCHEDULED') && (
                      <button
                        type="button"
                        disabled={publishingId === ver.id}
                        onClick={() => handlePublish(ver)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 print:hidden"
                      >
                        {publishingId === ver.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>Ban hành chính thức</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: INGREDIENTS */}
        {activeTab === 'ingredients' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 print:hidden">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm hoạt chất, biệt dược, mã kháng IRAC/FRAC..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                <span className="font-bold text-slate-500">Hiệu lực tại ngày:</span>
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
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="ALLOWED">✅ ALLOWED (Được phép)</option>
                <option value="RESTRICTED">⚠ RESTRICTED (Hạn chế)</option>
                <option value="BANNED">🚫 BANNED (Cấm lưu hành)</option>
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
                      <th className="p-2.5 border border-slate-200 font-black min-w-[180px]">Đặc tính &amp; An toàn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIngredients.map((ing) => (
                      <tr key={ing.id} className="hover:bg-slate-50 print:break-inside-avoid">
                        <td className="p-2.5 border border-slate-200 whitespace-normal break-words">
                          <strong className="text-slate-900 block">{ing.canonical_name}</strong>
                          {ing.aliases && ing.aliases.length > 0 && (
                            <span className="text-[11px] text-slate-500 block">
                              Biệt dược: {ing.aliases.join(', ')}
                            </span>
                          )}
                          {ing.cooperative_id && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                              Từ điển riêng HTX
                            </span>
                          )}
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
                          {ing.safety_notes || '—'}
                        </td>
                      </tr>
                    ))}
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

        {/* TAB 4: DYNAMIC ICS POLICY CONFIG */}
        {activeTab === 'ics_policy' && (
          <IcsPolicyConfigForm canEdit={canManageCoop} onSavedAndRecalculated={refreshAll} />
        )}
      </div>

      <CatalogVersionImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onSuccess={refreshAll}
      />

      <PromoteIngredientModal
        isOpen={isPromoteOpen}
        onClose={() => setIsPromoteOpen(false)}
        onSuccess={refreshAll}
      />
    </div>
  );
};

export default AgrochemicalCatalogPage;
