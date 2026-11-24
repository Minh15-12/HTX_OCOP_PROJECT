import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, AlertTriangle, X, Loader2 } from 'lucide-react';
import type { Gs1LotItem } from '@/types/agriculture';
import { recallLot } from '@/services/lotApi';
import { useToast } from '@/components/ui/ToastNotification';

interface LotRecallModalProps {
  lot: Gs1LotItem | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const LotRecallModal: React.FC<LotRecallModalProps> = ({ lot, onClose, onSuccess }) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [recallReason, setRecallReason] = useState('');
  const [isRecalling, setIsRecalling] = useState(false);

  if (!lot) return null;

  const handleRecallSubmit = async () => {
    if (!recallReason.trim()) {
      showToast('Vui lòng nhập lý do thu hồi sản phẩm', 'error');
      return;
    }
    try {
      setIsRecalling(true);
      await recallLot(lot.id, recallReason.trim());
      showToast(`ĐÃ KÍCH HOẠT LỆNH THU HỒI KHẨN CẤP LÔ [${lot.lot_code}]`, 'success');
      setRecallReason('');
      queryClient.invalidateQueries({ queryKey: ['gs1-lots'] });
      queryClient.invalidateQueries({ queryKey: ['harvests'] });
      onSuccess?.();
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Kích hoạt thu hồi thất bại', 'error');
    } finally {
      setIsRecalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in text-[13px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isRecalling) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-rose-200 w-full max-w-lg p-6 space-y-4">
        <div className="flex items-center justify-between border-b pb-3 border-rose-100">
          <h3 className="font-black text-rose-800 text-sm flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
            Khóa Khẩn Cấp & Thu Hồi Lô Hàng (VietGAP Mục 4.10)
          </h3>
          <button
            type="button"
            disabled={isRecalling}
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-xl space-y-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-900 leading-relaxed font-medium">
              <strong>CẢNH BÁO QUAN TRỌNG:</strong> Khi kích hoạt lệnh thu hồi, lô hàng{' '}
              <span className="font-mono font-bold">{lot.lot_code}</span> và tất cả các lô con chia tách sẽ bị khóa lập tức theo chuẩn TCVN 12850:2019.
              Trang tra cứu công khai và tem nhãn GS1 sẽ hiển thị banner đỏ cảnh báo người tiêu dùng và đại lý phân phối.
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div>
            <span className="text-slate-500">Mã Lô:</span>{' '}
            <span className="font-mono font-bold text-slate-900">{lot.lot_code}</span>
          </div>
          <div>
            <span className="text-slate-500">Mã GTIN:</span>{' '}
            <span className="font-mono font-bold text-slate-900">{lot.gtin || 'Chưa gắn GTIN'}</span>
          </div>
          <div>
            <span className="text-slate-500">Mùa vụ:</span>{' '}
            <span className="font-semibold text-slate-800">{lot.season_name}</span>
          </div>
          <div>
            <span className="text-slate-500">Khối lượng tồn:</span>{' '}
            <span className="font-mono font-black text-rose-700">
              {(lot.remaining_quantity ?? lot.quantity).toLocaleString('vi-VN')} kg
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-slate-800">
            Lý do thu hồi / Nội dung thông báo kiểm định <span className="text-rose-600">*</span>:
          </label>
          <textarea
            rows={3}
            value={recallReason}
            onChange={(e) => setRecallReason(e.target.value)}
            placeholder="Ví dụ: Diễn tập thu hồi sản phẩm định kỳ VietGAP / Mẫu kiểm định lưu kho có dấu hiệu quá hạn / Vi phạm quy chuẩn..."
            className="w-full text-xs p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:border-rose-500 transition-colors"
            disabled={isRecalling}
          />
          <div className="text-[11px] text-slate-500 italic">
            * Lý do này sẽ được lưu vào biên bản kiểm toán SHA-256 và hiển thị trên cổng truy xuất công khai.
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={isRecalling}
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={isRecalling || !recallReason.trim()}
            onClick={handleRecallSubmit}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
          >
            {isRecalling ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang kích hoạt...</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4" />
                <span>Kích hoạt lệnh Thu hồi</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
