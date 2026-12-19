import React from 'react';
import {
  Package,
  Wallet,
  AlertTriangle,
  Clock,
  Sprout,
  Plus,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Building2,
  Layers,
  ClipboardCheck,
  Download,
  Loader2,
  Wrench,
  Scale,
  AlertCircle,
  BellRing,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { MaterialsTable } from '../components/MaterialsTable';
import { StockReceiptsTable } from '../components/StockReceiptsTable';
import { StockIssuesTable } from '../components/StockIssuesTable';
import { MaterialBatchesTable } from '../components/MaterialBatchesTable';
import { StockCountsTable } from '../components/StockCountsTable';
import { CreateStockCountModal } from '../components/CreateStockCountModal';
import { MaterialAllocationsTab } from '../components/MaterialAllocationsTab';
import { MaterialModals } from '../components/MaterialModals';
import { PrintVoucher02Modal } from '../components/PrintVoucher02Modal';
import { ReturnPackagingModal } from '../components/ReturnPackagingModal';
import { MemberToolTrackingTab } from '../components/MemberToolTrackingTab';
import { MaterialReconciliationTab } from '../components/MaterialReconciliationTab';
import { useMaterialsData } from '../hooks/useMaterialsData';

const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫';
const num = (n: number) => n.toLocaleString('vi-VN');

export const MaterialsPage: React.FC = () => {
  const m = useMaterialsData();
  const pendingIssuesCount = Number(m.pendingSummary?.pending_issues_count ?? m.issues.filter((i: any) => i.status === 'SUBMITTED').length);
  const pendingBomCount = Number(m.pendingSummary?.pending_bom_issues_count ?? m.issues.filter((i: any) => i.status === 'SUBMITTED' && i.cropSeasonId).length);
  const pendingReceiptsCount = Number(m.pendingSummary?.pending_receipts_count ?? m.receipts.filter((r) => r.status === 'SUBMITTED').length);

  return (
    <div className="space-y-5 pb-16 animate-fade-in text-slate-800">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4.5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] font-mono font-bold text-slate-400">
              {m.activeCooperative?.legal_name || 'Hợp tác xã'} / Quản lý Kho & Vật tư
            </span>
            <span className="pill-badge pill-green">FEFO & Credit Advance</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
            Quản trị Kho Vật tư Nông nghiệp & Cấp nợ Đầu vụ
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={m.handleExportStockExcel}
            disabled={m.isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50"
          >
            {m.isExporting ? <Loader2 className="w-4 h-4 animate-spin text-emerald-700" /> : <Download className="w-4 h-4 text-emerald-700" />}
            <span>{m.isExporting ? 'Đang xuất...' : 'Xuất tồn kho (Excel)'}</span>
          </button>

          {m.canManageInventory && (
            <>
              <button
                type="button"
                onClick={() => m.setWarehouseModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
              >
                <Building2 className="w-4 h-4 text-slate-600" />
                Hệ thống kho
              </button>
              <button
                type="button"
                onClick={() => m.setStockModal({ type: 'IN' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
              >
                <ArrowDownRight className="w-4 h-4 text-emerald-600" />
                Nhập kho
              </button>
              <button
                type="button"
                onClick={() => m.setStockModal({ type: 'OUT' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
              >
                <ArrowUpRight className="w-4 h-4 text-amber-600" />
                Xuất kho / Cấp nợ
              </button>
              <button
                type="button"
                onClick={() => m.setItemModal({ mode: 'add', data: {} })}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Thêm vật tư
              </button>
            </>
          )}
        </div>
      </div>

      {/* Pending Action Alert Banner (BOM -> Warehouse Visibility) */}
      {(pendingIssuesCount > 0 || pendingReceiptsCount > 0) && (
        <div className="bg-gradient-to-r from-amber-50 via-rose-50/40 to-white border border-amber-300 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-black text-slate-900">
                Có {pendingIssuesCount + pendingReceiptsCount} phiếu kho đang chờ kiểm tra & phê duyệt
                {pendingBomCount > 0 ? ` (gồm ${pendingBomCount} phiếu xuất nợ từ Kế hoạch Mùa vụ BOM)` : ''}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Phiếu từ BOM chỉ trừ tồn kho FEFO và ghi sổ công nợ/quỹ sau khi Thủ kho hoặc người có thẩm quyền khác người lập phê duyệt (SoD).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pendingIssuesCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  m.setIssueStatusFilter('SUBMITTED');
                  m.setTab('issues');
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Duyệt {pendingIssuesCount} phiếu xuất kho
              </button>
            )}
            {pendingReceiptsCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  m.setReceiptStatusFilter('SUBMITTED');
                  m.setTab('receipts');
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Duyệt {pendingReceiptsCount} phiếu nhập kho
              </button>
            )}
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800 shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11.8px] text-slate-500 font-medium">Danh mục vật tư</div>
            <div className="text-xl font-black text-slate-900 mt-0.5">{num(m.items.length)} mặt hàng</div>
            <div className="text-[10.8px] text-slate-400 mt-0.5">Phân bón, BVTV, bao bì, CCDC</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-800 shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11.8px] text-slate-500 font-medium">Tổng giá trị tồn kho</div>
            <div className="text-xl font-black text-slate-900 mt-0.5">{money(m.totalValue)}</div>
            <div className="text-[10.8px] text-slate-400 mt-0.5">Theo đơn giá nhập mới nhất</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11.8px] text-slate-500 font-medium">Cảnh báo thiếu hụt</div>
            <div className={`text-xl font-black mt-0.5 ${m.lowStockCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
              {num(m.lowStockCount)} vật tư
            </div>
            <div className="text-[10.8px] text-slate-400 mt-0.5">Dưới ngưỡng an toàn</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11.8px] text-slate-500 font-medium">Lô cận date & hết hạn</div>
            <div className={`text-xl font-black mt-0.5 ${m.expiringCount > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
              {num(m.expiringCount)} lô FEFO
            </div>
            <div className="text-[10.8px] text-slate-400 mt-0.5">Cần ưu tiên xuất / thanh lý</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 bg-white rounded-t-2xl px-4 pt-2 overflow-x-auto scrollbar-none">
        {[
          { id: 'inventory' as const, label: `Danh mục Tồn kho (${m.items.length})` },
          { id: 'batches' as const, label: `Lô Hạn dùng FEFO (${m.batches.length})`, icon: <Layers className="w-3.5 h-3.5 text-emerald-600" /> },
          { id: 'receipts' as const, label: `Phiếu Nhập kho (${m.receipts.length})`, badge: pendingReceiptsCount },
          { id: 'issues' as const, label: `Phiếu Xuất & Cấp nợ (${m.issues.length})`, icon: <ArrowUpRight className="w-3.5 h-3.5 text-amber-600" />, badge: pendingIssuesCount },
          { id: 'tools_005' as const, label: 'Nông cụ (TK 005)', icon: <Wrench className="w-3.5 h-3.5 text-emerald-600" /> },
          { id: 'reconciliation' as const, label: 'Đối soát cuối vụ (3 chiều)', icon: <Scale className="w-3.5 h-3.5 text-indigo-600" /> },
          { id: 'counts' as const, label: `Kiểm kê kho (${m.counts.length})`, icon: <ClipboardCheck className="w-3.5 h-3.5 text-blue-600" /> },
          { id: 'allocations' as const, label: 'Cấp phát Xã viên', icon: <Sprout className="w-3.5 h-3.5 text-emerald-600" /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => m.setTab(t.id)}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              m.tab === t.id ? 'border-emerald-700 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
            {t.badge && t.badge > 0 ? (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-600 text-white">
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* Loading & Error States */}
      {m.loadingItems && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 space-y-3">
          <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
          <div className="h-12 bg-slate-100 rounded-xl animate-pulse" />
          <div className="h-12 bg-slate-100 rounded-xl animate-pulse" />
        </div>
      )}

      {m.errorItems && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-2">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <p className="text-sm font-bold text-rose-900">Không thể tải dữ liệu kho vật tư từ máy chủ</p>
          <button
            type="button"
            onClick={() => m.refetchItems()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Tải lại dữ liệu
          </button>
        </div>
      )}

      {!m.loadingItems && !m.errorItems && (
        <>
          {m.tab === 'inventory' && (
            <MaterialsTable
              items={m.items}
              onSelectRow={(it) => m.setSelectedMaterial(it)}
              selectedId={m.selectedMaterial?.id}
              onEdit={m.canManageInventory ? (it) => m.setItemModal({ mode: 'edit', data: it }) : undefined}
              onDelete={m.canManageInventory ? (it) => m.setDeleteTarget(it) : undefined}
              onStockMove={m.canManageInventory ? (it, moveType) => m.setStockModal({ type: moveType, defaultItem: it }) : undefined}
            />
          )}

          {m.tab === 'batches' && (
            <MaterialBatchesTable
              batches={m.batches}
              isLoading={m.loadingBatches}
              onDisposeBatch={m.canApproveStock ? m.handleDisposeBatch : undefined}
              busyActionId={m.busyActionId}
            />
          )}

          {m.tab === 'receipts' && (
            <StockReceiptsTable
              history={m.receipts}
              isLoading={m.loadingReceipts}
              statusFilter={m.receiptStatusFilter}
              onStatusFilterChange={m.setReceiptStatusFilter}
              highlightId={m.highlightId}
              currentUserId={m.currentUserId}
              busyActionId={m.busyActionId}
              onSelectRow={(r) => m.setSelectedReceipt(r)}
              selectedId={m.selectedReceipt?.id}
              onSubmitReceipt={m.canManageInventory ? m.handleSubmitReceipt : undefined}
              onApproveReceipt={m.canApproveStock ? m.handleApproveReceipt : undefined}
              onDeleteReceipt={m.canManageInventory ? m.handleDeleteReceipt : undefined}
              onCancelReceipt={m.canManageInventory ? m.handleCancelReceipt : undefined}
            />
          )}

          {m.tab === 'issues' && (
            <StockIssuesTable
              issues={m.issues}
              isLoading={m.loadingIssues}
              statusFilter={m.issueStatusFilter}
              onStatusFilterChange={m.setIssueStatusFilter}
              highlightId={m.highlightId}
              currentUserId={m.currentUserId}
              busyActionId={m.busyActionId}
              onSubmitIssue={m.canManageInventory ? m.handleSubmitIssue : undefined}
              onApproveIssue={m.canApproveStock ? m.handleApproveIssue : undefined}
              onDeleteIssue={m.canManageInventory ? m.handleDeleteIssue : undefined}
              onCancelIssue={m.canManageInventory ? m.handleCancelIssue : undefined}
              onPrintVoucher={m.handlePrintVoucher}
              onReturnPackaging={m.canManageInventory ? (iss) => m.setPackagingTargetIssue(iss) : undefined}
            />
          )}

          {m.tab === 'tools_005' && <MemberToolTrackingTab materials={m.items} />}
          {m.tab === 'reconciliation' && <MaterialReconciliationTab />}

          {m.tab === 'counts' && (
            <StockCountsTable
              counts={m.counts}
              isLoading={m.loadingCounts}
              currentUserId={m.currentUserId}
              busyActionId={m.busyActionId}
              onOpenCreateModal={m.canManageInventory ? () => m.setIsStockCountModalOpen(true) : undefined}
              onCompleteCount={m.canManageInventory ? m.handleCompleteStockCount : undefined}
              onApproveCount={m.canApproveStock ? m.handleApproveStockCount : undefined}
              onDeleteCount={m.canManageInventory ? m.handleDeleteStockCount : undefined}
              onCancelCount={m.canManageInventory ? m.handleCancelStockCount : undefined}
            />
          )}

          {m.tab === 'allocations' && (
            <MaterialAllocationsTab
              history={m.movements}
              onNewAllocation={() => m.setStockModal({ type: 'OUT' })}
            />
          )}
        </>
      )}

      <MaterialModals
        itemModal={m.itemModal}
        onCloseItemModal={() => m.setItemModal(null)}
        onSaveMaterial={m.handleSaveMaterial}
        stockModal={m.stockModal}
        items={m.items}
        onCloseStockModal={() => m.setStockModal(null)}
        onSubmitStockMove={m.handleStockMove}
        deleteTarget={m.deleteTarget}
        onCloseDeleteTarget={() => m.setDeleteTarget(null)}
        onConfirmDeleteTarget={() => {
          if (m.deleteTarget) m.deactivateMaterial(m.deleteTarget.id, m.deleteTarget.name);
        }}
        selectedMaterial={m.selectedMaterial}
        onCloseMaterialDrawer={() => m.setSelectedMaterial(null)}
        onEditFromDrawer={(mat) => {
          m.setSelectedMaterial(null);
          m.setItemModal({ mode: 'edit', data: mat });
        }}
        onStockMoveFromDrawer={(mat, type) => {
          m.setSelectedMaterial(null);
          m.setStockModal({ type, defaultItem: mat });
        }}
        selectedReceipt={m.selectedReceipt}
        onCloseReceiptDrawer={() => m.setSelectedReceipt(null)}
        warehouseModalOpen={m.warehouseModalOpen}
        onCloseWarehouseModal={() => m.setWarehouseModalOpen(false)}
      />

      <CreateStockCountModal
        isOpen={m.isStockCountModalOpen}
        onClose={() => m.setIsStockCountModalOpen(false)}
        materials={m.items}
        onSuccess={() => {
          m.invalidateAllInventory();
          m.showToast('Đã lưu phiếu kiểm kê kho thành công!');
        }}
      />

      <PrintVoucher02Modal
        isOpen={m.isPrintVoucherOpen}
        onClose={() => m.setIsPrintVoucherOpen(false)}
        voucherData={m.voucherData}
        isLoading={m.loadingVoucher}
      />

      <ReturnPackagingModal
        isOpen={Boolean(m.packagingTargetIssue)}
        onClose={() => m.setPackagingTargetIssue(null)}
        issue={m.packagingTargetIssue}
        onSubmit={m.handleRecordPackagingReturn}
      />

      {m.toast && (
        <div
          className={cn(
            'fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl text-white text-xs font-bold shadow-2xl animate-fade-in',
            m.toast.type === 'error' ? 'bg-rose-900 border border-rose-700' : 'bg-slate-900'
          )}
        >
          {m.toast.type === 'error' ? <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" /> : <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{m.toast.message}</span>
        </div>
      )}
    </div>
  );
};
