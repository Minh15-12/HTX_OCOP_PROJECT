import React from 'react';
import {
  ChevronRight,
  Send,
  Lock,
  Plus,
  CheckCircle2,
  Coins,
  Loader2,
  RefreshCw,
  XCircle,
  Ban,
  AlertTriangle,
  Edit3,
  Printer,
} from 'lucide-react';
import { ProfitKpiCards, getSurplusPlanStatusLabel } from '../components/profit/ProfitKpiCards';
import { ProfitAllocationTable } from '../components/profit/ProfitAllocationTable';
import { ProfitCharts } from '../components/profit/ProfitCharts';
import { CreateSurplusPlanModal } from '../components/profit/CreateSurplusPlanModal';
import { SurplusReconciliationCard } from '../components/profit/SurplusReconciliationCard';
import { SurplusVoucherPrintModal } from '../components/profit/SurplusVoucherPrintModal';
import { SurplusPlanSummaryPrintModal } from '../components/profit/SurplusPlanSummaryPrintModal';
import { MemberMySurplusView } from '../components/profit/MemberMySurplusView';
import { ExecuteSurplusModal } from '../components/profit/ExecuteSurplusModal';
import { SurplusActionReasonModal } from '../components/profit/SurplusActionReasonModal';
import { useProfitPageData } from '../hooks/useProfitPageData';

export const ProfitPage: React.FC = () => {
  const vm = useProfitPageData();

  if (!vm.canReadAllSurplus) {
    return <MemberMySurplusView />;
  }

  if (vm.isLoadingPlans) {
    return (
      <div className="flex items-center justify-center min-h-[400px] w-full">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
          <span className="text-xs font-semibold text-slate-500">Đang tải kế hoạch phân phối thặng dư...</span>
        </div>
      </div>
    );
  }

  const renderToast = () =>
    vm.toast && (
      <div
        className={`fixed top-4 right-4 z-[70] max-w-md px-4 py-3 rounded-xl shadow-modal text-white text-xs font-extrabold flex items-center gap-2 ${
          vm.toast.type === 'danger' ? 'bg-rose-600' : 'bg-emerald-600'
        }`}
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span className="break-words">{vm.toast.message}</span>
      </div>
    );

  // TRUTHFUL EMPTY STATE - When no plan exists in database
  if (!vm.isLoadingPlans && vm.apiPlans.length === 0) {
    return (
      <div className="space-y-4 pb-12 animate-fade-in font-sans text-[13px] text-slate-700">
        {renderToast()}

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
              <span>Quản trị HTX</span>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-slate-800">Phân chia thặng dư &amp; Lợi nhuận</span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
              Phân chia Thặng dư Xã viên theo Luật HTX 2023
            </h1>
          </div>

          {vm.canManageSurplus && (
            <button
              type="button"
              onClick={() => {
                vm.setEditingPlan(null);
                vm.setIsCreateModalOpen(true);
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Lập phương án mới
            </button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center shadow-xs flex flex-col items-center justify-center space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shadow-inner">
            <Coins className="w-8 h-8" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h3 className="text-base font-black text-slate-900">
              Chưa có Phương án Phân chia Thặng dư nào
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Hợp tác xã chưa khởi tạo phương án phân phối thặng dư cho niên độ hiện tại. Hệ thống sẽ tự động đối chiếu Sổ cái/Sổ quỹ, quét xã viên hoạt động và tính toán phân bổ minh bạch theo Luật HTX 2023.
            </p>
          </div>
          {vm.canManageSurplus && (
            <button
              type="button"
              onClick={() => {
                vm.setEditingPlan(null);
                vm.setIsCreateModalOpen(true);
              }}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Khởi tạo phương án phân chia thặng dư đầu tiên</span>
            </button>
          )}
        </div>

        <CreateSurplusPlanModal
          isOpen={vm.isCreateModalOpen}
          onClose={() => vm.setIsCreateModalOpen(false)}
          onSubmit={(form) => vm.createPlanMutation.mutate(form)}
          isPending={vm.createPlanMutation.isPending}
        />
      </div>
    );
  }

  const planData = vm.planData;
  const isEditableStatus = planData?.status === 'DRAFT' || planData?.status === 'REJECTED';

  return (
    <div className="space-y-4 pb-12 animate-fade-in font-sans text-[13px] text-slate-700">
      {renderToast()}

      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
            <span>Quản trị HTX</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-slate-800">Phân chia thặng dư &amp; Lợi nhuận (Luật HTX 2023)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Phân chia Thặng dư Xã viên theo Giao dịch Nội bộ
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                planData.status === 'EXECUTED'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : planData.status === 'APPROVED'
                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                  : planData.status === 'SUBMITTED'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : planData.status === 'REJECTED' || planData.status === 'CANCELLED'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {getSurplusPlanStatusLabel(planData.status)}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Trích Quỹ chung không chia (&ge; 5%) và phân phối thặng dư theo mức độ sử dụng dịch vụ (&ge; 51% theo Điều 83–85 Luật HTX 17/2023/QH15 &amp; TT 71/2024/TT-BTC)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => vm.setIsSummaryPrintOpen(true)}
            className="px-3 py-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs rounded-xl shadow-2xs inline-flex items-center gap-1.5 transition cursor-pointer"
            title="In hoặc xuất PDF/Excel Bảng tổng hợp Phương án phân phối thặng dư toàn HTX"
          >
            <Printer className="w-3.5 h-3.5" /> In / Xuất Bảng tổng hợp
          </button>

          {isEditableStatus && vm.canManageSurplus && (
            <>
              <button
                type="button"
                onClick={() => {
                  vm.setEditingPlan(planData);
                  vm.setIsCreateModalOpen(true);
                }}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs rounded-xl shadow-2xs inline-flex items-center gap-1.5 transition cursor-pointer"
                title="Chỉnh sửa tham số phân bổ phương án"
              >
                <Edit3 className="w-3.5 h-3.5" /> Chỉnh sửa
              </button>
              <button
                type="button"
                onClick={() => vm.recalculatePlanMutation.mutate(planData.id)}
                disabled={vm.recalculatePlanMutation.isPending}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs rounded-xl shadow-2xs inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                title="Đồng bộ lại dữ liệu sổ sách và tính lại phân bổ"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${vm.recalculatePlanMutation.isPending ? 'animate-spin' : ''}`} /> Tính lại
              </button>
              <button
                type="button"
                onClick={() => vm.setReasonModalMode('cancel')}
                disabled={vm.cancelPlanMutation.isPending}
                className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl shadow-2xs inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" /> Hủy
              </button>
              <button
                type="button"
                onClick={() => vm.submitPlanMutation.mutate(planData.id)}
                disabled={vm.submitPlanMutation.isPending}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> Gửi trình duyệt
              </button>
            </>
          )}

          {planData.status === 'SUBMITTED' && vm.canApproveSurplus && (
            <>
              <button
                type="button"
                onClick={() => vm.setReasonModalMode('reject')}
                disabled={vm.rejectPlanMutation.isPending}
                className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl shadow-2xs inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" /> Từ chối
              </button>
              <button
                type="button"
                onClick={() => vm.approvePlanMutation.mutate(planData.id)}
                disabled={vm.approvePlanMutation.isPending}
                className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" /> Giám đốc Phê duyệt
              </button>
            </>
          )}

          {planData.status === 'APPROVED' && vm.canManageSurplus && (
            <button
              type="button"
              onClick={() => vm.setIsExecuteModalOpen(true)}
              disabled={vm.executePlanMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              title="Mở bảng xác nhận kênh chi trả tiền mặt/ngân hàng hoặc tái đầu tư vốn góp"
            >
              <CheckCircle2 className="w-4 h-4" /> Thực thi Chi trả &amp; Tái đầu tư...
            </button>
          )}

          {vm.canManageSurplus && (
            <button
              type="button"
              onClick={() => {
                vm.setEditingPlan(null);
                vm.setIsCreateModalOpen(true);
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Tạo đợt phân chia mới
            </button>
          )}
        </div>
      </div>

      {/* Rejection or Cancellation Alert Banner */}
      {planData.status === 'REJECTED' && planData.rejection_reason && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Phương án bị từ chối phê duyệt{planData.rejector_name ? ` bởi ${planData.rejector_name}` : ''}:</strong>{' '}
            <span>{planData.rejection_reason}</span>
            <p className="text-[11px] text-amber-700 mt-0.5">
              Vui lòng bấm <strong>Chỉnh sửa</strong> hoặc <strong>Tính lại</strong> sau đó gửi trình duyệt lại.
            </p>
          </div>
        </div>
      )}

      {planData.status === 'CANCELLED' && planData.cancellation_reason && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-xs text-rose-900">
          <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong>Phương án đã bị hủy{planData.canceller_name ? ` bởi ${planData.canceller_name}` : ''}:</strong>{' '}
            <span>{planData.cancellation_reason}</span>
          </div>
        </div>
      )}

      {/* TOP 5 KPI STATS CARDS */}
      <ProfitKpiCards
        totalNetProfit={vm.totalSurplus}
        unallocatedCommonFundAmount={vm.totalRetainedFunds}
        patronageAmount={vm.patronageAmount}
        distributedProfitAmount={vm.distributedProfitAmount}
        distributedProfitPct={vm.distributedProfitPct}
        selectedPlanId={vm.activePlanId}
        setSelectedPlanId={vm.setSelectedPlanId}
        apiPlans={vm.apiPlans}
      />

      <SurplusReconciliationCard
        planData={planData}
        canManageSurplus={vm.canManageSurplus}
        onNotify={vm.triggerToast}
      />

      {/* MAIN ALLOCATION TABLE */}
      {vm.isLoadingDetail ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-emerald-600 animate-spin mr-2" />
          <span className="text-xs text-slate-500">Đang nạp danh sách phân bổ thặng dư xã viên...</span>
        </div>
      ) : (
        <ProfitAllocationTable
          surplusItems={vm.surplusItems}
          filteredSurplusItems={vm.filteredSurplusItems}
          selectedSurplusItem={vm.selectedSurplusItem}
          setSelectedSurplusItem={vm.setSelectedSurplusItem}
          search={vm.search}
          setSearch={vm.setSearch}
          profitStatusFilter={vm.profitStatusFilter}
          setProfitStatusFilter={vm.setProfitStatusFilter}
          currentPage={vm.currentPage}
          setCurrentPage={vm.setCurrentPage}
          pageSize={vm.pageSize}
          setPageSize={vm.setPageSize}
          planStatus={planData.status}
          canManageSurplus={vm.canManageSurplus}
          onToggleReinvest={() => vm.setIsExecuteModalOpen(true)}
          onOpenPrintModal={() => vm.setIsPrintModalOpen(true)}
        />
      )}

      {/* CHARTS */}
      <ProfitCharts pieData={vm.pieData} barData={vm.barData} />

      {/* MODALS */}
      <CreateSurplusPlanModal
        isOpen={vm.isCreateModalOpen}
        editingPlan={vm.editingPlan}
        serverError={vm.toast?.type === 'danger' ? vm.toast.message : null}
        onClose={() => {
          vm.setIsCreateModalOpen(false);
          vm.setEditingPlan(null);
        }}
        onSubmit={(form) => {
          if (vm.editingPlan?.id) {
            vm.updatePlanMutation.mutate({ id: vm.editingPlan.id, payload: form });
          } else {
            vm.createPlanMutation.mutate(form);
          }
        }}
        isPending={vm.createPlanMutation.isPending || vm.updatePlanMutation.isPending}
      />

      {vm.activeSurplusPlan && (
        <>
          <SurplusVoucherPrintModal
            isOpen={vm.isPrintModalOpen}
            onClose={() => vm.setIsPrintModalOpen(false)}
            selectedSurplusItem={vm.selectedSurplusItem}
            surplusPlan={vm.activeSurplusPlan}
          />
          <SurplusPlanSummaryPrintModal
            isOpen={vm.isSummaryPrintOpen}
            onClose={() => vm.setIsSummaryPrintOpen(false)}
            surplusPlan={vm.activeSurplusPlan}
            allocations={vm.surplusItems}
          />
        </>
      )}

      <ExecuteSurplusModal
        isOpen={vm.isExecuteModalOpen}
        onClose={() => vm.setIsExecuteModalOpen(false)}
        onConfirm={(options) => vm.executePlanMutation.mutate({ id: planData.id, options })}
        isPending={vm.executePlanMutation.isPending}
        plan={planData}
        allocations={vm.surplusItems}
      />

      <SurplusActionReasonModal
        mode={vm.reasonModalMode}
        planCode={planData.plan_code}
        financialYear={planData.financial_year}
        isPending={vm.rejectPlanMutation.isPending || vm.cancelPlanMutation.isPending}
        onClose={() => vm.setReasonModalMode(null)}
        onConfirm={(reason) => {
          if (vm.reasonModalMode === 'reject') {
            vm.rejectPlanMutation.mutate({ id: planData.id, reason });
          } else if (vm.reasonModalMode === 'cancel') {
            vm.cancelPlanMutation.mutate({ id: planData.id, reason });
          }
        }}
      />
    </div>
  );
};

export default ProfitPage;
