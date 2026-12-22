import React, { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  ArrowDownRight,
  ArrowUpRight,
  AlertTriangle,
  Wallet,
  ShieldAlert,
  CheckCircle2,
  Wrench,
  Calendar,
  Hash,
} from 'lucide-react';
import { Material } from '../../../types/inventory';
import { fetchCropSeasons } from '@/services/cropSeasonApi';
import { getMembersFromApi } from '@/services/memberService';
import { warehouseService } from '@/services/warehouseService';
import { addDaysVietnamDateString } from '@/utils/formatters';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface StockMoveModalProps {
  type: 'IN' | 'OUT';
  items: Material[];
  defaultItem?: Material | null;
  onClose: () => void;
  onSubmit: (payload: {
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
    memberName?: string;
    batchCode?: string;
    expiryDate?: string;
    serialNumber?: string;
    nextCalibrationDate?: string;
  }) => Promise<void> | void;
}

export const StockMoveModal: React.FC<StockMoveModalProps> = ({
  type,
  items,
  defaultItem,
  onClose,
  onSubmit,
}) => {
  const {
    data: seasonsList = [],
    isLoading: loadingSeasons,
    isError: seasonsError,
  } = useQuery({
    queryKey: ['cropSeasonsList'],
    queryFn: () => fetchCropSeasons(),
  });

  const {
    data: membersList = [],
    isLoading: loadingMembers,
    isError: membersError,
    refetch: refetchMembers,
  } = useQuery({
    queryKey: ['members'],
    queryFn: () => getMembersFromApi(),
  });

  const {
    data: warehousesList = [],
    isLoading: loadingWarehouses,
    isError: warehousesError,
  } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehouseService.getWarehouses(),
  });

  const activeMembers = useMemo(
    () => membersList.filter((m) => m.status === 'ACTIVE' || m.status === 'DRAFT' || m.status === 'PROSPECTIVE'),
    [membersList]
  );

  const [itemId, setItemId] = useState(defaultItem?.id || items[0]?.id || '');
  const [qty, setQty] = useState('');
  const [unitPriceInput, setUnitPriceInput] = useState<string>('');
  const [note, setNote] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [seasonId, setSeasonId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [issueType, setIssueType] = useState<'CREDIT_ADVANCE' | 'SALE_CASH' | 'SALE_BANK' | 'INTERNAL_USE'>('CREDIT_ADVANCE');
  const [paymentMode, setPaymentMode] = useState<'CREDIT_PAYABLE' | 'CASH_111' | 'BANK_112'>('CREDIT_PAYABLE');
  const [supplierName, setSupplierName] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [autoSubmit, setAutoSubmit] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [serialNumber, setSerialNumber] = useState('');
  const [nextCalibrationDate, setNextCalibrationDate] = useState(() => addDaysVietnamDateString(180));

  const item = items.find((i) => i.id === itemId);

  useEffect(() => {
    if (item && unitPriceInput === '') {
      setUnitPriceInput(String(item.unitPrice || 0));
    }
  }, [itemId]);

  useEffect(() => {
    if (!warehouseId && warehousesList.length > 0) {
      setWarehouseId(warehousesList[0].id);
    }
  }, [warehousesList, warehouseId]);

  useEffect(() => {
    if (!seasonId && seasonsList.length > 0) {
      setSeasonId(seasonsList[0].id);
    }
  }, [seasonsList, seasonId]);

  useEffect(() => {
    if (!memberId && activeMembers.length > 0) {
      setMemberId(activeMembers[0].id);
    }
  }, [activeMembers, memberId]);

  const selectedMember = activeMembers.find((m) => m.id === memberId) || activeMembers[0];
  const selectedSeason = seasonsList.find((s) => s.id === seasonId);
  const isDurable = Boolean(item?.isDurableTool || item?.category === 'Nông cụ');
  const qtyNum = Number(qty) || 0;
  const unitPrice = unitPriceInput !== '' ? Math.max(0, Number(unitPriceInput) || 0) : (item?.unitPrice || 0);
  const isIn = type === 'IN';

  const exceedsStock = !isIn && item && qtyNum > item.stockQty;
  const orderAmount = qtyNum * unitPrice;
  const creditLimit = Number(selectedMember?.credit_limit ?? 0);
  const currentDebt = Number(selectedMember?.current_debt ?? 0);
  const projectedTotalDebt = currentDebt + orderAmount;
  const remainingCredit = creditLimit > 0 ? creditLimit - projectedTotalDebt : 0;
  const isCreditExceeded = !isIn && issueType === 'CREDIT_ADVANCE' && projectedTotalDebt > creditLimit;
  const creditUsagePercent = creditLimit > 0 ? Math.min(100, Math.round((projectedTotalDebt / creditLimit) * 100)) : 100;

  const valid = Boolean(
    itemId &&
      qtyNum > 0 &&
      !exceedsStock &&
      !isSubmitting &&
      (isIn
        ? Boolean(supplierName.trim())
        : issueType === 'INTERNAL_USE' || (Boolean(memberId) && (issueType !== 'CREDIT_ADVANCE' || !isCreditExceeded)))
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setIsSubmitting(true);
    try {
      await onSubmit({
        itemId,
        qty: qtyNum,
        unitPrice,
        note,
        type,
        paymentMode: isIn ? paymentMode : undefined,
        issueType: isIn ? undefined : issueType,
        autoSubmit,
        supplierName: isIn ? supplierName.trim() : undefined,
        warehouseId: warehouseId || undefined,
        seasonId: isIn ? undefined : (seasonId || undefined),
        seasonName: isIn ? undefined : selectedSeason?.name,
        memberId: isIn || issueType === 'INTERNAL_USE' ? undefined : (selectedMember?.id || memberId || undefined),
        memberName: isIn || issueType === 'INTERNAL_USE'
          ? undefined
          : selectedMember ? `${selectedMember.full_name} (${selectedMember.member_code})` : undefined,
        batchCode: batchCode.trim() ? batchCode.trim().toUpperCase() : undefined,
        expiryDate: isIn && expiryDate ? expiryDate : undefined,
        serialNumber: !isIn && isDurable ? (serialNumber || undefined) : undefined,
        nextCalibrationDate: !isIn && isDurable ? nextCalibrationDate : undefined,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in text-[13px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-slate-200">
        <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${isIn ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}`}>
              {isIn ? <ArrowDownRight className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                {isIn ? 'Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp' : 'Lập Phiếu Xuất Kho Vật Tư (Mẫu 02-VT)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isIn ? 'Tạo phiếu nhập theo TT 71/2024 (hạch toán tự động khi được phê duyệt)' : 'Kiểm soát FEFO theo kho, trần tín dụng & ghi sổ kế toán kép'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-3.5">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Chọn vật tư - nông cụ (*)</label>
            <select
              value={itemId}
              onChange={(e) => {
                const next = items.find((i) => i.id === e.target.value);
                setItemId(e.target.value);
                setUnitPriceInput(String(next?.unitPrice || 0));
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  [{it.code}] {it.name} — Khả dụng: {it.stockQty} {it.unit}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Số lượng ({item?.unit || 'đơn vị'}) *</label>
              <input
                type="number"
                min="0.01"
                step="any"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="VD: 15"
                className={`w-full px-3 py-2 bg-slate-50 border rounded-xl font-mono text-sm font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 ${exceedsStock ? 'border-rose-500 focus:ring-rose-500' : 'border-slate-300 focus:ring-emerald-500'}`}
                required
              />
              {exceedsStock && (
                <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Vượt tồn khả dụng ({item?.stockQty})!
                </p>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Đơn giá ({item?.unit || 'đơn vị'}) *</label>
              <input
                type="number"
                min="0"
                step="100"
                value={unitPriceInput}
                onChange={(e) => setUnitPriceInput(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono text-sm font-bold text-slate-900 focus:bg-white focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Kho áp dụng</label>
              <select
                value={warehouseId}
                disabled={loadingWarehouses}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-xs font-semibold focus:outline-none disabled:opacity-60"
              >
                {warehousesList.length === 0 && (
                  <option value="">
                    {loadingWarehouses
                      ? 'Đang tải kho...'
                      : warehousesError
                      ? 'Lỗi tải kho (tự chọn mặc định)'
                      : '-- Mặc định --'}
                  </option>
                )}
                {warehousesList.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
          </div>

          {isIn ? (
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mã lô (FEFO)</label>
                  <input
                    type="text"
                    value={batchCode}
                    onChange={(e) => setBatchCode(e.target.value)}
                    placeholder="VD: LOT-2026A (trống để tự sinh)"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hạn sử dụng lô</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nhà cung cấp / Đối tác giao hàng (*)</label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Nhập tên Nhà cung cấp (VD: Công ty Phân bón...)"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 text-xs mb-1.5">Hình thức thanh toán nhập kho (*)</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'CREDIT_PAYABLE' as const, title: 'Ghi nợ NCC (TK 331)', desc: 'Mở Công nợ phải trả' },
                    { id: 'CASH_111' as const, title: 'Tiền mặt (TK 111)', desc: 'Tự động lập Phiếu chi' },
                    { id: 'BANK_112' as const, title: 'Ngân hàng (TK 112)', desc: 'Chi chuyển khoản' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMode(opt.id)}
                      className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                        paymentMode === opt.id
                          ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 text-emerald-950'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-[11.5px] font-black">{opt.title}</div>
                      <div className="text-[10.5px] text-slate-500">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mùa vụ áp dụng</label>
                  <select
                    value={seasonId}
                    disabled={loadingSeasons}
                    onChange={(e) => setSeasonId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold disabled:opacity-60"
                  >
                    <option value="">
                      {loadingSeasons
                        ? '-- Đang tải mùa vụ... --'
                        : seasonsError
                        ? '-- Lỗi tải danh sách mùa vụ --'
                        : '-- Không gắn mùa vụ --'}
                    </option>
                    {seasonsList.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nghiệp vụ xuất kho (*)</label>
                  <select
                    value={issueType}
                    onChange={(e) => setIssueType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-emerald-900"
                  >
                    <option value="CREDIT_ADVANCE">Ứng nợ đầu vụ (Ghi nợ TK 131)</option>
                    <option value="SALE_CASH">Bán thu tiền mặt ngay (TK 111)</option>
                    <option value="SALE_BANK">Bán chuyển khoản ngân hàng (TK 112)</option>
                    <option value="INTERNAL_USE">Tiêu hao nội bộ HTX (TK 642)</option>
                  </select>
                </div>
              </div>

              {issueType !== 'INTERNAL_USE' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Xã viên / Đối tượng nhận hàng (*)</label>
                  {membersError && (
                    <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center justify-between gap-2">
                      <span>Không thể tải danh sách xã viên từ máy chủ.</span>
                      <button
                        type="button"
                        onClick={() => void refetchMembers()}
                        className="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-800 text-white font-bold text-[10.5px] shrink-0 cursor-pointer"
                      >
                        Tải lại
                      </button>
                    </div>
                  )}
                  <select
                    value={memberId}
                    disabled={loadingMembers}
                    onChange={(e) => setMemberId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold disabled:opacity-60"
                  >
                    {activeMembers.length === 0 ? (
                      <option value="">
                        {loadingMembers
                          ? 'Đang tải danh sách xã viên...'
                          : membersError
                          ? 'Không thể tải danh sách xã viên'
                          : 'Chưa có xã viên đủ điều kiện'}
                      </option>
                    ) : (
                      activeMembers.map((m) => (
                        <option key={m.id} value={m.id}>{m.full_name} ({m.member_code})</option>
                      ))
                    )}
                  </select>
                </div>
              )}

              {issueType === 'CREDIT_ADVANCE' && selectedMember && (
                <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-blue-900">
                    <span className="flex items-center gap-1.5"><Wallet className="w-4 h-4" /> Trần tín dụng xã viên</span>
                    <span className="font-mono">{money(creditLimit)}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                      <div className="text-slate-500">Nợ hiện tại</div>
                      <div className="font-mono font-bold">{money(currentDebt)}</div>
                    </div>
                    <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                      <div className="text-blue-600">+ Phiếu này</div>
                      <div className="font-mono font-bold text-blue-700">{money(orderAmount)}</div>
                    </div>
                    <div className={`p-1.5 rounded-lg border ${isCreditExceeded ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-emerald-50 border-emerald-300 text-emerald-800'}`}>
                      <div>Còn lại</div>
                      <div className="font-mono font-bold">{money(remainingCredit)}</div>
                    </div>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                    <div className={`h-full ${isCreditExceeded ? 'bg-rose-600' : 'bg-emerald-600'}`} style={{ width: `${creditUsagePercent}%` }} />
                  </div>
                  {isCreditExceeded && (
                    <div className="p-2 bg-rose-50 border border-rose-300 rounded-lg text-[11px] text-rose-800 font-semibold flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Tổng nợ ({money(projectedTotalDebt)}) vượt quá trần tín dụng ({money(creditLimit)}). Backend sẽ từ chối duyệt xuất nợ!</span>
                    </div>
                  )}
                </div>
              )}

              {issueType !== 'CREDIT_ADVANCE' && (
                <div className="p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {issueType === 'INTERNAL_USE'
                      ? 'Xuất dùng nội bộ HTX (ghi chi phí quản lý TK 642, không sinh công nợ).'
                      : `Thanh toán ngay (${issueType === 'SALE_BANK' ? 'Ngân hàng TK 112' : 'Tiền mặt TK 111'}): ${money(orderAmount)}.`}
                  </span>
                </div>
              )}

              {isDurable && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-black text-amber-900 text-xs">
                    <Wrench className="w-4 h-4 text-amber-700" /> Định danh nông cụ TK 005
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1 mb-0.5"><Hash className="w-3 h-3" /> Số Serial</label>
                      <input type="text" value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} placeholder="Trống để tự sinh..." className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-xs" />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1 mb-0.5"><Calendar className="w-3 h-3" /> Hạn hiệu chuẩn KCS</label>
                      <input type="date" value={nextCalibrationDate} onChange={(e) => setNextCalibrationDate(e.target.value)} className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-xs" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Diễn giải / Ghi chú chứng từ</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isIn ? 'VD: Nhập kho bổ sung vật tư từ NCC...' : 'VD: Cấp phát vật tư phục vụ sản xuất...'}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSubmit}
              onChange={(e) => setAutoSubmit(e.target.checked)}
              className="w-4 h-4 accent-emerald-700 rounded"
            />
            <span>Gửi duyệt ngay cho Thủ kho/Kế toán sau khi lập phiếu (khuyến nghị)</span>
          </label>

          <div className="flex justify-between items-center pt-3 border-t border-slate-200">
            <div className="text-xs text-slate-600">
              Thành tiền: <strong className="font-mono font-black text-slate-900">{money(orderAmount)}</strong>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} disabled={isSubmitting} className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs cursor-pointer">
                Hủy
              </button>
              <button
                type="submit"
                disabled={!valid}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Đang lưu...' : (autoSubmit ? 'Lập & Gửi duyệt phiếu' : 'Lưu nháp phiếu')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
