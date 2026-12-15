import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, AlertTriangle, RotateCcw, Ban, Save, Loader2, Camera, ZoomIn } from 'lucide-react';
import type { FarmingLog, FarmingLogItem } from '@/types/agriculture';
import {
  calculateSafeHarvestDate,
  correctAndResubmitFarmingLog,
  voidFarmingLog,
} from '@/services/farmingLogApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useToast } from '@/components/ui/ToastNotification';
import { FieldTankMixSection } from './FieldTankMixSection';
import { FieldPhotoLightbox } from './FieldPhotoLightbox';
import { compressImage } from '../../utils/imageCompressor';
import { useTankMixCompatibility } from '../../hooks/useTankMixCompatibility';
import { useAuthStore } from '@/stores/authStore';

interface CorrectRejectedLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: FarmingLog | null;
  onSuccess: () => void;
}

export const CorrectRejectedLogModal: React.FC<CorrectRejectedLogModalProps> = ({
  isOpen,
  onClose,
  log,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const { user } = useAuthStore();
  const isMemberRole = Array.isArray(user?.roles)
    ? user.roles.some((r: any) => (typeof r === 'string' ? r : r?.code) === 'HTX_MEMBER')
    : false;

  const [tab, setTab] = useState<'CORRECT' | 'VOID'>('CORRECT');
  const [activityDate, setActivityDate] = useState('');
  const [description, setDescription] = useState('');
  const [waterVolumeLiters, setWaterVolumeLiters] = useState('');
  const [tankMixItems, setTankMixItems] = useState<FarmingLogItem[]>([]);
  const [correctionReason, setCorrectionReason] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    data: warehouseMaterials = [],
    isLoading: loadingMaterials,
    isError: materialsError,
    refetch: refetchMaterials,
  } = useQuery({
    queryKey: ['materials', 'for-correct-log'],
    queryFn: () => inventoryApi.getMaterials(),
    enabled: isOpen,
  });

  useEffect(() => {
    if (log && isOpen) {
      setTab('CORRECT');
      setActivityDate(log.activity_date || '');
      setDescription(log.description || '');
      setWaterVolumeLiters(log.water_volume_liters ? String(log.water_volume_liters) : '');
      setCorrectionReason('');
      setVoidReason('');
      setPhotos(Array.isArray(log.attachment_reference) ? log.attachment_reference.filter(Boolean) : []);
      setLightboxIdx(null);
      setErrorMsg(null);
      setTankMixItems(
        log.items && log.items.length > 0
          ? log.items.map((it) => ({ ...it }))
          : log.activity_type === 'SPRAYING'
          ? [
              {
                material_id: log.material_id || '',
                material_name: log.material_name || '',
                item_type: 'PESTICIDE',
                active_ingredient: log.active_ingredient || '',
                resistance_group: log.resistance_group || '',
                quantity_applied: Number(log.quantity_applied) || 1,
                unit: log.unit || 'ml',
                phi_days: Number(log.phi_days) || 0,
                is_external_purchase: Boolean(log.is_external_purchase),
              },
            ]
          : []
      );
    }
  }, [log, isOpen]);

  const isSprayMode = log?.activity_type === 'SPRAYING' || tankMixItems.length > 0;
  const { compatResult, isCheckingCompat, catalogIngredients } = useTankMixCompatibility({
    enabled: Boolean(isOpen && log && isSprayMode && tab === 'CORRECT'),
    plotId: log?.plot_id,
    activityDate,
    activityType: log?.activity_type || 'SPRAYING',
    items: tankMixItems,
  });

  if (!isOpen || !log) return null;

  const maxPhiDays = tankMixItems.reduce(
    (max, it) => Math.max(max, Number(it.phi_days) || 0),
    Number(log.phi_days || 0)
  );
  const effectivePhi = Math.max(maxPhiDays, compatResult?.max_phi_days || 0);
  const safeHarvestDate = calculateSafeHarvestDate(activityDate, effectivePhi);

  const handleCorrectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (correctionReason.trim().length < 5) {
      setErrorMsg('Vui lòng nhập lý do chỉnh sửa & giải trình (tối thiểu 5 ký tự).');
      return;
    }

    try {
      setSubmitting(true);
      await correctAndResubmitFarmingLog(log.id, {
        activity_date: activityDate,
        description,
        water_volume_liters: waterVolumeLiters ? parseFloat(waterVolumeLiters) : undefined,
        phi_days: effectivePhi,
        items: isSprayMode ? tankMixItems : undefined,
        attachment_reference: photos.length > 0 ? photos : undefined,
        correction_reason: correctionReason.trim(),
      });
      showToast('Đã lưu phiên bản giải trình và gửi lại ban ICS kiểm tra!', 'success');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể lưu bản chỉnh sửa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (voidReason.trim().length < 5) {
      setErrorMsg('Vui lòng nhập lý do hủy bản ghi nhầm lẫn (tối thiểu 5 ký tự).');
      return;
    }
    try {
      setSubmitting(true);
      await voidFarmingLog(log.id, voidReason.trim());
      showToast('Đã đánh dấu hủy bản ghi (VOIDED) và bảo toàn chuỗi kiểm toán.', 'success');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể hủy bản ghi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black">Xử Lý Nhật Ký Sai Sót / Bị Từ Chối ICS</h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Thửa <span className="font-mono font-bold text-emerald-300">{log.plot_code}</span> &bull; Ngày {log.activity_date} &bull; Phiên bản sửa: {log.revision_count || 0}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-2 border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setTab('CORRECT')}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl border-b-2 flex items-center gap-1.5 cursor-pointer ${
              tab === 'CORRECT' ? 'border-emerald-600 text-emerald-800 bg-white' : 'border-transparent text-slate-500'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Sửa &amp; Giải trình gửi lại</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('VOID')}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl border-b-2 flex items-center gap-1.5 cursor-pointer ${
              tab === 'VOID' ? 'border-rose-600 text-rose-800 bg-white' : 'border-transparent text-slate-500'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            <span>Đánh dấu Hủy (Ghi nhầm / Trùng)</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {log.rejection_reason && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2">
              <div>
                <strong className="block text-[11px] uppercase text-rose-700">Lý do ICS từ chối:</strong>
                <p className="font-semibold mt-0.5 break-words whitespace-normal">{log.rejection_reason}</p>
              </div>
              <div className="pt-2 border-t border-rose-200/80 text-[11px] text-rose-900 flex flex-wrap gap-x-4 gap-y-1">
                <span><strong>Bước 1:</strong> Đọc kỹ lý do ở trên</span>
                <span><strong>Bước 2:</strong> Sửa số/ngày/thuốc hoặc chọn tab <em>Đánh dấu Hủy</em> nếu bấm trùng</span>
                <span><strong>Bước 3:</strong> Bấm chạm mẫu giải trình nhanh &amp; Gửi lại</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {tab === 'CORRECT' ? (
            <form onSubmit={handleCorrectSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Ngày thực hiện</label>
                  <input
                    type="date"
                    value={activityDate}
                    onChange={(e) => setActivityDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Ghi chú công việc</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {isSprayMode && (
                <FieldTankMixSection
                  tankMixItems={tankMixItems}
                  warehouseMaterials={warehouseMaterials}
                  materialsLoading={loadingMaterials}
                  materialsError={materialsError}
                  onRetryMaterials={() => void refetchMaterials()}
                  catalogIngredients={catalogIngredients}
                  maxPhiDays={effectivePhi}
                  safeHarvestDate={safeHarvestDate}
                  waterVolumeLiters={waterVolumeLiters}
                  onChangeWaterVolumeLiters={setWaterVolumeLiters}
                  compatibilityResult={compatResult}
                  isCheckingCompatibility={isCheckingCompat}
                  isMemberRole={isMemberRole}
                  onAddItem={() =>
                    setTankMixItems((prev) => [
                      ...prev,
                      {
                        material_id: '',
                        material_name: '',
                        item_type: 'PESTICIDE',
                        active_ingredient: '',
                        resistance_group: '',
                        quantity_applied: 100,
                        unit: 'ml',
                        phi_days: 0,
                      },
                    ])
                  }
                  onRemoveItem={(idx) => setTankMixItems((prev) => prev.filter((_, i) => i !== idx))}
                  onUpdateItem={(idx, field, val) =>
                    setTankMixItems((prev) => {
                      const next = [...prev];
                      next[idx] = { ...next[idx], [field]: val };
                      return next;
                    })
                  }
                />
              )}

              {/* Ảnh hiện trường: xem phóng to ảnh cũ hoặc chụp bổ sung/thay ảnh mới */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700 inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Ảnh hiện trường đính kèm ({photos.length})</span>
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-bold cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{isCompressingPhoto ? 'Đang xử lý ảnh...' : 'Chụp / Thêm ảnh mới'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={isCompressingPhoto}
                      onChange={async (ev) => {
                        const file = ev.target.files?.[0];
                        if (!file) return;
                        try {
                          setIsCompressingPhoto(true);
                          const compressed = await compressImage(file, 800, 800, 0.75);
                          setPhotos((prev) => [...prev, compressed]);
                        } catch {
                          showToast('Lỗi khi xử lý ảnh mới. Vui lòng thử lại!', 'error');
                        } finally {
                          setIsCompressingPhoto(false);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {photos.length > 0 ? (
                  <div className="flex gap-2 overflow-x-auto py-1">
                    {photos.map((src, idx) => (
                      <div
                        key={idx}
                        className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-300 hover:border-emerald-500 shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxIdx(idx)}
                          aria-label={`Phóng to ảnh phiếu sửa ${idx + 1}`}
                          className="w-full h-full block cursor-zoom-in relative"
                        >
                          <img src={src} alt={`Ảnh phiếu ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[9px] font-bold py-0.5 flex items-center justify-center gap-0.5">
                            <ZoomIn className="w-2.5 h-2.5" />
                            <span>Xem</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Xóa ảnh phiếu ${idx + 1}`}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center text-[10px] cursor-pointer"
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Chưa có ảnh đính kèm. Nếu kỹ sư báo ảnh mờ, hãy bấm &quot;Chụp / Thêm ảnh mới&quot;.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-black text-emerald-900 mb-1.5">
                  Lý do chỉnh sửa &amp; Giải trình gửi Ban Kỹ thuật ICS *
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[
                    'Ghi nhầm liều lượng / đơn vị, đã chỉnh đúng theo vỏ bao',
                    'Đã tách 2 thuốc thành 2 lần phun riêng biệt',
                    'Ghi nhầm ngày thực hiện, đã chỉnh đúng ngày phun',
                    'Đã bổ sung tên thuốc mua ngoài danh mục theo thực tế',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCorrectionReason(preset)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-bold transition cursor-pointer text-left"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Hoặc bấm chọn nhanh gợi ý phía trên rồi sửa lại theo thực tế..."
                  className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3 py-2 text-xs font-medium"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer">
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submitting || compatResult?.overall_severity === 'PROHIBITED'}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Lưu Phiên Bản Mới &amp; Gửi Lại ICS</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVoidSubmit} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 leading-relaxed">
                <strong>Nguyên tắc VietGAP &ldquo;Không tẩy xóa&rdquo;:</strong> Dòng nhật ký cũ vẫn giữ nguyên trong sổ lịch sử với trạng thái{' '}
                <strong className="text-rose-700">ĐÃ HỦY (VOIDED)</strong> để phục vụ thanh tra, không tính vào ngày cách ly PHI hoặc đối soát vật tư.
              </div>
              <div>
                <label className="block text-[11px] font-black text-rose-900 mb-1.5">
                  Lý do đánh dấu hủy bản ghi (bắt buộc) *
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[
                    'Bấm gửi trùng 2 lần liên tiếp lúc mất sóng 4G',
                    'Chọn nhầm thửa đất khác khi ghi chép',
                    'Không có đợt phun/chăm sóc này trong thực tế',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setVoidReason(preset)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 text-[11px] font-bold transition cursor-pointer text-left"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Hoặc bấm chọn nhanh gợi ý phía trên..."
                  className="w-full rounded-xl border border-rose-300 bg-rose-50/30 px-3 py-2 text-xs font-medium"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer">
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
                  <span>Xác Nhận Hủy Bản Ghi (VOIDED)</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <FieldPhotoLightbox
        photos={photos}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={(nextIdx) => setLightboxIdx(nextIdx)}
        onDeletePhoto={(idx) => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
        title="Ảnh hiện trường của nhật ký cần sửa"
      />
    </div>
  );
};
