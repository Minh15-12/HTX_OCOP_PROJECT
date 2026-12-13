import React, { useMemo, useState } from 'react';
import { AlertTriangle, Link as LinkIcon, ShieldCheck } from 'lucide-react';
import { ProductItem } from '@/services/productApi';
import { FarmPlot } from '@/services/farmPlotApi';
import type { HarvestItem } from '@/types/agriculture';
import { getVietnamDateString } from '@/utils/formatters';

interface AttachLotModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: ProductItem[];
  harvests: HarvestItem[];
  plots?: FarmPlot[];
  selectedProductId: string;
  setSelectedProductId: (id: string) => void;
  selectedLotId: string;
  setSelectedLotId: (id: string) => void;
  attachQuantity: number;
  setAttachQuantity: (qty: number) => void;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
}

const BLOCKED_LOT_STATUSES = ['RECALLED', 'EXPIRED', 'REJECTED', 'TRANSFORMED', 'DISPOSED', 'CANCELLED'];

function getLotIneligibilityReason(h: HarvestItem, product?: ProductItem, plots: FarmPlot[] = []): string | null {
  const lotStatus = String((h as any).lot_status || 'CREATED').toUpperCase();
  if (BLOCKED_LOT_STATUSES.includes(lotStatus)) {
    return `Trạng thái lô ${lotStatus}`;
  }
  if ((h as any).expiry_date) {
    const expStr = String((h as any).expiry_date).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(expStr) && expStr < getVietnamDateString()) {
      return `Hết hạn ${(h as any).expiry_date}`;
    }
  }
  if (
    h.quality_grade === 'REJECT' ||
    h.kcs_status === 'REJECTED' ||
    h.kcs_quick_lab?.test_result === 'LAB_REJECTED' ||
    h.is_phi_cleared === false ||
    h.kcs_gate_check?.passed === false ||
    h.quota_audit_status === 'REJECTED'
  ) {
    return 'Không đạt KCS / PHI / Lab';
  }

  const allowedPlotIds = product?.farm_plot_ids?.length
    ? product.farm_plot_ids
    : product?.farm_plot_id
    ? [product.farm_plot_id]
    : [];
  const allowedUnitIds = product?.production_unit_ids?.length
    ? product.production_unit_ids
    : product?.production_unit_id
    ? [product.production_unit_id]
    : [];

  if (allowedPlotIds.length > 0 && h.plot_id && !allowedPlotIds.includes(h.plot_id)) {
    return 'Khác danh sách thửa đất đã ghim trên sản phẩm';
  }

  const harvestPlot = plots.find((pl) => pl.id === h.plot_id);
  const harvestUnitId = (h as any).production_unit_id || harvestPlot?.production_unit_id;
  if (
    allowedPlotIds.length === 0 &&
    allowedUnitIds.length > 0 &&
    harvestUnitId &&
    !allowedUnitIds.includes(harvestUnitId)
  ) {
    return 'Ngoài danh sách vùng trồng đã chọn trên sản phẩm';
  }

  const productPucs = (product?.puc_code || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const harvestPucCandidates = [
    (h as any).puc_code,
    (h as any).unit_code,
    harvestPlot?.unit_code,
    (harvestPlot as any)?.puc_code,
  ]
    .flatMap((v) => String(v || '').split(','))
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (
    productPucs.length > 0 &&
    harvestPucCandidates.length > 0 &&
    !harvestPucCandidates.some((code) => productPucs.includes(code))
  ) {
    return `Khác PUC (${harvestPucCandidates[0]})`;
  }
  return null;
}

export const AttachLotModal: React.FC<AttachLotModalProps> = ({
  isOpen,
  onClose,
  products,
  harvests,
  plots = [],
  selectedProductId,
  setSelectedProductId,
  selectedLotId,
  setSelectedLotId,
  attachQuantity,
  setAttachQuantity,
  onSubmit,
  isPending,
}) => {
  const [formError, setFormError] = useState<string | null>(null);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId),
    [products, selectedProductId]
  );

  const lotHarvests = useMemo(
    () =>
      harvests
        .filter((h) => Boolean(h.lot_id))
        .map((h) => ({
          harvest: h,
          blockReason: getLotIneligibilityReason(h, selectedProduct, plots),
        })),
    [harvests, selectedProduct, plots]
  );

  const selectedHarvestEntry = useMemo(
    () => lotHarvests.find((entry) => entry.harvest.lot_id === selectedLotId),
    [lotHarvests, selectedLotId]
  );

  if (!isOpen) return null;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedProductId) {
      setFormError('Vui lòng chọn Sản phẩm OCOP.');
      return;
    }
    if (!selectedLotId || !selectedHarvestEntry) {
      setFormError('Vui lòng chọn một Lô thu hoạch GS1 hợp lệ.');
      return;
    }
    if (selectedHarvestEntry.blockReason) {
      setFormError(`Lô này không đủ điều kiện liên kết: ${selectedHarvestEntry.blockReason}.`);
      return;
    }
    const maxQty = Number(selectedHarvestEntry.harvest.quantity_kg || 0);
    if (!Number.isFinite(attachQuantity) || attachQuantity <= 0) {
      setFormError('Sản lượng phân bổ phải lớn hơn 0.');
      return;
    }
    if (maxQty > 0 && attachQuantity > maxQty) {
      setFormError(`Sản lượng phân bổ (${attachQuantity}) vượt quá sản lượng lô (${maxQty} ${(selectedHarvestEntry.harvest as any).unit || 'kg'}).`);
      return;
    }

    onSubmit(e);
  };

  const lotUnit = (selectedHarvestEntry?.harvest as any)?.unit || 'kg';

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-modal border border-slate-100">
        <div className="flex items-center gap-2 text-emerald-800">
          <LinkIcon className="w-5 h-5 text-emerald-600" />
          <h3 className="text-lg font-extrabold text-slate-900">
            Liên Kết Lô Thu Hoạch Vào Sản Phẩm OCOP
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          Chỉ những lô nông sản đạt KCS, tuân thủ PHI, còn hiệu lực và đúng vùng trồng mới được phép liên kết vào mã sản phẩm OCOP.
        </p>

        {formError && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form noValidate onSubmit={handleFormSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Chọn Sản phẩm OCOP *</label>
            <select
              value={selectedProductId}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                setFormError(null);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold text-slate-900"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.product_name} ({p.product_code}) - {p.star_rating || 0} Sao
                </option>
              ))}
            </select>
            {selectedProduct && (
              <div className="mt-1.5 p-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-900 space-y-0.5 break-words whitespace-normal">
                <span className="font-bold block">Phạm vi liên kết tem GS1 hợp lệ:</span>
                {selectedProduct.farm_plots_summary && selectedProduct.farm_plots_summary.length > 0 ? (
                  <span>
                    Chỉ mở khóa lô thu hoạch từ {selectedProduct.farm_plots_summary.length} thửa đất đã ghim:{' '}
                    <strong className="font-mono">
                      {selectedProduct.farm_plots_summary.map((pl) => pl.plot_code).join(', ')}
                    </strong>
                  </span>
                ) : selectedProduct.production_units_summary && selectedProduct.production_units_summary.length > 0 ? (
                  <span>
                    Chỉ mở khóa lô thu hoạch thuộc {selectedProduct.production_units_summary.length} vùng trồng đã chọn:{' '}
                    <strong>
                      {selectedProduct.production_units_summary
                        .map((u) => `${u.name} (${u.puc_code || u.unit_code})`)
                        .join('; ')}
                    </strong>
                  </span>
                ) : selectedProduct.puc_code ? (
                  <span>
                    Lọc theo mã PUC: <strong className="font-mono">{selectedProduct.puc_code}</strong>
                  </span>
                ) : (
                  <span className="text-slate-600">Chưa ghim vùng trồng hoặc thửa đất cụ thể.</span>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Chọn Lô Thu Hoạch Đạt KCS *</label>
            <select
              value={selectedLotId}
              onChange={(e) => {
                const newLotId = e.target.value;
                setSelectedLotId(newLotId);
                setFormError(null);
                const found = lotHarvests.find((item) => item.harvest.lot_id === newLotId);
                if (found && Number(found.harvest.quantity_kg || 0) > 0) {
                  setAttachQuantity(Number(found.harvest.quantity_kg));
                }
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-emerald-800 font-bold"
            >
              {lotHarvests.length === 0 ? (
                <option value="">Chưa có lô thu hoạch nào được cấp mã lô GS1...</option>
              ) : (
                <>
                  <option value="">-- Chọn lô GS1 đạt kiểm định --</option>
                  {lotHarvests.map(({ harvest: h, blockReason }) => (
                    <option key={h.id} value={h.lot_id!} disabled={Boolean(blockReason)}>
                      {h.lot_code || h.harvest_code} - {h.plot_name} ({h.quantity_kg} {(h as any).unit || 'kg'}, Brix {h.brix_level ?? '—'})
                      {blockReason ? ` [BỊ KHÓA: ${blockReason}]` : ' [Đạt chuẩn]'}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Sản lượng phân bổ từ lô ({lotUnit}) *
            </label>
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={attachQuantity}
              onChange={(e) => {
                setAttachQuantity(Number(e.target.value));
                setFormError(null);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold text-slate-800"
            />
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              {selectedHarvestEntry
                ? `Tổng sản lượng gốc của lô: ${selectedHarvestEntry.harvest.quantity_kg} ${lotUnit}. Không được phân bổ vượt quá sản lượng còn lại.`
                : 'Chọn lô để xem sản lượng khả dụng.'}
            </span>
          </div>

          <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <strong>Chuỗi truy xuất khép kín:</strong> Người tiêu dùng quét mã QR trên bao bì sản phẩm OCOP này sẽ
              xem được trọn vẹn nhật ký canh tác của thửa đất, kết quả kiểm nghiệm Quick Lab và giấy chứng nhận OCOP
              hợp lệ.
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2 bg-emerald-700 text-white rounded-lg font-extrabold hover:bg-emerald-800 shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isPending ? 'Đang liên kết...' : 'Xác nhận liên kết'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
