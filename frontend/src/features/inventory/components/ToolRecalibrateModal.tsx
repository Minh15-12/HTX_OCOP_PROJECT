import React, { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Award, Calendar, CheckCircle2, ShieldCheck, AlertCircle } from 'lucide-react';
import { MemberToolTracking } from '../../../types/inventory';
import { inventoryApi } from '../../../services/inventoryApi';
import { getVietnamDateString } from '@/utils/formatters';

interface ToolRecalibrateModalProps {
  isOpen: boolean;
  onClose: () => void;
  tool: MemberToolTracking | null;
  onSuccessToast?: (msg: string) => void;
}

export const ToolRecalibrateModal: React.FC<ToolRecalibrateModalProps> = ({
  isOpen,
  onClose,
  tool,
  onSuccessToast,
}) => {
  const queryClient = useQueryClient();

  const todayStr = getVietnamDateString();
  // Mặc định +6 tháng cho chu kỳ hiệu chuẩn KCS OCOP
  const defaultNextDate = () => {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    return getVietnamDateString(d);
  };

  const [lastCalibrationDate, setLastCalibrationDate] = useState(todayStr);
  const [nextCalibrationDate, setNextCalibrationDate] = useState(defaultNextDate());
  const [certificateNo, setCertificateNo] = useState('');
  const [measurementNote, setMeasurementNote] = useState('');

  useEffect(() => {
    if (tool) {
      setLastCalibrationDate(tool.last_calibration_date || todayStr);
      setNextCalibrationDate(tool.next_calibration_date || defaultNextDate());
      setCertificateNo(tool.calibration_certificate_url || '');
      setMeasurementNote('');
    }
  }, [tool]);

  const recalibrateMutation = useMutation({
    mutationFn: (payload: {
      action: string;
      last_calibration_date: string;
      next_calibration_date: string;
      calibration_certificate_url?: string;
      note?: string;
    }) => inventoryApi.updateToolStatus(tool!.id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['toolTrackings'] });
      onClose();
      if (onSuccessToast) {
        onSuccessToast('Cập nhật kết quả kiểm định & gia hạn hiệu chuẩn KCS OCOP thành công!');
      }
    },
  });

  if (!isOpen || !tool) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    recalibrateMutation.mutate({
      action: 'UPDATE_CALIBRATION',
      last_calibration_date: lastCalibrationDate,
      next_calibration_date: nextCalibrationDate,
      calibration_certificate_url: certificateNo,
      note: measurementNote || `Hiệu chuẩn định kỳ OCOP. Số giấy CN: ${certificateNo || 'Đo chuẩn đối chứng dung dịch mẫu'}`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-scale-in">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-amber-600 to-amber-700 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wide">
                Hiệu Chuẩn & Kiểm Định Thiết Bị Đo Lường KCS OCOP
              </h3>
              <p className="text-[11px] text-amber-100">
                Đáp ứng chỉ tiêu kiểm soát chất lượng OCOP 4 sao & VietGAP
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-amber-200 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Thông tin thiết bị */}
          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1">
            <div className="text-[11px] font-bold text-amber-900">
              Thiết bị: <span className="font-extrabold text-slate-950">{tool.material_name}</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600">
              <span>Mã serial: <strong className="font-mono text-slate-900">{tool.serial_number || 'N/A'}</strong></span>
              <span>Xã viên: <strong>{tool.member_name}</strong></span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Ngày hiệu chuẩn / kiểm định <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={lastCalibrationDate}
                  onChange={(e) => setLastCalibrationDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Hạn hiệu chuẩn tiếp theo <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={nextCalibrationDate}
                  onChange={(e) => setNextCalibrationDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
                  required
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Số tem / Số giấy chứng nhận kiểm định
            </label>
            <input
              type="text"
              value={certificateNo}
              onChange={(e) => setCertificateNo(e.target.value)}
              placeholder="VD: CN-KD-2026/089-TDC (Trung tâm Kỹ thuật Tiêu chuẩn Đo lường)"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-900"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Kết quả đo kiểm đối chứng / Ghi chú kỹ thuật
            </label>
            <textarea
              rows={2}
              value={measurementNote}
              onChange={(e) => setMeasurementNote(e.target.value)}
              placeholder="Hiệu chuẩn điểm Zero bằng nước cất; Dung dịch Brix chuẩn 10.0% đo thực tế 10.0%, sai số đạt chuẩn ±0.1%..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-950 text-[11px] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <strong className="block">Bảo toàn chuẩn OCOP 4 sao:</strong>
              Sau khi lưu, trạng thái hiệu chuẩn sẽ chuyển sang <strong className="text-emerald-800">Đạt Chuẩn (CALIBRATED)</strong>, hệ thống tự động đưa vào hồ sơ đánh giá năng lực kiểm soát chất lượng OCOP.
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={recalibrateMutation.isPending}
              className="px-4.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              {recalibrateMutation.isPending ? 'Đang lưu...' : 'Lưu Kết Quả Kiểm Định'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
