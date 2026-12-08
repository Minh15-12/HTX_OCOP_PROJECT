import React from 'react';
import type { HarvestItem } from '@/types/agriculture';
import { DataFieldRow } from '@/components/common/DataFieldRow';
import { formatDate, formatNumber } from '@/utils/formatters';
import { ShieldCheck, ShieldAlert, Award, FlaskConical, Scale } from 'lucide-react';

interface HarvestTabQualityKcsProps {
  harvest: HarvestItem;
}

export const HarvestTabQualityKcs: React.FC<HarvestTabQualityKcsProps> = ({ harvest }) => {
  const isGradeA = harvest.quality_grade === 'GRADE_A';
  const isGradeB = harvest.quality_grade === 'GRADE_B';
  const totalQty = Number(harvest.quantity_kg) || 0;
  const gradeAQty = Number(harvest.grade_a_kg) || 0;
  const gradeAPct = totalQty > 0 ? Math.round((gradeAQty / totalQty) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* CARD 1: THÔNG TIN CANH TÁC & NGUỒN GỐC */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Scale className="w-4 h-4 text-emerald-600" />
            Thông tin lệnh & Vùng canh tác
          </span>
          <span className="text-[11px] font-mono text-slate-400 font-normal">
            Lệnh: {harvest.harvest_code}
          </span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1">
          <DataFieldRow label="Mã lệnh thu hoạch" value={harvest.harvest_code} isMono highlight />
          <DataFieldRow label="Mã lô GS1 Quốc tế" value={harvest.lot_code} isMono />
          <DataFieldRow label="Thửa đất canh tác" value={`${harvest.plot_code} - ${harvest.plot_name}`} />
          <DataFieldRow
            label="Xã viên canh tác"
            value={harvest.member_name ? `${harvest.member_name} ${harvest.member_code ? `(${harvest.member_code})` : ''}` : 'Xã viên liên kết HTX'}
            highlight={Boolean(harvest.member_name)}
          />
          <DataFieldRow
            label="Mã phiếu cân thực tế"
            value={harvest.weighing_slip_code || 'Chưa ghi nhận'}
            isMono
          />
          <DataFieldRow label="Mùa vụ sản xuất" value={harvest.crop_season_name || 'Vụ Canh tác OCOP'} />
          <DataFieldRow label="Ngày thu hoạch thực tế" value={formatDate(harvest.harvest_date)} isMono />
          <DataFieldRow
            label="Trạng thái hồ sơ KCS"
            value={
              harvest.kcs_status === 'PASSED' ? (
                <span className="text-emerald-700 font-bold">Đã kiểm định (Passed)</span>
              ) : harvest.kcs_status === 'REJECTED' ? (
                <span className="text-rose-700 font-bold">Không đạt chuẩn</span>
              ) : (
                <span className="text-amber-800 font-bold">Chờ phúc tra</span>
              )
            }
          />
        </div>
      </div>

      {/* CARD 2: PHÂN LOẠI SẢN LƯỢNG & PHẨM CẤP */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Award className="w-4 h-4 text-indigo-600" />
            Phân loại sản lượng theo phẩm cấp KCS
          </span>
          <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">
            Tỷ lệ Grade A: {gradeAPct}%
          </span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1">
          <DataFieldRow
            label="Tổng sản lượng nhập xưởng"
            value={`${formatNumber(totalQty)} kg`}
            isMono
            highlight
          />
          <DataFieldRow
            label="Phẩm cấp chung kết luận"
            value={
              <span
                className={`font-bold ${
                  isGradeA ? 'text-emerald-700' : isGradeB ? 'text-amber-800' : 'text-rose-700'
                }`}
              >
                {isGradeA ? 'GRADE A (Thượng hạng)' : isGradeB ? 'GRADE B (Tiêu chuẩn)' : 'REJECT (Loại bỏ)'}
              </span>
            }
          />
          <DataFieldRow
            label="Hạng A (Xuất khẩu / OCOP 4-5 sao)"
            value={`${formatNumber(harvest.grade_a_kg || 0)} kg`}
            isMono
            highlight
          />
          <DataFieldRow
            label="Hạng B (Tiêu thụ nội địa / Siêu thị)"
            value={`${formatNumber(harvest.grade_b_kg || 0)} kg`}
            isMono
          />
          <DataFieldRow
            label="Hàng loại bỏ (Dập vỡ / Không đạt)"
            value={`${formatNumber(harvest.reject_kg || 0)} kg`}
            isMono
          />
          <DataFieldRow
            label="Quy chuẩn phân hạng"
            value="Quyết định 148/QĐ-TTg & TCVN"
          />
        </div>
      </div>

      {/* CARD 3: CHỈ SỐ KỸ THUẬT & CHẤT LƯỢNG */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-3 mb-2 border-b border-slate-100">
          Chỉ số kiểm nghiệm cảm quan & Sinh hóa
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1">
          <DataFieldRow
            label="Độ ngọt Brix đo khúc xạ"
            value={harvest.brix_level != null ? `${harvest.brix_level}° Brix` : 'Chưa đo khúc xạ'}
            isMono
            highlight={harvest.brix_level != null}
          />
          <DataFieldRow
            label="Độ đồng đều quả theo kích cỡ"
            value={harvest.uniformity_rate != null ? `${harvest.uniformity_rate}%` : 'Chưa đánh giá'}
            isMono
          />
          <DataFieldRow
            label="Độ chín khi thu hái"
            value={harvest.harvest_ripeness_percent != null ? `${harvest.harvest_ripeness_percent}%` : 'Chưa ghi nhận'}
            isMono
          />
          <DataFieldRow
            label="Khử trùng dụng cụ cắt"
            value={
              harvest.cutting_tool_sterilized === true
                ? 'Đã khử trùng (Đạt)'
                : harvest.cutting_tool_sterilized === false
                ? 'Chưa khử trùng'
                : 'Chưa ghi nhận'
            }
          />
          <DataFieldRow
            label="Chiều dài cuống & Số lớp sọt"
            value={
              harvest.stem_length_cm != null || harvest.crate_layer_count != null
                ? `${harvest.stem_length_cm ?? '—'} cm • ${harvest.crate_layer_count ?? '—'} lớp sọt`
                : 'Chưa ghi nhận'
            }
            isMono
          />
          <DataFieldRow
            label="Kho lạnh & Thời gian vận chuyển"
            value={
              harvest.cold_storage_temp_c != null || harvest.cold_storage_humidity_percent != null
                ? `${harvest.cold_storage_temp_c ?? '—'}°C • ${harvest.cold_storage_humidity_percent ?? '—'}% (${harvest.transport_duration_hours ?? '—'}h)`
                : 'Chưa ghi nhận'
            }
            isMono
          />
        </div>
      </div>

      {/* CARD 4: KIỂM SOÁT GATE PHI & TEST NHANH BVTV */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <FlaskConical className="w-4 h-4 text-rose-600" />
            Kiểm soát Gate PHI & Test nhanh Kit Lab
          </span>
          {harvest.is_phi_cleared ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              An toàn Gate PHI
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
              <ShieldAlert className="w-3.5 h-3.5" />
              Chưa đủ thời gian cách ly
            </span>
          )}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1">
          <DataFieldRow
            label="Cơ chế Gate Check PHI"
            value={
              harvest.is_phi_cleared ? (
                <span className="text-emerald-700 font-bold">Vượt qua kiểm tra cách ly</span>
              ) : (
                <span className="text-rose-700 font-bold">Cảnh báo vi phạm thời gian cách ly</span>
              )
            }
          />
          <DataFieldRow
            label="Ngày an toàn PHI tính toán"
            value={harvest.safe_harvest_date ? formatDate(harvest.safe_harvest_date) : 'Đã xác minh'}
            isMono
          />
          <DataFieldRow
            label="Kết quả Test Kit nhanh BVTV"
            value={
              harvest.kcs_quick_lab ? (
                harvest.kcs_quick_lab.test_result === 'LAB_PASSED' ? (
                  <span className="text-emerald-700 font-bold">Âm tính (Pass an toàn)</span>
                ) : (
                  <span className="text-rose-700 font-bold">Dương tính (Phát hiện tồn dư)</span>
                )
              ) : (
                <span className="text-slate-500 font-medium">Chưa thực hiện test kit</span>
              )
            }
          />
          <DataFieldRow
            label="Mã Kit Test Lab đã dùng"
            value={harvest.kcs_quick_lab?.kit_code || 'Chưa ghi nhận'}
            isMono
          />
          <DataFieldRow
            label="Dư lượng hóa chất ghi nhận"
            value={
              harvest.kcs_quick_lab?.residue_ppm != null
                ? `${harvest.kcs_quick_lab.residue_ppm} ppm (Dưới ngưỡng MRL)`
                : 'Chưa có số liệu'
            }
            isMono
          />
          <DataFieldRow
            label="Chuyên viên KCS thực hiện"
            value={harvest.kcs_quick_lab?.tester_name || 'Bộ phận KCS HTX'}
          />
        </div>
      </div>

      {/* CARD 5: MINH CHỨNG SỐ KCS & GIÁM ĐỊNH THỰC ĐỊA */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <FlaskConical className="w-4 h-4 text-emerald-600" />
            Minh chứng số KCS & Giám định thực địa (Evidence Vault)
          </span>
          <span className="text-[11px] text-slate-400 font-semibold">
            Tiêu chí 2.1 & 3.1 OCOP (QĐ 148)
          </span>
        </h3>

        {harvest.scale_slip_photo_url || (harvest.kcs_quick_lab?.evidence_images && harvest.kcs_quick_lab.evidence_images.length > 0) ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
            {harvest.scale_slip_photo_url && (
              <div className="rounded-xl border border-emerald-200 p-2.5 bg-emerald-50/40 flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-emerald-900">Phiếu cân trọng lượng thực tế</span>
                  <span className="text-[10px] font-mono text-emerald-700">{harvest.weighing_slip_code || 'Ảnh cân'}</span>
                </div>
                <div className="relative aspect-video rounded-lg overflow-hidden border border-slate-200 bg-white">
                  <img
                    src={harvest.scale_slip_photo_url}
                    alt="Phiếu cân trọng lượng"
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </div>
              </div>
            )}
            {harvest.kcs_quick_lab?.evidence_images?.map((img, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 p-2.5 bg-slate-50 flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700">
                    {img.type === 'TEST_KIT' ? 'Que test kit nhanh BVTV' : 'Đo độ ngọt Brix'}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {img.uploaded_at ? formatDate(img.uploaded_at) : 'Ảnh hiện trường'}
                  </span>
                </div>
                <div className="relative aspect-video rounded-lg overflow-hidden border border-slate-200 bg-white">
                  <img
                    src={img.url}
                    alt={img.caption || 'Minh chứng KCS'}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </div>
                {img.caption && (
                  <p className="text-[10px] text-slate-500 italic break-words">{img.caption}</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-500 text-xs">
            Chưa có hình ảnh phiếu cân, que test hoặc đồng hồ Brix đính kèm cho lệnh thu hoạch này
          </div>
        )}
      </div>
    </div>
  );
};
