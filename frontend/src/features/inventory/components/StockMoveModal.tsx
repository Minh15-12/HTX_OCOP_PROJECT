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
    note: string;
    type: 'IN' | 'OUT';
    paymentMethod?: 'DEBT_ADVANCE' | 'CASH_NOW' | 'SUPPLIER_DEBT' | 'CASH_PAYMENT';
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
  }) => void;
}

export const StockMoveModal: React.FC<StockMoveModalProps> = ({
  type,
  items,
  defaultItem,
  onClose,
  onSubmit,
}) => {
  const { data: seasonsList = [] } = useQuery({
    queryKey: ['cropSeasonsList'],
    queryFn: () => fetchCropSeasons(),
  });

  const { data: membersList = [] } = useQuery({
    queryKey: ['members'],
    queryFn: () => getMembersFromApi(),
  });

  const { data: warehousesList = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehouseService.getWarehouses(),
  });

  const activeMembers = useMemo(
    () => membersList.filter((m) => m.status === 'ACTIVE' || m.status === 'DRAFT' || m.status === 'PROSPECTIVE'),
    [membersList]
  );

  const [itemId, setItemId] = useState(defaultItem?.id || items[0]?.id || '');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [seasonId, setSeasonId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'DEBT_ADVANCE' | 'CASH_NOW'>('DEBT_ADVANCE');
  const [supplierName, setSupplierName] = useState('Công ty CP Phân bón Bình Điền');
  const [customSupplier, setCustomSupplier] = useState('');
  const [inPaymentMethod, setInPaymentMethod] = useState<'SUPPLIER_DEBT' | 'CASH_PAYMENT'>('SUPPLIER_DEBT');
  const [batchCode, setBatchCode] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [overrideApproval, setOverrideApproval] = useState(false);

  // Durable Tool extra fields
  const [serialNumber, setSerialNumber] = useState('');
  const [nextCalibrationDate, setNextCalibrationDate] = useState(
    () => addDaysVietnamDateString(180)
  );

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
  const item = items.find((i) => i.id === itemId);
  const isDurable = Boolean(item?.isDurableTool || item?.category === 'Nông cụ');
  const qtyNum = Number(qty) || 0;
  const isIn = type === 'IN';

  // Stock validation
  const exceedsStock = type === 'OUT' && item && qtyNum > item.stockQty;

  // Credit limit calculation from real Member API values
  const unitPrice = item?.unitPrice || 0;
  const orderAmount = qtyNum * unitPrice;
  const creditLimit = Number(selectedMember?.credit_limit ?? 0);
  const currentDebt = Number(selectedMember?.current_debt ?? 0);
  const projectedTotalDebt = currentDebt + orderAmount;
  const remainingCredit = creditLimit > 0 ? creditLimit - projectedTotalDebt : 0;
  const isCreditExceeded =
    !isIn && paymentMethod === 'DEBT_ADVANCE' && creditLimit > 0 && projectedTotalDebt > creditLimit;
  const creditUsagePercent =
    creditLimit > 0 ? Math.min(100, Math.round((projectedTotalDebt / creditLimit) * 100)) : 0;

  // Form validity
  const valid = Boolean(
    itemId &&
      qtyNum > 0 &&
      !exceedsStock &&
      (isIn ||
        (Boolean(memberId) &&
          (paymentMethod === 'CASH_NOW' || !isCreditExceeded || overrideApproval)))
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const finalSupplier = supplierName === 'OTHER' ? (customSupplier || 'Nhà cung cấp vật tư') : supplierName;
    onSubmit({
      itemId,
      qty: qtyNum,
      note,
      type,
      paymentMethod: isIn ? inPaymentMethod : paymentMethod,
      supplierName: isIn ? finalSupplier : undefined,
      warehouseId: warehouseId || undefined,
      seasonId: isIn ? undefined : (seasonId || undefined),
      seasonName: isIn ? undefined : selectedSeason?.name,
      memberId: isIn ? undefined : (selectedMember?.id || memberId || undefined),
      memberName: isIn ? undefined : selectedMember ? `${selectedMember.full_name} (${selectedMember.member_code})` : undefined,
      batchCode: isIn && batchCode.trim() ? batchCode.trim().toUpperCase() : undefined,
      expiryDate: isIn && expiryDate ? expiryDate : undefined,
      serialNumber: isDurable ? serialNumber || `TOOL-${Date.now().toString().slice(-4)}` : undefined,
      nextCalibrationDate: isDurable ? nextCalibrationDate : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in text-[13px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-slate-200">
        {/* Modal Header */}
        <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                isIn ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'
              }`}
            >
              {isIn ? <ArrowDownRight className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                {isIn ? 'Lập Phiếu Nhập Kho Vật Tư Nông Nghiệp' : 'Lập Phiếu Xuất Cấp Nợ Đầu Vụ (Mẫu 02-VT)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isIn
                  ? 'Nghiệm thu vật tư từ nhà cung cấp vào kho lưu trữ HTX'
                  : 'Xuất nợ trả chậm cho xã viên kèm kiểm soát trần tín dụng & TK 005'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-4 overflow-y-auto space-y-4 text-xs">
          {/* Chọn vật tư */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Chọn Vật Tư / Nông Cụ (*)
            </label>
            <select
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} — [Tồn: {it.stockQty.toLocaleString('vi-VN')} {it.unit}] — [Đơn giá: {money(it.unitPrice)}]
                </option>
              ))}
            </select>
          </div>

          {/* Số lượng */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Số lượng {isIn ? 'nhập' : 'xuất'} ({item?.unit || 'đơn vị'}) (*)
              </label>
              <input
                type="number"
                min="0.1"
                step="any"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="Nhập số lượng..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-mono text-sm font-black"
              />
              {exceedsStock && (
                <p className="text-[11px] text-rose-600 font-bold mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Vượt quá tồn kho ({item?.stockQty.toLocaleString('vi-VN')} {item?.unit})!
                </p>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Đơn giá tham chiếu (VNĐ)
              </label>
              <div className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-mono text-sm font-bold text-slate-700 flex items-center justify-between">
                <span>{money(unitPrice)}</span>
                <span className="text-[11px] text-slate-400">/{item?.unit || 'kg'}</span>
              </div>
            </div>
          </div>

          {/* Kho thực hiện */}
          {warehousesList.length > 0 && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Kho hàng áp dụng
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-medium"
              >
                {warehousesList.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.warehouse_code})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* NẾU LÀ NHẬP KHO: CHỌN NHÀ CUNG CẤP, SỐ LÔ & HÌNH THỨC THANH TOÁN */}
          {isIn && (
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mã lô sản xuất (FEFO)
                  </label>
                  <input
                    type="text"
                    value={batchCode}
                    onChange={(e) => setBatchCode(e.target.value)}
                    placeholder="VD: LOT-NPK-2026A (tự sinh nếu trống)"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-mono text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Hạn sử dụng lô vật tư
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-mono text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nhà cung cấp / Đối tác giao hàng (*)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-bold focus:outline-none"
                  >
                    <option value="Công ty CP Phân bón Bình Điền">Công ty CP Phân bón Bình Điền</option>
                    <option value="Đại lý Thuốc BVTV Syngenta Lâm Đồng">Đại lý BVTV Syngenta Lâm Đồng</option>
                    <option value="Công ty TNHH Hạt giống Rijk Zwaan VN">Công ty Hạt giống Rijk Zwaan VN</option>
                    <option value="Công ty TNHH Yara Việt Nam">Công ty TNHH Yara Việt Nam</option>
                    <option value="OTHER">Đối tác cung ứng khác (Nhập tay)...</option>
                  </select>

                  {supplierName === 'OTHER' ? (
                    <input
                      type="text"
                      placeholder="Nhập tên nhà cung cấp..."
                      value={customSupplier}
                      onChange={(e) => setCustomSupplier(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-bold focus:outline-none"
                      required
                    />
                  ) : (
                    <div className="px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl font-medium text-[11.5px] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Nhà cung ứng vật tư đạt chuẩn</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 text-xs mb-1.5">
                  Phương thức thanh toán tiền hàng nhập kho (*)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInPaymentMethod('SUPPLIER_DEBT')}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      inPaymentMethod === 'SUPPLIER_DEBT'
                        ? 'bg-amber-50/80 border-amber-400 ring-1 ring-amber-400 text-amber-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full mt-0.5 border flex items-center justify-center shrink-0 ${inPaymentMethod === 'SUPPLIER_DEBT' ? 'border-amber-600 bg-amber-600' : 'border-slate-300'}`}>
                      {inPaymentMethod === 'SUPPLIER_DEBT' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Mua nợ gối đầu NCC (TK 331)</div>
                      <div className="text-[11px] text-slate-500 font-normal mt-0.5 leading-snug">
                        Tự động ghi sổ Công nợ phải trả Nhà cung cấp (Hạn thanh toán 30-45 ngày).
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInPaymentMethod('CASH_PAYMENT')}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      inPaymentMethod === 'CASH_PAYMENT'
                        ? 'bg-blue-50/80 border-blue-400 ring-1 ring-blue-400 text-blue-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full mt-0.5 border flex items-center justify-center shrink-0 ${inPaymentMethod === 'CASH_PAYMENT' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'}`}>
                      {inPaymentMethod === 'CASH_PAYMENT' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Chi tiền mặt / CK ngay</div>
                      <div className="text-[11px] text-slate-500 font-normal mt-0.5 leading-snug">
                        HTX xuất quỹ thanh toán ngay. Tự động lập Phiếu chi vào Sổ quỹ HTX.
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {!isIn && (
            <>
              {/* Mùa vụ & Xã viên */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mùa vụ canh tác áp dụng
                  </label>
                  <select
                    value={seasonId}
                    onChange={(e) => setSeasonId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-medium"
                  >
                    <option value="">-- Không gắn mùa vụ --</option>
                    {seasonsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Xã viên nhận vật tư (*)
                  </label>
                  <select
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-medium"
                  >
                    {activeMembers.length === 0 ? (
                      <option value="">Đang tải danh sách xã viên...</option>
                    ) : (
                      activeMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} ({m.member_code})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {/* Hình thức xuất kho & Thanh toán */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <label className="block font-bold text-slate-800 text-xs">
                  Phương thức thanh toán / Ghi nhận tài chính (*)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('DEBT_ADVANCE')}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      paymentMethod === 'DEBT_ADVANCE'
                        ? 'bg-blue-50/80 border-blue-400 ring-1 ring-blue-400 text-blue-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full mt-0.5 border flex items-center justify-center shrink-0 ${paymentMethod === 'DEBT_ADVANCE' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'}`}>
                      {paymentMethod === 'DEBT_ADVANCE' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Ghi nợ ứng trước đầu vụ (Mẫu 02-VT)</div>
                      <div className="text-[11px] text-slate-500 font-normal mt-0.5 leading-snug">
                        Tự động ghi sổ công nợ phải thu, kiểm soát trần nợ & cấn trừ khi thu hoạch.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH_NOW')}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      paymentMethod === 'CASH_NOW'
                        ? 'bg-emerald-50/80 border-emerald-400 ring-1 ring-emerald-400 text-emerald-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full mt-0.5 border flex items-center justify-center shrink-0 ${paymentMethod === 'CASH_NOW' ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300'}`}>
                      {paymentMethod === 'CASH_NOW' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Thu tiền mặt ngay</div>
                      <div className="text-[11px] text-slate-500 font-normal mt-0.5 leading-snug">
                        Xã viên thanh toán ngay. Tự động lập Phiếu thu tiền mặt vào Sổ quỹ HTX.
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {paymentMethod === 'CASH_NOW' ? (
                <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-emerald-900 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Thanh toán ngay bằng tiền mặt: <strong>{money(orderAmount)}</strong> (Không ghi nợ, không chiếm dụng hạn mức tín dụng).</span>
                  </div>
                  <span className="font-bold text-emerald-700 font-mono shrink-0">Lập Phiếu Thu Sổ Quỹ</span>
                </div>
              ) : (
                /* BẢNG TÍNH TRẦN TÍN DỤNG THỜI GIAN THỰC (REALTIME CREDIT LIMIT) */
                <div className="p-3.5 bg-gradient-to-br from-slate-50 to-blue-50/40 rounded-xl border border-blue-200/80 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-black text-blue-900 text-xs">
                      <Wallet className="w-4 h-4 text-blue-700" />
                      Hạn Mức Tín Dụng Nợ Vật Tư Đầu Vụ (Quy chế HTX)
                    </div>
                    <span className="font-mono font-black text-xs text-blue-800">
                      Trần nợ: {money(creditLimit)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center pt-1 border-t border-blue-100">
                    <div className="bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                      <div className="text-[10.5px] text-slate-500 font-medium">Nợ cũ chưa trả</div>
                      <div className="font-mono font-black text-slate-800 mt-0.5">{money(currentDebt)}</div>
                    </div>
                    <div className="bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                      <div className="text-[10.5px] text-blue-600 font-bold">+ Đơn xuất này</div>
                      <div className="font-mono font-black text-blue-700 mt-0.5">{money(orderAmount)}</div>
                    </div>
                    <div className={`p-2 rounded-lg border shadow-2xs ${isCreditExceeded ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-emerald-50 border-emerald-300 text-emerald-800'}`}>
                      <div className="text-[10.5px] font-bold">Hạn mức còn lại</div>
                      <div className="font-mono font-black mt-0.5">{money(remainingCredit)}</div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div>
                    <div className="flex justify-between text-[10.5px] text-slate-500 mb-1">
                      <span>Mức sử dụng tín dụng</span>
                      <span className="font-bold font-mono">{creditUsagePercent}%</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isCreditExceeded ? 'bg-rose-600' : creditUsagePercent > 80 ? 'bg-amber-500' : 'bg-emerald-600'
                        }`}
                        style={{ width: `${creditUsagePercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Cảnh báo vượt trần nợ */}
                  {isCreditExceeded && (
                    <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-xl space-y-1.5 animate-shake">
                      <div className="flex items-center gap-1.5 text-xs font-black text-rose-800">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                        CẢNH BÁO: VƯỢT TRẦN TÍN DỤNG NÔNG CỤ / VẬT TƯ!
                      </div>
                      <p className="text-[11px] text-rose-700 leading-snug">
                        Đơn hàng làm tổng nợ ({money(projectedTotalDebt)}) vượt quá hạn mức tối đa ({money(creditLimit)}).
                        Số tiền vượt trần: <strong className="font-mono text-rose-900">{money(projectedTotalDebt - creditLimit)}</strong>.
                      </p>
                      <label className="flex items-center gap-2 pt-1 text-slate-800 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={overrideApproval}
                          onChange={(e) => setOverrideApproval(e.target.checked)}
                          className="rounded border-rose-400 text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                        <span>Đã có phê duyệt ngoại lệ của Giám đốc HTX (Kèm biên bản HĐQT)</span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Thông tin mở rộng nếu là Nông cụ lâu bền (TK 005) */}
              {isDurable && (
                <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5">
                  <div className="flex items-center gap-1.5 font-black text-amber-900 text-xs">
                    <Wrench className="w-4 h-4 text-amber-700" />
                    Định Danh Nông Cụ & Lịch Hiệu Chuẩn KCS (Tài khoản 005)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                        <Hash className="w-3 h-3 text-slate-400" />
                        Số Serial / Mã định danh nông cụ (*)
                      </label>
                      <input
                        type="text"
                        value={serialNumber}
                        onChange={(e) => setSerialNumber(e.target.value)}
                        placeholder="VD: TOOL-ATAGO-01..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono font-bold text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        Hạn hiệu chuẩn KCS tiếp theo
                      </label>
                      <input
                        type="date"
                        value={nextCalibrationDate}
                        onChange={(e) => setNextCalibrationDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono font-bold text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Ghi chú */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Diễn giải / Ghi chú chứng từ
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isIn ? 'VD: Nhập kho bổ sung 15 bao NPK hòa tan Haifa...' : 'VD: Cấp nợ phân bón lót đầu vụ theo cam kết bao tiêu...'}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex justify-between items-center pt-3 border-t border-slate-200">
            <div className="text-[11.5px] text-slate-500 font-medium">
              <span>
                Thành tiền phiếu: <strong className="font-mono font-black text-slate-900">{money(orderAmount)}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!valid}
                className={`px-5 py-2 text-white font-bold text-xs rounded-xl shadow-xs transition-all active:scale-98 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isIn
                    ? inPaymentMethod === 'CASH_PAYMENT'
                      ? 'bg-blue-700 hover:bg-blue-800'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                    : paymentMethod === 'CASH_NOW'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {isIn
                  ? inPaymentMethod === 'CASH_PAYMENT'
                    ? 'Xác nhận Nhập kho & Lập Phiếu Chi'
                    : 'Xác nhận Nhập kho & Ghi Nợ Phải Trả'
                  : paymentMethod === 'CASH_NOW'
                  ? 'Xác nhận Xuất kho & Thu tiền mặt'
                  : 'Xác nhận Xuất cấp nợ & Ghi sổ'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
