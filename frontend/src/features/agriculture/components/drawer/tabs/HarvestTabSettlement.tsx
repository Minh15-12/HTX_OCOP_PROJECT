import React, { useState } from 'react';
import type { HarvestItem } from '@/types/agriculture';
import { DataFieldRow } from '@/components/common/DataFieldRow';
import { formatNumber } from '@/utils/formatters';
import {
  DollarSign,
  Coins,
  Receipt,
  ArrowRightLeft,
  CheckCircle2,
  AlertCircle,
  FileText,
  CreditCard,
  Building2,
  Edit2,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { financeApi, CashTransaction, ReceivablePayable } from '@/services/financeApi';
import { useToast } from '@/components/ui/ToastNotification';
import { Modal } from '@/components/ui/Modal';

interface HarvestTabSettlementProps {
  harvest: HarvestItem;
}

const formatMoney = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

export const HarvestTabSettlement: React.FC<HarvestTabSettlementProps> = ({ harvest }) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  // Dynamic contract pricing per kg
  const [priceGradeA, setPriceGradeA] = useState<number>(65000);
  const [priceGradeB, setPriceGradeB] = useState<number>(45000);
  const [isEditingPrice, setIsEditingPrice] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<'BANK_TRANSFER' | 'CASH'>('BANK_TRANSFER');
  const [settlementNote, setSettlementNote] = useState<string>('');

  const gradeAQty = Number(harvest.grade_a_kg) || 0;
  const gradeBQty = Number(harvest.grade_b_kg) || 0;

  const valueGradeA = gradeAQty * priceGradeA;
  const valueGradeB = gradeBQty * priceGradeB;
  const totalGrossValue = valueGradeA + valueGradeB;
  const serviceFee = Math.round(totalGrossValue * 0.025); // 2.5% service fee per HTX bylaws

  // Query existing cash transactions to check if already settled
  const { data: cashTransactions = [] } = useQuery<CashTransaction[]>({
    queryKey: ['cashTransactions'],
    queryFn: () => financeApi.getCashTransactions(),
    staleTime: 30000,
  });

  const existingSettlementTx = cashTransactions.find(
    (tx) =>
      tx.category === 'Thanh toán tiền thu mua nông sản' &&
      (tx.description.includes(harvest.harvest_code) || (harvest.lot_code && tx.description.includes(harvest.lot_code)))
  );

  // Query member's existing debts to offset
  const { data: receivables = [] } = useQuery<ReceivablePayable[]>({
    queryKey: ['receivables'],
    queryFn: () => financeApi.getReceivablePayables(),
    staleTime: 30000,
  });

  const memberName = harvest.member_name || 'Xã viên HTX';
  const memberDebts = receivables.filter(
    (r) =>
      r.debtType === 'RECEIVABLE' &&
      r.status !== 'SETTLED' &&
      r.remainingAmount > 0 &&
      (memberName ? r.debtorName.toLowerCase().includes(memberName.toLowerCase()) : false)
  );

  const totalOutstandingDebt = memberDebts.reduce((sum, d) => sum + (Number(d.remainingAmount) || 0), 0);
  const maxAllowableOffset = Math.max(0, totalGrossValue - serviceFee);
  const calculatedDebtOffset = Math.min(totalOutstandingDebt, maxAllowableOffset);
  const netPayoutAmount = Math.max(0, totalGrossValue - serviceFee - calculatedDebtOffset);

  // Settlement mutation
  const settlementMutation = useMutation({
    mutationFn: async () => {
      const description = `Quyết toán thu hoạch ${harvest.harvest_code} (Lô: ${harvest.lot_code || 'N/A'}, Thửa: ${harvest.plot_code}) - Giá trị hàng: ${formatMoney(totalGrossValue)}, Phí HTX 2.5%: ${formatMoney(serviceFee)}${
        calculatedDebtOffset > 0 ? `, Cấn trừ nợ: ${formatMoney(calculatedDebtOffset)}` : ''
      }${settlementNote ? ` - Ghi chú: ${settlementNote}` : ''}`;

      // 1. Create Cash Expense Transaction in Cashbook
      const createdTx = await financeApi.createCashTransaction({
        transaction_type: 'EXPENSE',
        category: 'Thanh toán tiền thu mua nông sản',
        amount: netPayoutAmount,
        payer_payee: memberName,
        payment_method: paymentMethod,
        description,
      });

      // 2. If there is debt offset, settle the matching debt records
      if (calculatedDebtOffset > 0 && memberDebts.length > 0) {
        let remainingToOffset = calculatedDebtOffset;
        for (const debt of memberDebts) {
          if (remainingToOffset <= 0) break;
          const settlePart = Math.min(debt.remainingAmount, remainingToOffset);
          await financeApi.createDebtSettlement(debt.id, {
            amount: settlePart,
            payment_method: 'HARVEST_OFFSET',
            note: `Cấn trừ từ lệnh thu hoạch ${harvest.harvest_code}`,
          });
          remainingToOffset -= settlePart;
        }
      }

      return createdTx;
    },
    onSuccess: (tx) => {
      queryClient.invalidateQueries({ queryKey: ['cashTransactions'] });
      queryClient.invalidateQueries({ queryKey: ['receivables'] });
      queryClient.invalidateQueries({ queryKey: ['harvests'] });
      showToast(
        `Đã lập phiếu chi quyết toán [${tx?.voucherNumber || 'PC-QT'}] thành công! ${
          calculatedDebtOffset > 0 ? `Đã cấn trừ ${formatMoney(calculatedDebtOffset)} công nợ cũ.` : ''
        }`,
        'success'
      );
      setIsModalOpen(false);
    },
    onError: (err: any) => {
      showToast(err?.message || 'Có lỗi khi lập phiếu chi quyết toán', 'error');
    },
  });

  return (
    <div className="space-y-4">
      {/* Quick Settlement Summary Card */}
      <div
        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          existingSettlementTx
            ? 'bg-emerald-50/80 border-emerald-300'
            : 'bg-emerald-50 border-emerald-200'
        }`}
      >
        <div>
          <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-emerald-600" />
            <span>Tổng giá trị bao tiêu dự toán ({existingSettlementTx ? 'Đã quyết toán' : 'Tạm tính'})</span>
          </div>
          <div className="text-xl font-black font-mono text-emerald-950 mt-1">
            {formatMoney(totalGrossValue)}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
            Xã viên: <strong>{memberName}</strong> &bull; Thửa đất: <strong>{harvest.plot_code}</strong>
          </div>
        </div>

        {existingSettlementTx ? (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-700 text-white shadow-2xs flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Đã lập phiếu chi ({existingSettlementTx.voucherNumber})
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Chốt quyết toán &amp; Lập phiếu chi</span>
            </button>
          </div>
        )}
      </div>

      {/* CARD 1: CHI TIẾT BẢNG GIÁ THU MUA THEO PHẨM CẤP */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-1.5">
            <DollarSign className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Định giá thu mua theo phẩm cấp KCS
            </h3>
          </div>
          <button
            onClick={() => setIsEditingPrice(!isEditingPrice)}
            className="text-[11px] text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 cursor-pointer"
          >
            <Edit2 className="w-3 h-3" />
            <span>{isEditingPrice ? 'Đóng chỉnh giá' : 'Điều chỉnh đơn giá'}</span>
          </button>
        </div>

        {/* Dynamic Price Editor */}
        {isEditingPrice && (
          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2 text-xs">
            <div className="font-bold text-amber-900 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
              <span>Điều chỉnh đơn giá theo Phụ lục Hợp đồng Mùa vụ:</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                  Đơn giá Grade A (đ/kg):
                </label>
                <input
                  type="number"
                  value={priceGradeA}
                  onChange={(e) => setPriceGradeA(Math.max(0, Number(e.target.value)))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold focus:ring-1 focus:ring-emerald-500 bg-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                  Đơn giá Grade B (đ/kg):
                </label>
                <input
                  type="number"
                  value={priceGradeB}
                  onChange={(e) => setPriceGradeB(Math.max(0, Number(e.target.value)))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold focus:ring-1 focus:ring-emerald-500 bg-white"
                />
              </div>
            </div>
            <button
              onClick={() => {
                setPriceGradeA(65000);
                setPriceGradeB(45000);
              }}
              className="text-[10.5px] text-slate-500 hover:text-slate-800 underline flex items-center gap-1 mt-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Khôi phục giá chuẩn (65.000 đ &amp; 45.000 đ)
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1">
          <DataFieldRow
            label="Đơn giá Grade A (Thượng hạng)"
            value={formatMoney(priceGradeA)}
            isMono
            highlight
          />
          <DataFieldRow
            label="Thành tiền Grade A"
            value={formatMoney(valueGradeA)}
            isMono
            highlight
          />
          <DataFieldRow
            label="Đơn giá Grade B (Tiêu chuẩn)"
            value={formatMoney(priceGradeB)}
            isMono
          />
          <DataFieldRow
            label="Thành tiền Grade B"
            value={formatMoney(valueGradeB)}
            isMono
          />
          <DataFieldRow
            label="Đơn giá Hàng loại (Reject)"
            value="0 ₫ (Trả về xã viên xử lý)"
            isMono
          />
          <DataFieldRow
            label="Tổng khối lượng thương phẩm"
            value={`${formatNumber(gradeAQty + gradeBQty)} kg`}
            isMono
          />
        </div>
      </div>

      {/* CARD 2: CƠ CHẾ CẤN TRỪ CÔNG NỢ VẬT TƯ */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <ArrowRightLeft className="w-4 h-4 text-blue-600" />
            Cấn trừ công nợ &amp; Quyết toán xã viên
          </span>
          <span className="text-xs font-bold text-slate-600">Điều 74 Luật HTX 2023</span>
        </h3>

        <div className="space-y-3 text-xs text-slate-600">
          <p className="leading-relaxed">
            Theo quy định của Điều lệ Hợp tác xã Nông nghiệp, giá trị sản phẩm thu hoạch từ thửa đất{' '}
            <strong className="text-slate-900">{harvest.plot_code}</strong> sẽ được tự động đưa vào danh sách đối soát quyết toán:
          </p>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
            <div className="flex justify-between font-medium">
              <span className="text-slate-500">1. Giá trị thu hoạch tạm tính:</span>
              <span className="font-mono font-bold text-slate-900">+{formatMoney(totalGrossValue)}</span>
            </div>

            <div className="flex justify-between font-medium">
              <span className="text-slate-500">2. Phí dịch vụ HTX (2.5% theo quy chế):</span>
              <span className="font-mono font-bold text-slate-700">-{formatMoney(serviceFee)}</span>
            </div>

            <div className="flex justify-between font-medium">
              <span className="text-slate-500">3. Cấn trừ nợ tạm ứng vật tư đầu vụ:</span>
              {calculatedDebtOffset > 0 ? (
                <span className="font-mono font-bold text-rose-700">
                  -{formatMoney(calculatedDebtOffset)} (Đang nợ: {formatMoney(totalOutstandingDebt)})
                </span>
              ) : (
                <span className="font-mono font-semibold text-emerald-700">
                  0 ₫ (Không có dư nợ)
                </span>
              )}
            </div>

            <div className="flex justify-between font-medium pt-2 border-t border-slate-200">
              <span className="text-slate-900 font-bold text-sm">4. Thực nhận của xã viên:</span>
              <span className="font-mono font-black text-emerald-700 text-sm">
                {formatMoney(netPayoutAmount)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* CONFIRMATION SETTLEMENT MODAL */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Xác nhận Lập Phiếu Chi Quyết Toán Thu Hoạch"
        size="lg"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 leading-relaxed">
            Hệ thống sẽ tự động tạo một <strong>Phiếu Chi</strong> trong Sổ quỹ Tài chính và cấn trừ các khoản nợ vật tư đầu vụ của xã viên <strong>{memberName}</strong>.
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Mã lệnh thu hoạch:</span>
              <span className="font-mono font-bold text-slate-900">{harvest.harvest_code}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Xã viên thụ hưởng:</span>
              <span className="font-bold text-slate-900">{memberName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Sản lượng thương phẩm:</span>
              <span className="font-mono font-bold">{formatNumber(gradeAQty + gradeBQty)} kg (A: {gradeAQty}kg, B: {gradeBQty}kg)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Tổng tiền hàng:</span>
              <span className="font-mono font-bold text-slate-900">{formatMoney(totalGrossValue)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Phí dịch vụ HTX (2.5%):</span>
              <span className="font-mono text-slate-700">-{formatMoney(serviceFee)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Khấu trừ nợ vật tư:</span>
              <span className="font-mono font-bold text-rose-700">-{formatMoney(calculatedDebtOffset)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-300">
              <span className="text-slate-900 font-extrabold text-sm">Thực thanh toán (Số tiền chi):</span>
              <span className="font-mono font-black text-emerald-800 text-base">
                {formatMoney(netPayoutAmount)}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Phương thức chi tiền:</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="BANK_TRANSFER"
                  checked={paymentMethod === 'BANK_TRANSFER'}
                  onChange={() => setPaymentMethod('BANK_TRANSFER')}
                  className="text-emerald-600 focus:ring-emerald-500"
                />
                <span>Chuyển khoản Ngân hàng</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="CASH"
                  checked={paymentMethod === 'CASH'}
                  onChange={() => setPaymentMethod('CASH')}
                  className="text-emerald-600 focus:ring-emerald-500"
                />
                <span>Tiền mặt tại thủ quỹ</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Ghi chú quyết toán (Tùy chọn):</label>
            <input
              type="text"
              placeholder="Ví dụ: Đã đối soát chất lượng KCS đạt yêu cầu..."
              value={settlementNote}
              onChange={(e) => setSettlementNote(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-emerald-500 bg-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              onClick={() => setIsModalOpen(false)}
              disabled={settlementMutation.isPending}
              className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              onClick={() => settlementMutation.mutate()}
              disabled={settlementMutation.isPending}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {settlementMutation.isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang xử lý kết chuyển...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Xác nhận lập Phiếu chi</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
