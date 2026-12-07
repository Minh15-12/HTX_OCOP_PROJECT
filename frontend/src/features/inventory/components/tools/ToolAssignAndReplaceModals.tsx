import React from 'react';
import { Wrench, RefreshCw, ShieldCheck, X, Award } from 'lucide-react';
import { MemberToolTracking, Material } from '../../../../types/inventory';
import type { ToolAssignFormState } from './useMemberToolTracking';

interface ToolAssignAndReplaceModalsProps {
  isAssignModalOpen: boolean;
  onCloseAssignModal: () => void;
  assignForm: ToolAssignFormState;
  onChangeAssignForm: (next: ToolAssignFormState) => void;
  onSubmitAssign: () => void;
  isAssignPending: boolean;
  members: any[];
  durableMaterials: Material[];
  replaceTarget: MemberToolTracking | null;
  onCloseReplaceModal: () => void;
  replaceNote: string;
  onChangeReplaceNote: (note: string) => void;
  onConfirmReplace: () => void;
  isStatusPending: boolean;
}

export const ToolAssignAndReplaceModals: React.FC<ToolAssignAndReplaceModalsProps> = ({
  isAssignModalOpen,
  onCloseAssignModal,
  assignForm,
  onChangeAssignForm,
  onSubmitAssign,
  isAssignPending,
  members,
  durableMaterials,
  replaceTarget,
  onCloseReplaceModal,
  replaceNote,
  onChangeReplaceNote,
  onConfirmReplace,
  isStatusPending,
}) => {
  return (
    <>
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-scale-in">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Wrench className="w-5 h-5 text-emerald-800" />
                <h3 className="text-sm font-extrabold text-slate-900 uppercase">
                  Cấp Phát Nông Cụ Định Danh Cho Xã Viên (TK 005)
                </h3>
              </div>
              <button
                onClick={onCloseAssignModal}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSubmitAssign();
              }}
              className="p-6 space-y-3.5 text-xs max-h-[80vh] overflow-y-auto"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Chọn Xã Viên Nhận Nông Cụ <span className="text-rose-500">*</span>
                </label>
                <select
                  value={assignForm.member_id}
                  onChange={(e) => onChangeAssignForm({ ...assignForm, member_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 font-medium"
                  required
                >
                  <option value="">-- Chọn xã viên trong HTX --</option>
                  {members.map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.member_code || m.phone || 'Xã viên'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Chọn Nông Cụ Lâu Bền <span className="text-rose-500">*</span>
                </label>
                <select
                  value={assignForm.material_id}
                  onChange={(e) => onChangeAssignForm({ ...assignForm, material_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 font-medium"
                  required
                >
                  <option value="">-- Chọn công cụ dụng cụ lâu bền --</option>
                  {durableMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Số Serial / Định Danh Nông Cụ</label>
                  <input
                    type="text"
                    value={assignForm.serial_number}
                    onChange={(e) => onChangeAssignForm({ ...assignForm, serial_number: e.target.value })}
                    placeholder="VD: AT-BRIX-2026-001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Ngày Cấp Phát <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={assignForm.assigned_date}
                    onChange={(e) => onChangeAssignForm({ ...assignForm, assigned_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Loại Thiết Bị Đo / CCDC</label>
                  <select
                    value={assignForm.device_type}
                    onChange={(e) => {
                      const val = e.target.value;
                      let nextDate = '';
                      if (val) {
                        const d = new Date();
                        d.setMonth(d.getMonth() + 6);
                        nextDate = d.toISOString().slice(0, 10);
                      }
                      onChangeAssignForm({
                        ...assignForm,
                        device_type: val,
                        next_calibration_date: nextDate,
                      });
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium"
                  >
                    <option value="">Nông cụ thường (Kéo tỉa, cuốc xẻng)</option>
                    <option value="BRIX_METER">Máy đo độ ngọt Brix (KCS OCOP)</option>
                    <option value="PH_EC_METER">Bút đo pH / EC dinh dưỡng</option>
                    <option value="SCALE">Cân điện tử kiểm định KCS</option>
                    <option value="SPRAYER">Bình phun thuốc điện tử</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hãng Sản Xuất / Model</label>
                  <input
                    type="text"
                    value={assignForm.brand}
                    onChange={(e) => onChangeAssignForm({ ...assignForm, brand: e.target.value })}
                    placeholder="VD: Atago PAL-1, Bluelab..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              {assignForm.device_type && (
                <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2">
                  <div className="font-bold text-amber-900 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-600" />
                    <span>Lập Lịch Hiệu Chuẩn KCS OCOP (Định kỳ 6 tháng)</span>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Hạn hiệu chuẩn tiếp theo <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={assignForm.next_calibration_date}
                      onChange={(e) => onChangeAssignForm({ ...assignForm, next_calibration_date: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl font-mono text-slate-900"
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ghi chú điều kiện sử dụng</label>
                <textarea
                  rows={2}
                  value={assignForm.note}
                  onChange={(e) => onChangeAssignForm({ ...assignForm, note: e.target.value })}
                  placeholder="Giao kèm phụ kiện dung dịch chuẩn, bao da bảo vệ..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onCloseAssignModal}
                  className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isAssignPending}
                  className="px-4.5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white font-bold rounded-xl shadow-xs"
                >
                  {isAssignPending ? 'Đang cấp phát...' : 'Lưu cấp phát'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {replaceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-scale-in">
            <div className="p-4 bg-blue-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-blue-300" />
                <h3 className="font-extrabold text-sm uppercase">Cơ Chế Đổi Mới 1:1 (Thu Hồi Xác Hỏng)</h3>
              </div>
              <button onClick={onCloseReplaceModal} className="text-blue-200 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Bạn đang thực hiện đổi mới 1:1 cho nông cụ{' '}
                <strong className="text-slate-950">{replaceTarget.material_name}</strong> (Mã:{' '}
                <span className="font-mono">{replaceTarget.serial_number}</span>) đang giao cho xã viên{' '}
                <strong>{replaceTarget.member_name}</strong>.
              </p>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] space-y-1">
                <div className="font-bold flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-amber-700" /> Quy định Đổi trả 1:1 của HTX:
                </div>
                <p>
                  Xã viên phải nộp lại xác nông cụ cũ hỏng (gãy lò xo, mẻ lưỡi sau thời gian hao mòn) về kho để thủ kho đối chứng trước khi xuất nông cụ mới từ kho.
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Lý do hỏng / Ghi chú thu hồi xác cũ:</label>
                <textarea
                  rows={2}
                  value={replaceNote}
                  onChange={(e) => onChangeReplaceNote(e.target.value)}
                  placeholder="Gãy lò xo trợ lực do hao mòn tự nhiên, đã thu hồi xác cũ..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseReplaceModal}
                  className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isStatusPending}
                  onClick={onConfirmReplace}
                  className="px-4.5 py-2 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl shadow-xs"
                >
                  {isStatusPending ? 'Đang xử lý...' : 'Xác nhận Đổi 1:1'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
