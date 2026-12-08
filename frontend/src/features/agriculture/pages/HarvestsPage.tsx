import React, { useState, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Wheat, Plus, ChevronRight, Boxes, Banknote, ShieldAlert, AlertTriangle } from 'lucide-react';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useToast } from '@/components/ui/ToastNotification';
import { fetchHarvests, createHarvest, deleteHarvest, auditQuotaHarvest } from '@/services/harvestApi';
import { fetchLots } from '@/services/lotApi';
import { fetchAllPlots, FarmPlot } from '@/services/farmPlotApi';
import { exportToExcel } from '@/utils/exportUtils';
import type { HarvestItem, Gs1LotItem } from '@/types/agriculture';

import { HarvestKpiStats } from '../components/HarvestKpiStats';
import { HarvestsTable } from '../components/HarvestsTable';
import { LotsInventoryTab } from '../components/LotsInventoryTab';
import { KcsHarvestModal } from '../components/KcsHarvestModal';
import { HarvestLabelPrintModal } from '../components/HarvestLabelPrintModal';
import { HarvestDrawer } from '../components/drawer/HarvestDrawer';
import { EditHarvestModal } from '../components/EditHarvestModal';

export const HarvestsPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();

  // Navigation tab
  const [activeTab, setActiveTab] = useState<'HARVESTS' | 'LOTS'>('HARVESTS');
  const [lotExternalFilter, setLotExternalFilter] = useState<string>('ALL');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedHarvestForPrint, setSelectedHarvestForPrint] = useState<HarvestItem | null>(null);
  const [selectedHarvestForDrawer, setSelectedHarvestForDrawer] = useState<HarvestItem | null>(null);
  const [selectedHarvestForEdit, setSelectedHarvestForEdit] = useState<HarvestItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HarvestItem | null>(null);
  const [auditQuotaTarget, setAuditQuotaTarget] = useState<HarvestItem | null>(null);
  const [auditQuotaDecision, setAuditQuotaDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [auditQuotaNote, setAuditQuotaNote] = useState('');

  const [searchParams, setSearchParams] = useSearchParams();
  const paramSeasonId = searchParams.get('season_id') || searchParams.get('seasonId');

  // Plots for Gate Check PHI verification
  const { data: plots = [] } = useQuery<FarmPlot[]>({
    queryKey: ['farmPlots', 'all'],
    queryFn: () => fetchAllPlots(),
  });

  // Query Harvests
  const { data: rawHarvestList = [], isLoading: isLoadingHarvests } = useQuery<HarvestItem[]>({
    queryKey: ['harvests'],
    queryFn: () => fetchHarvests(),
  });

  const harvestList = useMemo(() => {
    if (!paramSeasonId) return rawHarvestList;
    return rawHarvestList.filter((h) => h.crop_season_id === paramSeasonId);
  }, [rawHarvestList, paramSeasonId]);

  // Query GS1 Lots
  const { data: rawLotsList = [], isLoading: isLoadingLots } = useQuery<Gs1LotItem[]>({
    queryKey: ['gs1-lots'],
    queryFn: () => fetchLots(),
  });

  // Smart Alerts Summary
  const alertsSummary = useMemo(() => {
    const quarantinePlots = plots.filter((p) => p.status === 'IN_QUARANTINE');
    const overQuotaHarvests = harvestList.filter(
      (h) => (h as any).quota_audit_status === 'NEEDS_RECONCILIATION'
    );
    const recalledLots = rawLotsList.filter((l) => l.status === 'RECALLED');

    const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const todayMs = new Date(todayStr).getTime();
    const expiringLots = rawLotsList.filter((l) => {
      if (l.status === 'DISTRIBUTED' || l.status === 'REJECTED' || l.status === 'TRANSFORMED') return false;
      if (l.status === 'EXPIRED') return true;
      if (!l.expiry_date) return false;
      const expMs = new Date(l.expiry_date.slice(0, 10)).getTime();
      if (Number.isNaN(expMs)) return false;
      const daysLeft = Math.ceil((expMs - todayMs) / (1000 * 3600 * 24));
      return daysLeft <= 3;
    });

    return { quarantinePlots, overQuotaHarvests, recalledLots, expiringLots };
  }, [plots, harvestList, rawLotsList]);

  // KPI Metrics Calculation
  const kpiStats = useMemo(() => {
    const totalVolume = harvestList.reduce((acc, h) => acc + (Number(h.quantity_kg ?? (h as any).quantity) || 0), 0);
    const gradeAVolume = harvestList.reduce((acc, h) => acc + (Number(h.grade_a_kg) || 0), 0);
    const gradeAPercent = totalVolume > 0 ? Math.round((gradeAVolume / totalVolume) * 100) : 0;
    const totalLots = harvestList.length;

    return { totalVolume, gradeAVolume, gradeAPercent, totalLots };
  }, [harvestList]);

  // Create Harvest Mutation
  const createHarvestMutation = useMutation({
    mutationFn: async (payload: any) => {
      return createHarvest(payload);
    },
    onSuccess: (newItem: HarvestItem) => {
      showToast(`Ghi nhận thu hoạch thành công! Đã tự động sinh mã lô GS1: ${newItem.lot_code}`);
      setIsAddModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['harvests'] });
      queryClient.invalidateQueries({ queryKey: ['gs1-lots'] });
    },
    onError: (err: any) => {
      showToast(err.message || 'Ghi nhận thu hoạch thất bại.', 'error');
    },
  });

  // BKS Audit Over-Quota Harvest Mutation
  const auditQuotaMutation = useMutation({
    mutationFn: async ({ id, status, note }: { id: string; status: 'APPROVED' | 'REJECTED'; note?: string }) => {
      return auditQuotaHarvest(id, { status, note });
    },
    onSuccess: (_, vars) => {
      showToast(
        vars.status === 'APPROVED'
          ? 'BKS đã phê duyệt đối soát sản lượng vượt trần!'
          : 'BKS đã từ chối sản lượng vượt trần!'
      );
      setAuditQuotaTarget(null);
      setAuditQuotaNote('');
      queryClient.invalidateQueries({ queryKey: ['harvests'] });
      queryClient.invalidateQueries({ queryKey: ['cropSeasons'] });
    },
    onError: (err: any) => {
      showToast(err?.message || err?.response?.data?.message || 'Không thể xử lý duyệt BKS', 'error');
    },
  });

  // Delete Harvest Mutation
  const deleteHarvestMutation = useMutation({
    mutationFn: async (id: string) => {
      return deleteHarvest(id);
    },
    onSuccess: () => {
      showToast('Đã xóa phiếu thu hoạch và thu hồi mã lô GS1 nháp thành công!');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['harvests'] });
      queryClient.invalidateQueries({ queryKey: ['gs1-lots'] });
    },
    onError: (err: any) => {
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        err?.message ||
        'Không thể xóa phiếu thu hoạch';
      showToast(msg, 'error');
    },
  });

  const handleExportExcel = () => {
    if (rawHarvestList.length === 0) {
      showToast('Không có dữ liệu thu hoạch để xuất!', 'warning');
      return;
    }

    const exportData = rawHarvestList.map((item, idx) => ({
      STT: idx + 1,
      'Mã lệnh thu hoạch': item.harvest_code,
      'Mã lô GS1': item.lot_code,
      'Ngày thu hoạch': item.harvest_date,
      'Mã thửa đất': item.plot_code,
      'Tên thửa đất': item.plot_name,
      'Mùa vụ': item.crop_season_name || '—',
      'Tổng sản lượng (kg)': item.quantity_kg,
      'Grade A (kg)': item.grade_a_kg || 0,
      'Grade B (kg)': item.grade_b_kg || 0,
      'Hàng loại (kg)': item.reject_kg || 0,
      'Phẩm cấp KCS': item.quality_grade,
      'Độ ngọt Brix (°)': item.brix_level ?? '—',
      'Độ đồng đều (%)': item.uniformity_rate ?? '—',
      'Kiểm soát Gate PHI': item.is_phi_cleared ? 'Đạt an toàn PHI' : 'Vi phạm PHI',
      'Kết quả Quick Lab':
        item.kcs_quick_lab?.test_result === 'LAB_PASSED'
          ? 'Âm tính (Pass)'
          : item.kcs_quick_lab?.test_result === 'LAB_REJECTED'
          ? 'Dương tính (Reject)'
          : 'Chưa xét nghiệm',
    }));

    exportToExcel(exportData, `Danh_Sach_Thu_Hoach_KCS_GS1_${activeCooperative?.id || 'HTX'}`, 'ThuHoachKCS');
    showToast('Xuất danh sách thu hoạch sang file Excel (.xlsx) thành công!');
  };

  return (
    <div className="space-y-4 pb-12 animate-fade-in text-[13px] text-slate-700">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white p-4.5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 shadow-2xs">
            <Wheat className="h-6 w-6" strokeWidth={2.2} />
          </div>
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-400">
              <span className="font-bold text-slate-700">
                {activeCooperative?.legal_name || 'Hợp tác xã'}
              </span>
              <ChevronRight className="h-3 w-3 text-slate-300" />
              <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.2 rounded-full font-bold">
                Chuẩn GS1 Traceability
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
              Quản Lý Thu Hoạch, KCS & Lô Hàng GS1
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/finance?tab=harvest-settlements')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 shadow-2xs transition hover:bg-emerald-100 active:scale-98 cursor-pointer shrink-0"
            title="Mở Bảng kê quyết toán & Cấn trừ nợ nông sản (Điều 74 Luật HTX)"
          >
            <Banknote className="w-4 h-4 text-emerald-700" />
            <span>Quyết toán nông sản</span>
          </button>
          {activeTab === 'HARVESTS' && (
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 active:scale-98 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Ghi nhận thu hoạch mới</span>
            </button>
          )}
        </div>
      </div>

      {/* Workflow 4-Step Guide Bar */}
      <div className="px-4 py-2.5 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-emerald-950 shadow-2xs">
        <span className="font-extrabold text-emerald-800">Quy trình thu hoạch &amp; GS1:</span>
        <span><strong>1.</strong> Kiểm tra PHI &amp; Cân KCS</span>
        <span className="text-emerald-400">→</span>
        <span><strong>2.</strong> Sinh mã lô GS1 &amp; In tem QR</span>
        <span className="text-emerald-400">→</span>
        <span><strong>3.</strong> Đóng gói / Chia tách / Phân phối</span>
        <span className="text-emerald-400">→</span>
        <span><strong>4.</strong> Quyết toán nông sản cho xã viên</span>
      </div>

      {/* Smart Alerts Banners */}
      {(alertsSummary.quarantinePlots.length > 0 ||
        alertsSummary.overQuotaHarvests.length > 0 ||
        alertsSummary.recalledLots.length > 0 ||
        alertsSummary.expiringLots.length > 0) && (
        <div className="space-y-2">
          {alertsSummary.quarantinePlots.length > 0 && (
            <div className="px-4 py-2.5 rounded-2xl border border-amber-300 bg-amber-50/90 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 shadow-2xs">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Cảnh báo cách ly PHI:</strong> Có{' '}
                  <strong>{alertsSummary.quarantinePlots.length} thửa đất</strong> đang khóa cách ly thuốc BVTV (
                  {alertsSummary.quarantinePlots
                    .slice(0, 3)
                    .map((p) => `${p.plot_code}${p.quarantine_until ? ` đến ${p.quarantine_until.slice(0, 10)}` : ''}`)
                    .join(', ')}
                  {alertsSummary.quarantinePlots.length > 3 ? '...' : ''}) — chưa được phép thu hoạch.
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/agriculture/logs')}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] transition cursor-pointer whitespace-nowrap"
              >
                Xem Bàn Giám Sát PHI
              </button>
            </div>
          )}

          {alertsSummary.overQuotaHarvests.length > 0 && (
            <div className="px-4 py-2.5 rounded-2xl border border-rose-300 bg-rose-50/90 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950 shadow-2xs">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Cảnh báo vượt trần sinh thái:</strong> Có{' '}
                  <strong>{alertsSummary.overQuotaHarvests.length} phiếu thu hoạch</strong> vượt định mức thửa đất, đang chờ Ban Kiểm Soát (BKS) đối soát thực địa.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('HARVESTS');
                  setAuditQuotaTarget(alertsSummary.overQuotaHarvests[0]);
                  setAuditQuotaDecision('APPROVED');
                  setAuditQuotaNote('');
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold text-[11px] transition cursor-pointer whitespace-nowrap"
              >
                Đối soát BKS ngay
              </button>
            </div>
          )}

          {(alertsSummary.recalledLots.length > 0 || alertsSummary.expiringLots.length > 0) && (
            <div className="px-4 py-2.5 rounded-2xl border border-rose-300 bg-rose-50/70 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950 shadow-2xs">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Cảnh báo Vòng đời Lô GS1:</strong>{' '}
                  {alertsSummary.recalledLots.length > 0 && (
                    <span className="font-bold text-rose-800">
                      {alertsSummary.recalledLots.length} lô đang THU HỒI KHẨN CẤP
                      {alertsSummary.expiringLots.length > 0 ? ' • ' : '.'}
                    </span>
                  )}
                  {alertsSummary.expiringLots.length > 0 && (
                    <span>
                      {alertsSummary.expiringLots.length} lô đã hết hạn hoặc cận hạn sử dụng (≤ 3 ngày).
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {alertsSummary.recalledLots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLotExternalFilter('RECALLED');
                      setActiveTab('LOTS');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold text-[11px] transition cursor-pointer whitespace-nowrap"
                  >
                    Xem lô thu hồi
                  </button>
                )}
                {alertsSummary.expiringLots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLotExternalFilter('EXPIRING_SOON');
                      setActiveTab('LOTS');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] transition cursor-pointer whitespace-nowrap"
                  >
                    Xem lô cận/hết hạn
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tabs navigation */}
      <div className="flex items-center border-b border-slate-200 gap-2 mb-1">
        <button
          type="button"
          onClick={() => setActiveTab('HARVESTS')}
          className={`flex items-center gap-2 py-2.5 px-4 font-bold text-xs border-b-2 -mb-px transition-all cursor-pointer ${
            activeTab === 'HARVESTS'
              ? 'border-emerald-700 text-emerald-800 bg-white rounded-t-xl shadow-2xs'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Wheat className="w-4 h-4" />
          <span>Lệnh Thu Hoạch & Nghiệm Thu KCS ({harvestList.length})</span>
          {alertsSummary.overQuotaHarvests.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
              {alertsSummary.overQuotaHarvests.length} chờ BKS
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('LOTS')}
          className={`flex items-center gap-2 py-2.5 px-4 font-bold text-xs border-b-2 -mb-px transition-all cursor-pointer ${
            activeTab === 'LOTS'
              ? 'border-emerald-700 text-emerald-800 bg-white rounded-t-xl shadow-2xs'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Vòng Đời Lô Hàng GS1 ({rawLotsList.length})</span>
          {(alertsSummary.recalledLots.length + alertsSummary.expiringLots.length) > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-600 text-white">
              {alertsSummary.recalledLots.length + alertsSummary.expiringLots.length} cảnh báo
            </span>
          )}
        </button>
      </div>

      {/* Active Season Filter Indicator */}
      {paramSeasonId && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-xs font-bold flex items-center justify-between shadow-2xs">
          <span>Đang lọc lệnh thu hoạch theo mã mùa vụ: <code className="font-mono bg-blue-100 px-1 py-0.5 rounded">{paramSeasonId}</code></span>
          <button
            type="button"
            onClick={() => {
              searchParams.delete('season_id');
              searchParams.delete('seasonId');
              setSearchParams(searchParams);
            }}
            className="text-blue-700 hover:text-blue-950 underline cursor-pointer text-xs font-bold"
          >
            Bỏ lọc (Xem toàn bộ)
          </button>
        </div>
      )}

      {/* TAB 1: HARVESTS & KCS */}
      {activeTab === 'HARVESTS' && (
        <div className="space-y-4 pt-1">
          <HarvestKpiStats
            totalVolume={kpiStats.totalVolume}
            gradeAVolume={kpiStats.gradeAVolume}
            gradeAPercent={kpiStats.gradeAPercent}
            totalLots={kpiStats.totalLots}
          />

          <div className="w-full">
            <HarvestsTable
              harvests={harvestList}
              activeHarvestId={selectedHarvestForDrawer?.id || null}
              isLoading={isLoadingHarvests}
              onSelectHarvest={(id) => {
                const item = harvestList.find((h) => h.id === id);
                if (item) setSelectedHarvestForDrawer(item);
              }}
              onExportExcel={handleExportExcel}
              onViewDetail={(h) => setSelectedHarvestForDrawer(h)}
              onEdit={(h) => setSelectedHarvestForEdit(h)}
              onDelete={(h) => setDeleteTarget(h)}
              onPrintLabel={(h) => setSelectedHarvestForPrint(h)}
              onOpenAddModal={() => setIsAddModalOpen(true)}
              onAuditQuota={(h) => {
                setAuditQuotaTarget(h);
                setAuditQuotaDecision('APPROVED');
                setAuditQuotaNote('');
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 2: GS1 LOTS INVENTORY */}
      {activeTab === 'LOTS' && (
        <LotsInventoryTab
          lots={rawLotsList}
          isLoading={isLoadingLots}
          externalStatusFilter={lotExternalFilter}
        />
      )}

      {/* Modals */}
      <KcsHarvestModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        plots={plots}
        onSubmit={async (payload) => {
          await createHarvestMutation.mutateAsync(payload);
        }}
        isSubmitting={createHarvestMutation.isPending}
      />

      <HarvestLabelPrintModal
        isOpen={!!selectedHarvestForPrint}
        onClose={() => setSelectedHarvestForPrint(null)}
        harvest={selectedHarvestForPrint}
      />

      <HarvestDrawer
        isOpen={Boolean(selectedHarvestForDrawer)}
        onClose={() => setSelectedHarvestForDrawer(null)}
        harvest={selectedHarvestForDrawer}
        onEdit={(h) => {
          setSelectedHarvestForDrawer(null);
          setSelectedHarvestForEdit(h);
        }}
        onPrintLabel={(h) => {
          setSelectedHarvestForDrawer(null);
          setSelectedHarvestForPrint(h);
        }}
      />

      <EditHarvestModal
        isOpen={!!selectedHarvestForEdit}
        onClose={() => setSelectedHarvestForEdit(null)}
        harvest={selectedHarvestForEdit}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['harvests'] });
          queryClient.invalidateQueries({ queryKey: ['gs1-lots'] });
        }}
      />

      {/* Delete Harvest Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-rose-200 shadow-xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-rose-900">
                Xác nhận xóa lệnh thu hoạch nháp
              </h3>
              <p className="text-slate-600 mt-1 leading-relaxed">
                Bạn có chắc chắn muốn xóa phiếu <strong className="font-mono">{deleteTarget.harvest_code}</strong>{' '}
                (Mã lô GS1: <strong className="font-mono">{deleteTarget.lot_code || '—'}</strong>,{' '}
                <strong>{Number(deleteTarget.quantity_kg || 0).toLocaleString('vi-VN')} kg</strong>)?
              </p>
              <p className="text-[11px] text-rose-700 font-semibold mt-1.5">
                Thao tác sẽ thu hồi mã lô GS1 nháp chưa đóng gói/chưa quyết toán và ghi nhật ký kiểm toán.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteHarvestMutation.isPending}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={deleteHarvestMutation.isPending}
                onClick={() => deleteHarvestMutation.mutate(deleteTarget.id)}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {deleteHarvestMutation.isPending ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BKS Over-Quota Audit Modal */}
      {auditQuotaTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-amber-200 shadow-xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-amber-900">
                Ban Kiểm Soát Đối Soát Sản Lượng Vượt Trần PUC
              </h3>
              <p className="text-slate-600 mt-1">
                Phiếu thu hoạch <strong className="font-mono">{auditQuotaTarget.harvest_code}</strong> ({auditQuotaTarget.plot_code}) vượt trần{' '}
                <strong className="text-amber-800">+{Number(auditQuotaTarget.quota_excess_kg || 0).toLocaleString('vi-VN')} kg</strong>.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Quyết định của Ban Kiểm Soát (*)</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAuditQuotaDecision('APPROVED')}
                    className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                      auditQuotaDecision === 'APPROVED'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Phê duyệt (Hợp lệ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditQuotaDecision('REJECTED')}
                    className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                      auditQuotaDecision === 'REJECTED'
                        ? 'bg-rose-700 text-white border-rose-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Từ chối (Trà trộn/Gian lận)
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Biên bản xác minh thực địa</label>
                <textarea
                  rows={3}
                  value={auditQuotaNote}
                  onChange={(e) => setAuditQuotaNote(e.target.value)}
                  placeholder="Ghi rõ lý do vượt năng suất thực tế hoặc quyết định từ chối..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAuditQuotaTarget(null)}
                disabled={auditQuotaMutation.isPending}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={auditQuotaMutation.isPending}
                onClick={() =>
                  auditQuotaMutation.mutate({
                    id: auditQuotaTarget.id,
                    status: auditQuotaDecision,
                    note: auditQuotaNote.trim() || undefined,
                  })
                }
                className="px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {auditQuotaMutation.isPending ? 'Đang lưu...' : 'Xác nhận quyết định BKS'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
