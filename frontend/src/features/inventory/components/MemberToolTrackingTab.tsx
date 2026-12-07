import React from 'react';
import { Wrench, Plus, CheckCircle2, ShieldCheck, Download, Award, Clock, Activity } from 'lucide-react';
import { Material } from '../../../types/inventory';
import { AssetTagQRModal } from './AssetTagQRModal';
import { ToolRecalibrateModal } from './ToolRecalibrateModal';
import { useMemberToolTracking } from './tools/useMemberToolTracking';
import { ToolTrackingTableSection } from './tools/ToolTrackingTableSection';
import { ToolAssignAndReplaceModals } from './tools/ToolAssignAndReplaceModals';

interface MemberToolTrackingTabProps {
  materials: Material[];
}

export const MemberToolTrackingTab: React.FC<MemberToolTrackingTabProps> = ({ materials }) => {
  const vm = useMemberToolTracking(materials);

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-900 text-white rounded-2xl p-4.5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-emerald-300 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-wide uppercase">
                Tài Khoản Ngoài Bảng 005 — Công Cụ Dụng Cụ Lâu Bền Giao Xã Viên
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-400 text-emerald-950">
                Thông tư 71/2024/TT-BTC
              </span>
            </div>
            <p className="text-xs text-emerald-100/90 mt-0.5">
              Theo dõi định danh từng kéo tỉa cành, bình phun điện, thiết bị đo Brix/pH cấp cho hộ xã viên. Tích hợp kiểm định KCS OCOP 4 sao và In Tem QR GS1.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={vm.exportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition-all cursor-pointer border border-white/20"
            title="Xuất bảng kê nông cụ theo dõi TK 005 ra file Excel cho laptop"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất Excel</span>
          </button>
          <button
            type="button"
            onClick={() => vm.setIsAssignModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs active:scale-98"
          >
            <Plus className="w-4 h-4" />
            <span>Cấp Nông Cụ Mới</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Tổng CCDC Ngoài Bảng</span>
            <Wrench className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-slate-900">{vm.kpiStats.total}</span>
            <span className="text-[11px] text-emerald-600 font-bold">({vm.kpiStats.inUse} đang dùng)</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1">TK 005 theo Thông tư 71/2024</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Thiết Bị Đo Lường KCS</span>
            <Award className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-slate-900">{vm.kpiStats.kcsTotal}</span>
            <span className="text-[11px] text-slate-500">máy đo Brix / pH / Cân</span>
          </div>
          <div className="text-[10px] text-emerald-700 font-bold mt-1">
            Đạt chuẩn OCOP: {vm.kpiStats.calibrated}/{vm.kpiStats.kcsTotal} máy
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Cận Hạn Hiệu Chuẩn (≤15d)</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-amber-600">{vm.kpiStats.dueSoon}</span>
            <span className="text-[11px] text-amber-800 font-bold">thiết bị</span>
          </div>
          <div className="text-[10px] text-amber-700 mt-1">Cần lập lịch kiểm định định kỳ</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Sẵn Sàng Đánh Giá OCOP</span>
            <Activity className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-emerald-700">{vm.kpiStats.ocopReadiness}%</span>
            {vm.kpiStats.overdue > 0 && (
              <span className="text-[11px] text-rose-600 font-bold">({vm.kpiStats.overdue} quá hạn)</span>
            )}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Tiêu chí đo lường QĐ 148/QĐ-TTg</div>
        </div>
      </div>

      <ToolTrackingTableSection
        search={vm.search}
        onSearchChange={vm.setSearch}
        statusFilter={vm.statusFilter}
        onStatusFilterChange={vm.setStatusFilter}
        calibrationFilter={vm.calibrationFilter}
        onCalibrationFilterChange={vm.setCalibrationFilter}
        filtered={vm.filtered}
        isLoading={vm.isLoading}
        onOpenQrModal={vm.setQrModalTool}
        onOpenRecalibrate={vm.setRecalibrateTool}
        onOpenReplace={vm.setReplaceTarget}
        onUpdateStatus={(id, action) => vm.statusMutation.mutate({ id, action })}
      />

      <ToolAssignAndReplaceModals
        isAssignModalOpen={vm.isAssignModalOpen}
        onCloseAssignModal={() => vm.setIsAssignModalOpen(false)}
        assignForm={vm.assignForm}
        onChangeAssignForm={vm.setAssignForm}
        onSubmitAssign={() => vm.assignMutation.mutate(vm.assignForm)}
        isAssignPending={vm.assignMutation.isPending}
        members={vm.members}
        durableMaterials={vm.durableMaterials}
        replaceTarget={vm.replaceTarget}
        onCloseReplaceModal={() => vm.setReplaceTarget(null)}
        replaceNote={vm.replaceNote}
        onChangeReplaceNote={vm.setReplaceNote}
        onConfirmReplace={() =>
          vm.replaceTarget &&
          vm.statusMutation.mutate({
            id: vm.replaceTarget.id,
            action: 'REPLACE_1_1',
            note: vm.replaceNote,
          })
        }
        isStatusPending={vm.statusMutation.isPending}
      />

      <AssetTagQRModal isOpen={Boolean(vm.qrModalTool)} onClose={() => vm.setQrModalTool(null)} tool={vm.qrModalTool} />

      <ToolRecalibrateModal
        isOpen={Boolean(vm.recalibrateTool)}
        onClose={() => vm.setRecalibrateTool(null)}
        tool={vm.recalibrateTool}
        onSuccessToast={vm.showToast}
      />

      {vm.toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-2xl animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {vm.toast}
        </div>
      )}
    </div>
  );
};
