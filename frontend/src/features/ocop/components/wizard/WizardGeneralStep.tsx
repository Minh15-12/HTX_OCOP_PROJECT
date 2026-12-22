import React from 'react';
import {
  FileText,
  Building2,
  ChevronRight,
  Phone,
  Mail,
  MapPin,
  Users,
  Calendar,
  ShieldCheck,
  UserCheck,
  Briefcase,
  Award,
} from 'lucide-react';
import { WizardFormData } from './wizardTypes';

interface PublishedCriteriaVersionOption {
  id: string;
  version_code: string;
  name: string;
  effective_from?: string | null;
}

interface WizardGeneralStepProps {
  formData: WizardFormData;
  setFormData: React.Dispatch<React.SetStateAction<WizardFormData>>;
  publishedVersions?: PublishedCriteriaVersionOption[];
  isLoadingVersions?: boolean;
  onNext: () => void;
}

export const WizardGeneralStep: React.FC<WizardGeneralStepProps> = ({
  formData,
  setFormData,
  publishedVersions = [],
  isLoadingVersions = false,
  onNext,
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in">
      {/* Header Bước 1 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-3 gap-2">
        <div>
          <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600" /> 1. Thông tin chung &amp; Hồ sơ chủ thể HTX
          </h3>
          <p className="text-[11.5px] text-slate-500 mt-0.5">
            Kê khai đầy đủ thông tin pháp lý theo Biểu số 01 (Phiếu đăng ký) &amp; Biểu số 02 (Phần I — Thông tin chung) — QĐ 148/QĐ-TTg.
          </p>
        </div>
        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 self-start sm:self-auto">
          Chuẩn QĐ 148/QĐ-TTg • Biểu số 01 &amp; 02
        </span>
      </div>

      {/* ================= KHỐI 1.1: THÔNG TIN HỒ SƠ & ĐỢT ĐÁNH GIÁ ================= */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
          1.1 Thông tin hồ sơ &amp; Đợt đánh giá
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs font-medium">
          <div>
            <label className="block text-slate-700 font-bold mb-1">Mã hồ sơ *</label>
            <input
              type="text"
              value={formData.dossierCode}
              onChange={(e) => setFormData({ ...formData, dossierCode: e.target.value })}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-slate-700 font-bold mb-1">Năm đánh giá *</label>
            <input
              type="text"
              value={formData.evalYear}
              onChange={(e) => setFormData({ ...formData, evalYear: e.target.value })}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-slate-700 font-bold mb-1">Đợt đánh giá</label>
            <input
              type="text"
              value={formData.evalBatch}
              onChange={(e) => setFormData({ ...formData, evalBatch: e.target.value })}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-slate-700 font-bold mb-1">Cấp đánh giá mục tiêu *</label>
            <select
              value={formData.evalLevel}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  evalLevel: e.target.value,
                  targetStar: e.target.value === 'Trung ương' ? '5' : (formData.targetStar === '5' ? '4' : formData.targetStar || '4'),
                })
              }
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-emerald-900 font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            >
              <option value="Cấp tỉnh">Cấp tỉnh (Đánh giá &amp; Công nhận 3–4 sao | QĐ 1489/QĐ-TTg)</option>
              <option value="Trung ương">Trung ương (Bộ NN&amp;MT — Công nhận 5 sao Quốc gia)</option>
            </select>
          </div>
          <div className="sm:col-span-2 md:col-span-4">
            <label className="block text-slate-700 font-bold mb-1">
              Phiên bản Bộ tiêu chí OCOP áp dụng (chỉ hiển thị bản đã phát hành PUBLISHED) *
            </label>
            {isLoadingVersions ? (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-500">
                Đang tải danh sách phiên bản bộ tiêu chí…
              </div>
            ) : publishedVersions.length === 0 ? (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 font-bold">
                Chưa có phiên bản bộ tiêu chí nào ở trạng thái phát hành (PUBLISHED). Vui lòng phát hành một bộ tiêu chí trước khi tạo hồ sơ mới.
              </div>
            ) : (
              <select
                value={formData.criteriaVersionId || publishedVersions[0]?.id || ''}
                onChange={(e) => setFormData({ ...formData, criteriaVersionId: e.target.value })}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-emerald-900 font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                {publishedVersions.map((ver) => (
                  <option key={ver.id} value={ver.id}>
                    {ver.version_code} — {ver.name}
                    {ver.effective_from ? ` (Hiệu lực từ ${ver.effective_from})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* ================= KHỐI 1.2: THÔNG TIN PHÁP LÝ & LIÊN LẠC CHỦ THỂ HTX ================= */}
      <div className="space-y-3 pt-3 border-t">
        <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-blue-600"></span>
          1.2 Thông tin pháp lý &amp; Địa chỉ liên lạc chủ thể (Biểu số 02 — Phần I)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-medium">
          <div className="md:col-span-2">
            <label className="block text-slate-700 font-bold mb-1">
              Tên Hợp tác xã (Chủ thể đăng ký) *
            </label>
            <input
              type="text"
              value={formData.subjectName}
              onChange={(e) => setFormData({ ...formData, subjectName: e.target.value })}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-black text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">
              Mã số HTX / Mã số thuế * <span className="text-[10px] text-slate-400 font-normal">(Mục 6 Biểu 02)</span>
            </label>
            <input
              type="text"
              value={formData.subjectCode}
              onChange={(e) => setFormData({ ...formData, subjectCode: e.target.value })}
              placeholder="Ví dụ: 5801234567"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">
              Loại hình tổ chức * <span className="text-[10px] text-slate-400 font-normal">(Mục 2 Biểu 02)</span>
            </label>
            <select
              value={formData.subjectType}
              onChange={(e) => setFormData({ ...formData, subjectType: e.target.value })}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            >
              <option value="Hợp tác xã">Hợp tác xã (Luật HTX 2023)</option>
              <option value="Liên hiệp Hợp tác xã">Liên hiệp Hợp tác xã</option>
              <option value="Tổ hợp tác">Tổ hợp tác (THT)</option>
              <option value="Doanh nghiệp nhỏ và vừa">Doanh nghiệp nhỏ và vừa</option>
              <option value="Hộ kinh doanh">Hộ kinh doanh</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              Ngày thành lập / Cấp ĐKKD
            </label>
            <input
              type="text"
              value={formData.establishedDate}
              onChange={(e) => setFormData({ ...formData, establishedDate: e.target.value })}
              placeholder="2020-03-15"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-blue-600" />
              Điện thoại liên hệ HTX *
            </label>
            <input
              type="text"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              placeholder="02633.845.678"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-rose-600" />
              Địa chỉ trụ sở chính HTX * <span className="text-[10px] text-slate-400 font-normal">(ghi rõ Thôn, Xã, Huyện, Tỉnh)</span>
            </label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Ví dụ: Thôn 1, Xã Đạ Sar, Huyện Lạc Dương, Tỉnh Lâm Đồng"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Mail className="w-3.5 h-3.5 text-amber-600" />
              Email chính thức của HTX
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="contact@htxtantien.vn"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* ================= KHỐI 1.3: NGƯỜI ĐẠI DIỆN PHÁP LUẬT & CÁN BỘ ĐẦU MỐI LẬP HỒ SƠ ================= */}
      <div className="space-y-3 pt-3 border-t">
        <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
          1.3 Người đại diện pháp luật &amp; Cán bộ phụ trách hồ sơ (Biểu số 01 &amp; 02)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-medium">
          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              Họ tên Người đại diện hợp pháp *
            </label>
            <input
              type="text"
              value={formData.repName}
              onChange={(e) => setFormData({ ...formData, repName: e.target.value })}
              placeholder="Nguyễn Văn Phú"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Chức vụ người đại diện</label>
            <input
              type="text"
              value={formData.repRole}
              onChange={(e) => setFormData({ ...formData, repRole: e.target.value })}
              placeholder="Chủ tịch HĐQT kiêm Giám đốc"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-blue-600" />
              SĐT di động người đại diện *
            </label>
            <input
              type="text"
              value={formData.repPhone}
              onChange={(e) => setFormData({ ...formData, repPhone: e.target.value })}
              placeholder="0912.345.678"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
              Cán bộ đầu mối lập hồ sơ OCOP *
            </label>
            <input
              type="text"
              value={formData.creatorName}
              onChange={(e) => setFormData({ ...formData, creatorName: e.target.value })}
              placeholder="Ví dụ: Lê Thị Hoa"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Chức danh / Bộ phận</label>
            <input
              type="text"
              value={formData.creatorRole}
              onChange={(e) => setFormData({ ...formData, creatorRole: e.target.value })}
              placeholder="Cán bộ kỹ thuật &amp; OCOP"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-indigo-600" />
              SĐT trực tiếp cán bộ phụ trách
            </label>
            <input
              type="text"
              value={formData.creatorPhone || ''}
              onChange={(e) => setFormData({ ...formData, creatorPhone: e.target.value })}
              placeholder="0987.654.321"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* ================= KHỐI 1.4: QUY MÔ THÀNH VIÊN & LAO ĐỘNG (TIÊU CHÍ A.2) ================= */}
      <div className="space-y-3 pt-3 border-t">
        <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-purple-600"></span>
          1.4 Quy mô thành viên &amp; Lao động địa phương (Căn cứ tiêu chí A.2)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-medium">
          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-purple-600" />
              Tổng số thành viên / xã viên HTX
            </label>
            <input
              type="text"
              value={formData.memberCount}
              onChange={(e) => setFormData({ ...formData, memberCount: e.target.value })}
              placeholder="Ví dụ: 165 thành viên"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-purple-600" />
              Số lao động thường xuyên tại HTX
            </label>
            <input
              type="text"
              value={formData.laborCount}
              onChange={(e) => setFormData({ ...formData, laborCount: e.target.value })}
              placeholder="Ví dụ: 31 lao động"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold text-emerald-900"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">
              Ghi chú hoạt động sản xuất kinh doanh
            </label>
            <input
              type="text"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Ví dụ: Canh tác nông sản VietGAP theo chuỗi giá trị"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* Nút Tiếp tục */}
      <div className="flex justify-end pt-4 border-t">
        <button
          type="button"
          onClick={onNext}
          className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer active:scale-98 transition-all"
        >
          Tiếp tục Bước 2: Sản phẩm OCOP <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
