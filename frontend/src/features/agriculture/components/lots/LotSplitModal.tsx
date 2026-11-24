import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Split, X, Plus, Trash2, Check, AlertTriangle, Loader2 } from 'lucide-react';
import type { Gs1LotItem } from '@/types/agriculture';
import { splitLot } from '@/services/lotApi';
import { useToast } from '@/components/ui/ToastNotification';

interface LotSplitModalProps {
  lot: Gs1LotItem | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const LotSplitModal: React.FC<LotSplitModalProps> = ({ lot, onClose, onSuccess }) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [splitItems, setSplitItems] = useState<Array<{ quantity: string; packaging_type: string }>>([
    { quantity: '', packaging_type: 'Khay 500g màng thở OCOP' },
    { quantity: '', packaging_type: 'Thùng carton 5kg xuất khẩu' },
  ]);
  const [splitTareLoss, setSplitTareLoss] = useState('0');
  const [isSplitting, setIsSplitting] = useState(false);

  if (!lot) return null;

  const parentQty = lot.remaining_quantity ?? lot.quantity;
  const currentSum = splitItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0) + (Number(splitTareLoss) || 0);
  const diff = Math.round((currentSum - parentQty) * 100) / 100;
  const isBalanced = Math.abs(diff) <= 0.05;

  const handleSplitSubmit = async () => {
    const items = splitItems
      .filter((it) => Number(it.quantity) > 0)
      .map((it) => ({
        quantity: Number(it.quantity),
        packaging_type: it.packaging_type,
      }));

    if (items.length === 0) {
      showToast('Vui lòng nhập sản lượng cho ít nhất 1 quy cách đóng gói', 'error');
      return;
    }

    const tare = Number(splitTareLoss) || 0;
    const sumAllocated = items.reduce((s, it) => s + it.quantity, 0) + tare;

    if (Math.abs(sumAllocated - parentQty) > 0.05) {
      showToast(
        `Cân bằng khối lượng không khớp: Tổng phân bổ (${sumAllocated} kg) khác khối lượng lô (${parentQty} kg)`,
        'error'
      );
      return;
    }

    try {
      setIsSplitting(true);
      await splitLot(lot.id, {
        split_items: items,
        tare_loss_kg: tare,
      });
      showToast(`Đã chia tách lô [${lot.lot_code}] thành ${items.length} lô đóng gói thành phẩm!`, 'success');
      queryClient.invalidateQueries({ queryKey: ['gs1-lots'] });
      onSuccess?.();
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Chia tách lô thất bại', 'error');
    } finally {
      setIsSplitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in text-[13px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSplitting) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3 border-purple-100">
          <h3 className="font-black text-purple-900 text-sm flex items-center gap-2">
            <Split className="w-5 h-5 text-purple-600" />
            Chia Tách Lô Thành Phẩm Đóng Gói (Batch Split)
          </h3>
          <button
            type="button"
            disabled={isSplitting}
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Parent Lot Info */}
        <div className="bg-purple-50/60 border border-purple-200 p-3 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-[11px] text-purple-700 font-semibold uppercase tracking-wider">Lô gốc (Cha)</div>
            <div className="font-mono font-bold text-slate-900 text-sm">{lot.lot_code}</div>
            <div className="text-xs text-slate-600">{lot.season_name} • {lot.plot_code}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-purple-700 font-semibold">Khối lượng khả dụng</div>
            <div className="font-mono font-black text-purple-900 text-base">
              {parentQty.toLocaleString('vi-VN')} kg
            </div>
          </div>
        </div>

        {/* Split Items */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800">
              Phân bổ các lô đóng gói thành phẩm con:
            </label>
            <button
              type="button"
              onClick={() => {
                setSplitItems([
                  ...splitItems,
                  { quantity: '', packaging_type: 'Khay 500g màng thở OCOP' },
                ]);
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded-lg border border-purple-200 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm quy cách
            </button>
          </div>

          <div className="space-y-2">
            {splitItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="text-xs font-bold font-mono text-purple-800 w-6 text-center">
                  #{idx + 1}
                </span>
                <div className="flex-1">
                  <input
                    type="text"
                    value={item.packaging_type}
                    onChange={(e) => {
                      const next = [...splitItems];
                      next[idx].packaging_type = e.target.value;
                      setSplitItems(next);
                    }}
                    placeholder="Quy cách đóng gói (Khay 500g, Thùng 5kg...)"
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white focus:ring-1 focus:ring-purple-500"
                  />
                </div>
                <div className="w-32">
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...splitItems];
                        next[idx].quantity = e.target.value;
                        setSplitItems(next);
                      }}
                      placeholder="Số lượng"
                      className="w-full text-xs p-2 pr-7 border border-slate-300 rounded-lg bg-white font-mono font-bold text-right focus:ring-1 focus:ring-purple-500"
                    />
                    <span className="absolute right-2 top-2 text-[10px] text-slate-400 font-bold">kg</span>
                  </div>
                </div>
                {splitItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSplitItems(splitItems.filter((_, i) => i !== idx));
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Tare loss */}
          <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="text-xs font-medium text-slate-700">
              <span className="font-bold">Hao hụt sơ chế / phân loại (Tare loss):</span>
              <p className="text-[11px] text-slate-500">Lá úa, cuống gãy, bụi đất loại bỏ khi đóng gói</p>
            </div>
            <div className="w-32">
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={splitTareLoss}
                  onChange={(e) => setSplitTareLoss(e.target.value)}
                  className="w-full text-xs p-2 pr-7 border border-slate-300 rounded-lg bg-white font-mono font-bold text-right focus:ring-1 focus:ring-purple-500"
                />
                <span className="absolute right-2 top-2 text-[10px] text-slate-400 font-bold">kg</span>
              </div>
            </div>
          </div>
        </div>

        {/* Mass Balance Indicator */}
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
            isBalanced
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div>
            <div className="font-bold flex items-center gap-1.5">
              {isBalanced ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Cân bằng khối lượng chuẩn xác (Mass Balance Verified)</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Chưa cân bằng khối lượng (Chênh lệch: {diff > 0 ? `+${diff}` : diff} kg)</span>
                </>
              )}
            </div>
            <div className="text-[11px] mt-0.5 opacity-80">
              Tổng phân bổ: <strong>{currentSum.toLocaleString('vi-VN')} kg</strong> / Lô gốc: <strong>{parentQty.toLocaleString('vi-VN')} kg</strong>
            </div>
          </div>
          <div className="font-mono font-black text-sm">
            {Math.round((currentSum / (parentQty || 1)) * 100)}%
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={isSplitting}
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={isSplitting || !isBalanced}
            onClick={handleSplitSubmit}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
          >
            {isSplitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang tạo các lô con...</span>
              </>
            ) : (
              <>
                <Split className="w-4 h-4" />
                <span>Xác nhận Chia Tách Lô</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
