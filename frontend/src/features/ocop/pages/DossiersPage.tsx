import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, FileSpreadsheet, Loader2, AlertTriangle, Trash2 } from 'lucide-react';
import { ocopServiceFull, OcopDossierItem } from '../../../services/ocopService';
import { Qd148DocumentModal } from '../components/Qd148DocumentModal';
import { exportToExcel } from '@/utils/exportUtils';
import { DossiersKpiCards } from '../components/DossiersKpiCards';
import { DossiersStatsCharts } from '../components/DossiersStatsCharts';
import { DossiersTable } from '../components/DossiersTable';
import { OcopCertificationLifecycleCard } from '../components/OcopCertificationLifecycleCard';
import { DossierQuickPreviewDrawer } from '../components/DossierQuickPreviewDrawer';

export const DossiersPage: React.FC = () => {
  const navigate = useNavigate();
  const [dossiers, setDossiers] = useState<OcopDossierItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [activeTabFilter, setActiveTabFilter] = useState<'ALL' | 'PROCESSING' | 'COMPLETED' | 'CERTIFIED'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [versionFilter, setVersionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [selectedDossier, setSelectedDossier] = useState<OcopDossierItem | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dossierToDelete, setDossierToDelete] = useState<OcopDossierItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await ocopServiceFull.getDossiersList();
      setDossiers(data);
    } catch (err: any) {
      console.error('Failed to load OCOP dossiers:', err);
      setLoadError(err?.message || err?.response?.data?.message || 'Không thể tải danh sách hồ sơ OCOP từ máy chủ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const categoryOptions = React.useMemo(() => {
    const base = new Set<string>(['Thực phẩm', 'Đồ uống', 'Thảo dược']);
    dossiers.forEach((d) => {
      const first = d.productCategory?.split('(')[0]?.trim();
      if (first) base.add(first);
    });
    return Array.from(base);
  }, [dossiers]);

  const versionOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    dossiers.forEach((d) => {
      const code = d.criteriaVersionCode;
      if (code && !map.has(code)) {
        const groupPrefix = d.criteriaProductGroupCode ? `${d.criteriaProductGroupCode} · ` : '';
        map.set(code, `${groupPrefix}${code}`);
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [dossiers]);

  const filteredDossiers = React.useMemo(() => {
    return dossiers.filter((d) => {
      const matchesSearch =
        d.productName.toLowerCase().includes(search.toLowerCase()) ||
        d.code.toLowerCase().includes(search.toLowerCase()) ||
        d.subjectName.toLowerCase().includes(search.toLowerCase()) ||
        (d.criteriaVersionCode || '').toLowerCase().includes(search.toLowerCase());

      const matchesCategory = categoryFilter === 'ALL' || d.productCategory.includes(categoryFilter);
      const matchesVersion = versionFilter === 'ALL' || d.criteriaVersionCode === versionFilter;
      const matchesStatus = statusFilter === 'ALL' || d.status === statusFilter;

      let matchesTab = true;
      if (activeTabFilter === 'PROCESSING') {
        matchesTab = ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'READY_FOR_SUBMISSION', 'IN_EVALUATION', 'NEED_REVISION'].includes(d.status);
      } else if (activeTabFilter === 'COMPLETED') {
        matchesTab = d.status === 'APPROVED';
      } else if (activeTabFilter === 'CERTIFIED') {
        matchesTab = d.status === 'CERTIFIED';
      }

      return matchesSearch && matchesCategory && matchesVersion && matchesStatus && matchesTab;
    });
  }, [dossiers, search, categoryFilter, versionFilter, statusFilter, activeTabFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, activeTabFilter, categoryFilter, versionFilter, statusFilter]);

  const handleExportExcel = () => {
    const exportData = filteredDossiers.map((d) => ({
      'Mã hồ sơ': d.code,
      'Sản phẩm': d.productName,
      'Chủ thể': d.subjectName,
      'Nhóm sản phẩm': d.productCategory,
      'Điểm tự đánh giá': d.totalScore,
      'Trạng thái': d.statusLabel,
      'Ngày nộp': d.submissionDate,
    }));
    exportToExcel(exportData, 'Danh_Sach_Ho_So_OCOP', 'HoSoOCOP');
  };

  const handleResetFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
    setVersionFilter('ALL');
    setStatusFilter('ALL');
    setActiveTabFilter('ALL');
    setCurrentPage(1);
  };

  const handleDeleteConfirm = async () => {
    if (!dossierToDelete) return;
    try {
      setIsDeleting(true);
      setDeleteError(null);
      await ocopServiceFull.deleteDossier(dossierToDelete.id);
      setDossiers((prev) => prev.filter((d) => d.id !== dossierToDelete.id));
      if (selectedDossier?.id === dossierToDelete.id) {
        setSelectedDossier(null);
      }
      setDossierToDelete(null);
    } catch (err: any) {
      console.error('Lỗi khi xóa hồ sơ OCOP:', err);
      setDeleteError(err?.message || err?.response?.data?.message || 'Không thể xóa hồ sơ OCOP');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-500 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
        <span className="text-sm font-semibold">Đang tải danh sách hồ sơ OCOP...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-20 animate-fade-in text-slate-800">
      {/* Top Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Hồ sơ & Chấm điểm OCOP
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Quản lý hồ sơ đăng ký, tự đánh giá và chấm điểm sản phẩm OCOP theo Bộ tiêu chí QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto">
          <div className="relative flex-1 min-w-[180px] sm:flex-none sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm kiếm hồ sơ, sản phẩm, mã..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs shadow-2xs transition-all shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel
          </button>

          <button
            onClick={() => navigate('/ocop/dossiers/new')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-sm transition-all shrink-0 active:scale-98 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" /> Thêm hồ sơ OCOP
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between gap-3 text-xs text-rose-800">
          <span className="font-bold">{loadError}</span>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 rounded-xl bg-white border border-rose-300 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 4 KPI Top Stat Cards */}
      <DossiersKpiCards dossiers={dossiers} />

      {/* 3 Visual Progress & Classification Charts */}
      <DossiersStatsCharts dossiers={dossiers} />

      {/* Full-width Table & Charts */}
      <div className="space-y-6">
        <DossiersTable
          dossiers={filteredDossiers}
          selectedDossier={selectedDossier}
          onSelectDossier={setSelectedDossier}
          onDeleteDossier={(d) => setDossierToDelete(d)}
          activeTabFilter={activeTabFilter}
          setActiveTabFilter={setActiveTabFilter}
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          categoryOptions={categoryOptions}
          versionFilter={versionFilter}
          setVersionFilter={setVersionFilter}
          versionOptions={versionOptions}
          onResetFilters={handleResetFilters}
          currentPage={currentPage}
          pageSize={pageSize}
          setCurrentPage={setCurrentPage}
          setPageSize={setPageSize}
        />

        {/* OCOP Certification Lifecycle (36 Months) Tracking Card */}
        <OcopCertificationLifecycleCard dossiers={dossiers} />
      </div>

      {/* Slide-over Preview Drawer */}
      <DossierQuickPreviewDrawer
        isOpen={Boolean(selectedDossier)}
        onClose={() => setSelectedDossier(null)}
        dossier={selectedDossier}
        onOpenQd148Modal={() => setIsFormModalOpen(true)}
      />

      {/* QĐ 148 Export Modal */}
      {selectedDossier && (
        <Qd148DocumentModal
          isOpen={isFormModalOpen}
          onClose={() => setIsFormModalOpen(false)}
          dossier={selectedDossier}
        />
      )}

      {/* Delete Confirmation Modal */}
      {dossierToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-slide-in-up">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-black text-sm text-slate-900">Xác nhận xóa hồ sơ OCOP</h4>
                <p className="text-xs text-slate-500">Thao tác này sẽ xóa hồ sơ và toàn bộ dữ liệu tự đánh giá liên quan.</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <div>Mã hồ sơ: <strong className="font-mono text-slate-800">{dossierToDelete.code}</strong></div>
              <div>Sản phẩm: <strong className="text-slate-900">{dossierToDelete.productName}</strong></div>
              <div>Trạng thái: <span className="font-semibold text-amber-700">{dossierToDelete.statusLabel}</span></div>
            </div>

            {deleteError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium">
                {deleteError}
              </div>
            )}

            <p className="text-[11.5px] text-slate-500">
              * Căn cứ QĐ 148/QĐ-TTg: Chỉ cho phép xóa hồ sơ ở trạng thái <strong>Bản nháp</strong> hoặc <strong>Đang tự đánh giá</strong> chưa nộp chính thức.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDossierToDelete(null);
                  setDeleteError(null);
                }}
                disabled={isDeleting}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white font-black text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xác nhận xóa</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DossiersPage;
