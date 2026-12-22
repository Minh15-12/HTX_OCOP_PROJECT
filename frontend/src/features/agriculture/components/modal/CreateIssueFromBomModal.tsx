import React, { useState, useMemo } from 'react';
import {
  X,
  FileText,
  Warehouse,
  CheckCircle2,
  PackageCheck,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CropSeason, CropSeasonBomItem } from '@/services/cropSeasonApi';
import { inventoryApi } from '@/services/inventoryApi';
import { warehouseService } from '@/services/warehouseService';
import { useToast } from '@/components/ui/ToastNotification';
import { getVietnamDateString } from '@/utils/formatters';

interface CreateIssueFromBomModalProps {
  isOpen: boolean;
  onClose: () => void;
  season: CropSeason;
  boms: CropSeasonBomItem[];
  allocatedPlots: any[];
  onSuccess: () => void;
}

const PHASES = [
  { value: 'ALL', label: 'Tất cả các giai đoạn' },
  { value: 'SEEDLING', label: '1. Ươm & Bén rễ' },
  { value: 'VEGETATIVE', label: '2. Sinh dưỡng thân lá' },
  { value: 'FLOWERING', label: '3. Ra hoa & Đậu quả' },
  { value: 'FRUITING', label: '4. Nuôi quả & Thu hoạch' },
];

export const CreateIssueFromBomModal: React.FC<CreateIssueFromBomModalProps> = ({
  isOpen,
  onClose,
  season,
  boms,
  allocatedPlots,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedPhase, setSelectedPhase] = useState<string>('ALL');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [isCredit, setIsCredit] = useState<boolean>(true);
  const [autoSubmit, setAutoSubmit] = useState<boolean>(true);
  const [issueDate, setIssueDate] = useState<string>(() => getVietnamDateString());
  const [purpose, setPurpose] = useState<string>('');
  const [lineQuantities, setLineQuantities] = useState<Record<string, number>>({});

  const { data: warehousesList = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehouseService.getWarehouses(),
    enabled: isOpen,
  });

  const seasonMembers = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    allocatedPlots.forEach((p) => {
      const mId = p.member_id || p.member?.id;
      const mName = p.member_name || p.member?.user?.name || p.member?.identity_information?.full_name || p.member?.code;
      if (mId && mName && !map.has(mId)) {
        map.set(mId, { id: mId, name: mName });
      }
    });
    return Array.from(map.values());
  }, [allocatedPlots]);

  React.useEffect(() => {
    if (isOpen) {
      setSelectedPhase('ALL');
      setSelectedMemberId(seasonMembers[0]?.id || '');
      setIsCredit(true);
      setAutoSubmit(true);
      setIssueDate(getVietnamDateString());
      setPurpose(`Cấp phát vật tư nông nghiệp phục vụ ${season.name}`);
      const initialQty: Record<string, number> = {};
      boms.forEach((b) => {
        const rem = Math.max(0, Number(b.planned_quantity || 0) - Number(b.issued_quantity || 0));
        if (rem > 0) initialQty[b.material_id] = rem;
      });
      setLineQuantities(initialQty);
    }
  }, [isOpen, season, seasonMembers, boms]);

  React.useEffect(() => {
    if (isOpen && !selectedWarehouseId && warehousesList.length > 0) {
      setSelectedWarehouseId(warehousesList[0].id);
    }
  }, [isOpen, warehousesList, selectedWarehouseId]);

  const remainingBoms = useMemo(() => {
    return boms.filter((b) => {
      const matchesPhase = selectedPhase === 'ALL' || b.stage_phase === selectedPhase;
      const remaining = Math.max(0, Number(b.planned_quantity || 0) - Number(b.issued_quantity || 0));
      return matchesPhase && remaining > 0;
    });
  }, [boms, selectedPhase]);

  const activeLines = useMemo(() => {
    return remainingBoms
      .map((b) => {
        const maxRemaining = Math.max(0, Number(b.planned_quantity || 0) - Number(b.issued_quantity || 0));
        const customQty = lineQuantities[b.material_id];
        const qty = customQty !== undefined ? Math.max(0, Math.min(customQty, maxRemaining)) : maxRemaining;
        return {
          bom: b,
          maxRemaining,
          qty,
          unitPrice: Number(b.estimated_unit_price) || 0,
        };
      })
      .filter((item) => item.qty > 0);
  }, [remainingBoms, lineQuantities]);

  const totalIssueAmount = activeLines.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);

  const createIssueMutation = useMutation({
    mutationFn: async () => {
      const lines = activeLines.map((item) => ({
        material_id: item.bom.material_id,
        quantity: item.qty,
        unit_price: item.unitPrice,
      }));

      if (lines.length === 0) {
        throw new Error('Không còn vật tư chưa xuất hoặc số lượng đều bằng 0.');
      }

      return inventoryApi.createStockIssue({
        issue_date: issueDate,
        warehouse_id: selectedWarehouseId || undefined,
        member_id: selectedMemberId || undefined,
        crop_season_id: season.id,
        issue_type: isCredit ? 'CREDIT_ADVANCE' : 'SALE_CASH',
        is_credit: isCredit,
        auto_submit: autoSubmit,
        purpose: purpose || `Xuất vật tư định mức BOM vụ ${season.name}`,
        lines,
      });
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['seasonBoms', season.id] });
      queryClient.invalidateQueries({ queryKey: ['stockIssues'] });
      queryClient.invalidateQueries({ queryKey: ['inventoryPendingSummary'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      const code = res?.id || res?.issueCode || 'Mới';
      showToast(
        autoSubmit
          ? `Đã lập & gửi duyệt Phiếu [${code}]! Thông báo đã gửi tới người có thẩm quyền duyệt khác (Thủ kho / Giám đốc / Đại diện HTX${isCredit ? ' và Kế toán theo dõi công nợ' : ''}).`
          : `Đã lưu nháp Phiếu xuất kho [${code}] thành công.`
      );
      onSuccess();
      onClose();
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Có lỗi khi tạo phiếu xuất kho', 'error');
    },
  });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs animate-fade-in text-[13px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-white/60 bg-white shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-white px-6 py-4.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-md">
              <Warehouse className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-widest text-teal-800">
                Tích hợp Mùa vụ &bull; Quản lý Kho Vật tư
              </p>
              <h3 className="mt-0.5 text-lg font-black text-slate-900">
                Lập Đề xuất Xuất kho Vật tư theo Định mức BOM
              </h3>
              <p className="text-xs text-slate-500">
                Chỉ hiển thị vật tư còn định mức chưa xuất (BOM còn lại &gt; 0) và tự động gửi Thủ kho phê duyệt.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm transition hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Giai đoạn sinh trưởng *</label>
                <select
                  value={selectedPhase}
                  onChange={(e) => setSelectedPhase(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  {PHASES.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Kho xuất vật tư *</label>
                <select
                  value={selectedWarehouseId}
                  onChange={(e) => setSelectedWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="">-- Tự động chọn kho --</option>
                  {warehousesList.map((w: any) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ngày lập phiếu xuất *</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Xã viên nhận vật tư</label>
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="">-- Xuất chung cho đội kỹ thuật toàn vùng --</option>
                  {seasonMembers.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hình thức thanh toán *</label>
                <select
                  value={isCredit ? 'CREDIT' : 'CASH'}
                  onChange={(e) => setIsCredit(e.target.value === 'CREDIT')}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-emerald-800 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="CREDIT">Ứng trước vật tư / Trả chậm (Ghi nợ TK 131 tự động)</option>
                  <option value="CASH">Thu tiền ngay (Tự động vào Sổ quỹ TK 111)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Diễn giải mục đích xuất</label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="VD: Cấp phát phân bón bón lót đợt 1..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSubmit}
                onChange={(e) => setAutoSubmit(e.target.checked)}
                className="w-4 h-4 accent-emerald-700 rounded"
              />
              <span className="font-bold text-emerald-900">
                Gửi duyệt ngay cho Thủ kho & Kế toán (phát thông báo & hiện thẻ chờ duyệt tại Kho Vật tư)
              </span>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between font-bold text-slate-800">
              <span>Vật tư còn định mức cần xuất ({remainingBoms.length} món)</span>
              <span className="text-emerald-800 font-mono">
                Tổng dự kiến: {totalIssueAmount.toLocaleString('vi-VN')} VNĐ
              </span>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
              {remainingBoms.length === 0 ? (
                <div className="p-6 text-center text-emerald-700 font-semibold space-y-1">
                  <PackageCheck className="w-7 h-7 mx-auto text-emerald-500" />
                  <p>Đã xuất đủ 100% định mức BOM cho giai đoạn này!</p>
                </div>
              ) : (
                remainingBoms.map((b) => {
                  const planned = Number(b.planned_quantity || 0);
                  const issued = Number(b.issued_quantity || 0);
                  const maxRemaining = Math.max(0, planned - issued);
                  const qty = lineQuantities[b.material_id] ?? maxRemaining;
                  const price = Number(b.estimated_unit_price || 0);
                  const cost = qty * price;

                  return (
                    <div key={b.id} className="p-3 bg-white hover:bg-slate-50/70 transition flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 break-words">{b.material_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {b.sku} &bull; {b.unit} &bull; KH: {planned} | Đã xuất: {issued} | Còn lại: {maxRemaining}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={maxRemaining}
                              step="0.01"
                              value={qty}
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(maxRemaining, Number(e.target.value) || 0));
                                setLineQuantities((prev) => ({ ...prev, [b.material_id]: val }));
                              }}
                              className="w-20 px-2 py-1 text-right font-mono font-bold border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                            />
                            <span className="text-slate-600 font-semibold">{b.unit}</span>
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-400 mt-0.5">
                            ~{cost.toLocaleString('vi-VN')} đ
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-4 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            Hủy
          </button>

          <button
            type="button"
            disabled={activeLines.length === 0 || createIssueMutation.isPending}
            onClick={() => createIssueMutation.mutate()}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition cursor-pointer"
          >
            {createIssueMutation.isPending ? (
              <span>Đang gửi đề xuất...</span>
            ) : (
              <>
                {autoSubmit ? <CheckCircle2 className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                <span>{autoSubmit ? 'Lập & Gửi duyệt Phiếu 02-VT' : 'Lưu nháp Phiếu 02-VT'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
