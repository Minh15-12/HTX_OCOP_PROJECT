import { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { getVietnamDateString } from '@/utils/formatters';
import { Material, StockReceipt, StockIssue, Voucher02Data } from '../../../types/inventory';
import { inventoryApi } from '../../../services/inventoryApi';
import { reportApi } from '@/services/reportApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';

export type InventoryTab =
  | 'inventory'
  | 'batches'
  | 'receipts'
  | 'issues'
  | 'tools_005'
  | 'reconciliation'
  | 'counts'
  | 'allocations';

const VALID_TABS: InventoryTab[] = [
  'inventory',
  'batches',
  'receipts',
  'issues',
  'tools_005',
  'reconciliation',
  'counts',
  'allocations',
];

export function useMaterialsData() {
  const queryClient = useQueryClient();
  const { activeCooperative } = useTenantContextStore();
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlTab = searchParams.get('tab') as InventoryTab | null;
  const urlStatus = searchParams.get('status') || '';
  const highlightId = searchParams.get('highlight') || '';

  const [tab, setTabState] = useState<InventoryTab>(() =>
    urlTab && VALID_TABS.includes(urlTab) ? urlTab : 'inventory'
  );
  const [issueStatusFilter, setIssueStatusFilter] = useState<string>(() =>
    urlTab === 'issues' && urlStatus ? urlStatus : 'ALL'
  );
  const [receiptStatusFilter, setReceiptStatusFilter] = useState<string>(() =>
    urlTab === 'receipts' && urlStatus ? urlStatus : 'ALL'
  );

  useEffect(() => {
    if (urlTab && VALID_TABS.includes(urlTab) && urlTab !== tab) {
      setTabState(urlTab);
    }
    if (urlTab === 'issues' && urlStatus) {
      setIssueStatusFilter(urlStatus);
    }
    if (urlTab === 'receipts' && urlStatus) {
      setReceiptStatusFilter(urlStatus);
    }
  }, [urlTab, urlStatus]);

  const setTab = (nextTab: InventoryTab) => {
    setTabState(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', nextTab);
    nextParams.delete('status');
    nextParams.delete('highlight');
    setSearchParams(nextParams, { replace: true });
  };

  const userRoles = useMemo(
    () => (user?.roles || []).map((r: any) => (typeof r === 'string' ? r : r?.code || r?.name || '').toUpperCase()),
    [user]
  );

  const canManageInventory = useMemo(
    () =>
      userRoles.some((r) =>
        ['SYSTEM_ADMIN', 'ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_STAFF', 'STOREKEEPER'].includes(r)
      ),
    [userRoles]
  );

  const canApproveStock = useMemo(
    () =>
      !userRoles.includes('SYSTEM_ADMIN') &&
      userRoles.some((r) => ['HTX_OWNER', 'HTX_DIRECTOR', 'STOREKEEPER'].includes(r)),
    [userRoles]
  );

  const [toast, setToast] = useState<{ message: string; type?: 'success' | 'error' } | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const [itemModal, setItemModal] = useState<{ mode: 'add' | 'edit'; data: Partial<Material> } | null>(null);
  const [stockModal, setStockModal] = useState<{ type: 'IN' | 'OUT'; defaultItem?: Material | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<StockReceipt | null>(null);
  const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
  const [isStockCountModalOpen, setIsStockCountModalOpen] = useState(false);
  const [voucherData, setVoucherData] = useState<Voucher02Data | null>(null);
  const [isPrintVoucherOpen, setIsPrintVoucherOpen] = useState(false);
  const [loadingVoucher, setLoadingVoucher] = useState(false);
  const [packagingTargetIssue, setPackagingTargetIssue] = useState<StockIssue | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ message: msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const coopKey = activeCooperative?.id || 'default';

  const {
    data: items = [],
    isLoading: loadingItems,
    isError: errorItems,
    refetch: refetchItems,
  } = useQuery({
    queryKey: ['materials', coopKey],
    queryFn: () => inventoryApi.getMaterials(),
  });

  const { data: receipts = [], isLoading: loadingReceipts, isError: errorReceipts } = useQuery({
    queryKey: ['stockReceipts', coopKey],
    queryFn: () => inventoryApi.getStockReceipts(),
  });

  const { data: issues = [], isLoading: loadingIssues, isError: errorIssues } = useQuery({
    queryKey: ['stockIssues', coopKey],
    queryFn: () => inventoryApi.getStockIssues(),
  });

  // Derive combined IN/OUT movements locally instead of firing duplicate GET /stock-receipts & /stock-issues
  const movements = useMemo<StockReceipt[]>(() => {
    const mappedIssues: StockReceipt[] = issues.map((issue) => {
      const firstLine = issue.lines?.[0];
      const totalQty = (issue.lines || []).reduce(
        (sum: number, l: any) => sum + (Number(l?.quantity) || 0),
        0
      );
      return {
        id: issue.issueCode || issue.id,
        rawId: issue.id,
        status: issue.status,
        type: 'OUT',
        itemId: firstLine?.materialId || firstLine?.material_id || '',
        itemName: firstLine?.materialName || firstLine?.material_name || issue.purpose || 'Vật tư xuất kho',
        qty: totalQty || Number(firstLine?.quantity) || 0,
        unit: firstLine?.unit || '',
        unitPrice: Number(firstLine?.unitPrice ?? firstLine?.unit_price) || 0,
        totalAmount: issue.totalAmount,
        warehouseId: issue.warehouseId,
        warehouseName: issue.warehouseName,
        lines: issue.lines,
        date: issue.issueDate || '',
        note: issue.note || issue.purpose || '',
        person: issue.memberName || issue.creatorName || 'Thủ kho',
        createdBy: issue.createdBy,
        approvedBy: issue.approvedBy,
        approverName: issue.approverName,
        seasonId: issue.cropSeasonId,
        seasonName: issue.cropSeasonName,
        memberName: issue.memberName,
      };
    });

    return [
      ...receipts.map((r) => ({ ...r, type: 'IN' as const })),
      ...mappedIssues,
    ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [receipts, issues]);

  const { data: batches = [], isLoading: loadingBatches } = useQuery({
    queryKey: ['materialBatches', coopKey],
    queryFn: () => inventoryApi.getMaterialBatches(),
  });

  const { data: counts = [], isLoading: loadingCounts } = useQuery({
    queryKey: ['stockCounts', coopKey],
    queryFn: () => inventoryApi.getStockCounts(),
  });

  const { data: pendingSummary } = useQuery({
    queryKey: ['inventoryPendingSummary', coopKey],
    queryFn: () => inventoryApi.getPendingSummary(),
    staleTime: 20000,
  });

  const totalValue = items.reduce((s, it) => s + it.stockQty * (it.unitPrice || 0), 0);
  const lowStockCount = items.filter((it) => it.stockQty < (it.minSafetyStock || 0)).length;
  const expiringCount = batches.filter((b) => b.status === 'NEAR_EXPIRY' || b.status === 'EXPIRED').length;

  const invalidateAllInventory = () => {
    queryClient.invalidateQueries({ queryKey: ['materials'] });
    queryClient.invalidateQueries({ queryKey: ['materialBatches'] });
    queryClient.invalidateQueries({ queryKey: ['stockReceipts'] });
    queryClient.invalidateQueries({ queryKey: ['stockMovements'] });
    queryClient.invalidateQueries({ queryKey: ['stockIssues'] });
    queryClient.invalidateQueries({ queryKey: ['stockCounts'] });
    queryClient.invalidateQueries({ queryKey: ['inventoryPendingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['pendingStockReceiptsDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['pendingStockIssuesDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const invalidateFinance = () => {
    queryClient.invalidateQueries({ queryKey: ['toolTrackings'] });
    queryClient.invalidateQueries({ queryKey: ['receivablePayables'] });
    queryClient.invalidateQueries({ queryKey: ['receivablesDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['debtAgingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['cashTransactions'] });
    queryClient.invalidateQueries({ queryKey: ['cashTransactionsDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['cashBalance'] });
    queryClient.invalidateQueries({ queryKey: ['journalEntries'] });
  };

  const extractErr = (err: any, fallback: string) =>
    err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || fallback;

  const handleSaveMaterial = async (data: Partial<Material>) => {
    try {
      if (itemModal?.mode === 'add') {
        await inventoryApi.createMaterial(data);
        showToast(`Đã thêm mới vật tư "${data.name}" vào kho`);
      } else if (itemModal?.data.id) {
        await inventoryApi.updateMaterial(itemModal.data.id, data);
        showToast(`Đã cập nhật thông tin vật tư "${data.name}"`);
      }
      queryClient.invalidateQueries({ queryKey: ['materials'] });
      setItemModal(null);
    } catch (err: any) {
      showToast(extractErr(err, 'Thao tác lưu vật tư không thành công!'), 'error');
    }
  };

  const handleStockMove = async (payload: {
    itemId: string;
    qty: number;
    unitPrice?: number;
    note: string;
    type: 'IN' | 'OUT';
    paymentMode?: 'CREDIT_PAYABLE' | 'CASH_111' | 'BANK_112';
    issueType?: 'CREDIT_ADVANCE' | 'SALE_CASH' | 'SALE_BANK' | 'INTERNAL_USE';
    autoSubmit?: boolean;
    supplierName?: string;
    warehouseId?: string;
    seasonId?: string;
    seasonName?: string;
    memberId?: string;
    batchCode?: string;
    expiryDate?: string;
    serialNumber?: string;
  }) => {
    try {
      const selectedMat = items.find((m) => m.id === payload.itemId);
      const unitPrice = payload.unitPrice !== undefined ? payload.unitPrice : (selectedMat?.unitPrice || 0);
      const today = getVietnamDateString();

      if (payload.type === 'IN') {
        const created = await inventoryApi.createStockReceipt({
          receipt_date: today,
          warehouse_id: payload.warehouseId || undefined,
          payment_mode: payload.paymentMode || 'CREDIT_PAYABLE',
          supplier_information: payload.supplierName ? { name: payload.supplierName } : undefined,
          evidence_reference: payload.note ? { note: payload.note } : undefined,
          lines: [
            {
              material_id: payload.itemId,
              quantity: payload.qty,
              unit_price: unitPrice,
              batch_code: payload.batchCode || undefined,
              expiry_date: payload.expiryDate || undefined,
            },
          ],
        });

        if (payload.autoSubmit && created?.rawId) {
          try {
            await inventoryApi.submitStockReceipt(created.rawId);
            showToast(`Đã lập và gửi duyệt phiếu nhập kho "${created.id}" (+${payload.qty} ${selectedMat?.unit || ''})!`);
          } catch (submitErr: any) {
            invalidateAllInventory();
            setStockModal(null);
            showToast(
              `Đã lưu nháp phiếu "${created.id}", nhưng gửi duyệt thất bại: ${extractErr(submitErr, 'Vui lòng gửi duyệt lại trong danh sách phiếu')}`,
              'error'
            );
            return;
          }
        } else {
          showToast(`Đã lưu nháp phiếu nhập kho "${created?.id}" (+${payload.qty} ${selectedMat?.unit || ''}).`);
        }
      } else {
        const issueType = payload.issueType || 'CREDIT_ADVANCE';
        const created = await inventoryApi.createStockIssue({
          issue_date: today,
          warehouse_id: payload.warehouseId || undefined,
          member_id: payload.memberId || undefined,
          crop_season_id: payload.seasonId || undefined,
          issue_type: issueType,
          is_credit: issueType === 'CREDIT_ADVANCE',
          fund_channel: issueType === 'SALE_BANK' ? 'BANK_112' : 'CASH_111',
          auto_submit: Boolean(payload.autoSubmit),
          purpose:
            payload.note ||
            `${issueType === 'CREDIT_ADVANCE' ? 'Cấp nợ vật tư đầu vụ' : issueType === 'INTERNAL_USE' ? 'Xuất tiêu hao nội bộ' : 'Xuất bán vật tư'}${payload.seasonName ? ` - ${payload.seasonName}` : ''}`,
          lines: [
            {
              material_id: payload.itemId,
              quantity: payload.qty,
              unit_price: unitPrice,
              batch_code: payload.serialNumber || payload.batchCode || undefined,
            },
          ],
        });

        showToast(
          payload.autoSubmit
            ? `Đã lập & gửi duyệt phiếu xuất kho [${created?.id}]! Thông báo đã gửi tới người có thẩm quyền duyệt khác.`
            : `Đã lưu nháp phiếu xuất kho [${created?.id}].`
        );
      }

      invalidateAllInventory();
      setStockModal(null);
    } catch (err: any) {
      showToast(extractErr(err, 'Ghi nhận phiếu kho thất bại!'), 'error');
    }
  };

  const runAction = async (id: string, fn: () => Promise<any>, successMsg: string, fallbackErr: string, alsoFinance = false) => {
    try {
      setBusyActionId(id);
      await fn();
      showToast(successMsg);
      invalidateAllInventory();
      if (alsoFinance) invalidateFinance();
    } catch (err: any) {
      showToast(extractErr(err, fallbackErr), 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handlePrintVoucher = async (issue: StockIssue) => {
    try {
      setLoadingVoucher(true);
      setIsPrintVoucherOpen(true);
      const data = await inventoryApi.getVoucher02Data(issue.id);
      setVoucherData(data);
    } catch (err: any) {
      showToast(extractErr(err, 'Không thể tải chứng từ Mẫu 02-VT lúc này'), 'error');
      setIsPrintVoucherOpen(false);
    } finally {
      setLoadingVoucher(false);
    }
  };

  const handleRecordPackagingReturn = async (issueId: string, count: number, proofPhotoUrl?: string) => {
    try {
      await inventoryApi.recordPackagingReturn(issueId, { returned_count: count, proof_photo_url: proofPhotoUrl });
      showToast(`Đã ghi nhận thu hồi +${count} vỏ bao bì thuốc BVTV thành công!`);
      queryClient.invalidateQueries({ queryKey: ['stockIssues'] });
    } catch (err: any) {
      const msg = extractErr(err, 'Ghi nhận thu hồi vỏ bao bì thất bại!');
      showToast(msg, 'error');
      throw new Error(msg);
    }
  };

  const handleExportStockExcel = async () => {
    try {
      setIsExporting(true);
      showToast('Đang kết xuất báo cáo tồn kho & cảnh báo hạn FEFO...');
      await reportApi.exportInventoryStockExcel();
      showToast('Xuất báo cáo tồn kho Excel thành công!');
    } catch (err: any) {
      showToast(extractErr(err, 'Lỗi khi xuất file Excel tồn kho. Vui lòng thử lại!'), 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return {
    activeCooperative,
    currentUserId: user?.id,
    canManageInventory,
    canApproveStock,
    tab,
    setTab,
    issueStatusFilter,
    setIssueStatusFilter,
    receiptStatusFilter,
    setReceiptStatusFilter,
    highlightId,
    toast,
    showToast,
    isExporting,
    busyActionId,
    items,
    loadingItems,
    errorItems,
    refetchItems,
    receipts,
    loadingReceipts,
    errorReceipts,
    movements,
    issues,
    loadingIssues,
    errorIssues,
    batches,
    loadingBatches,
    counts,
    loadingCounts,
    pendingSummary,
    totalValue,
    lowStockCount,
    expiringCount,
    itemModal,
    setItemModal,
    stockModal,
    setStockModal,
    deleteTarget,
    setDeleteTarget,
    selectedMaterial,
    setSelectedMaterial,
    selectedReceipt,
    setSelectedReceipt,
    warehouseModalOpen,
    setWarehouseModalOpen,
    isStockCountModalOpen,
    setIsStockCountModalOpen,
    voucherData,
    isPrintVoucherOpen,
    setIsPrintVoucherOpen,
    loadingVoucher,
    packagingTargetIssue,
    setPackagingTargetIssue,
    invalidateAllInventory,
    handleSaveMaterial,
    handleStockMove,
    handleSubmitReceipt: (id: string) =>
      runAction(id, () => inventoryApi.submitStockReceipt(id), 'Đã gửi duyệt phiếu nhập kho & gửi thông báo tới người duyệt khác!', 'Không thể gửi duyệt phiếu nhập kho'),
    handleApproveReceipt: (id: string) =>
      runAction(id, () => inventoryApi.approveStockReceipt(id), 'Đã phê duyệt phiếu nhập kho, cộng lô FEFO & hạch toán thành công!', 'Không thể phê duyệt phiếu nhập kho', true),
    handleDeleteReceipt: (id: string) =>
      runAction(id, () => inventoryApi.deleteStockReceipt(id), 'Đã xóa phiếu nhập kho nháp!', 'Không thể xóa phiếu nhập kho'),
    handleCancelReceipt: (id: string) =>
      runAction(id, () => inventoryApi.cancelStockReceipt(id), 'Đã hủy phiếu nhập kho!', 'Không thể hủy phiếu nhập kho'),
    handleSubmitIssue: (id: string) =>
      runAction(id, () => inventoryApi.submitStockIssue(id), 'Đã gửi duyệt phiếu xuất kho & gửi thông báo tới người có thẩm quyền duyệt khác!', 'Không thể gửi duyệt phiếu xuất kho'),
    handleApproveIssue: (id: string) =>
      runAction(id, () => inventoryApi.approveStockIssue(id), 'Đã phê duyệt xuất kho, trừ lô FEFO & đồng bộ Công nợ/Sổ quỹ/BOM!', 'Không thể phê duyệt phiếu xuất kho', true),
    handleDeleteIssue: (id: string) =>
      runAction(id, () => inventoryApi.deleteStockIssue(id), 'Đã xóa phiếu xuất kho nháp!', 'Không thể xóa phiếu xuất kho'),
    handleCancelIssue: (id: string) =>
      runAction(id, () => inventoryApi.cancelStockIssue(id), 'Đã hủy phiếu xuất kho!', 'Không thể hủy phiếu xuất kho'),
    handleCompleteStockCount: (id: string) =>
      runAction(id, () => inventoryApi.completeStockCount(id), 'Đã hoàn tất kiểm đếm thực tế & gửi thông báo tới người duyệt khác!', 'Không thể hoàn tất kiểm kê'),
    handleApproveStockCount: (id: string) =>
      runAction(id, () => inventoryApi.approveStockCount(id), 'Đã phê duyệt phiếu kiểm kê & cân bằng tồn kho/GL!', 'Không thể phê duyệt kiểm kê', true),
    handleDeleteStockCount: (id: string) =>
      runAction(id, () => inventoryApi.deleteStockCount(id), 'Đã xóa phiếu kiểm kê nháp!', 'Không thể xóa phiếu kiểm kê'),
    handleCancelStockCount: (id: string) =>
      runAction(id, () => inventoryApi.cancelStockCount(id), 'Đã hủy phiếu kiểm kê!', 'Không thể hủy phiếu kiểm kê'),
    handleDisposeBatch: (id: string, reason?: string) =>
      runAction(id, () => inventoryApi.disposeMaterialBatch(id, reason), 'Đã ghi nhận thanh lý/tiêu hủy lô vật tư & hạch toán!', 'Không thể tiêu hủy lô vật tư', true),
    handlePrintVoucher,
    handleRecordPackagingReturn,
    handleExportStockExcel,
    deactivateMaterial: (id: string, name: string) =>
      runAction(id, () => inventoryApi.updateMaterial(id, { status: 'INACTIVE' }), `Đã ngừng sử dụng vật tư "${name}"`, 'Không thể ngừng sử dụng vật tư này!').then(() => setDeleteTarget(null)),
  };
}
