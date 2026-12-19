import React, { useState } from 'react';
import { 
  Sparkles, 
  FileCheck, 
  Boxes, 
  ShieldCheck, 
  Users, 
  ArrowRight,
  Database,
  MapPin,
  Loader2
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/services/apiClient';
import { ALL_INDICATORS } from '../data/ocopQd148Data';

interface AutoExtractInternalEvidenceTabProps {
  onAttachEvidence: (evidence: {
    indicatorCode: string;
    title: string;
    sourceType: string;
    sourceRef: string;
    summary: string;
    productionUnitId?: string;
    cropSeasonId?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
  /** Danh sách chỉ tiêu động theo phiên bản tiêu chí của hồ sơ; rơi về danh sách tĩnh khi không có. */
  indicatorOptions?: Array<{ code: string; name?: string; criterionName?: string }>;
}

export const AutoExtractInternalEvidenceTab: React.FC<AutoExtractInternalEvidenceTabProps> = ({
  onAttachEvidence,
  onCancel,
  isSubmitting = false,
  indicatorOptions,
}) => {
  const indicatorList = indicatorOptions && indicatorOptions.length > 0 ? indicatorOptions : ALL_INDICATORS;
  const [selectedSource, setSelectedSource] = useState<
    'FARM_PLOT' | 'LOCAL_LABOR' | 'MEMBER_CHAIN' | 'PHI_JOURNAL' | 'CAPITAL_EQUITY' | 'ALL'
  >('FARM_PLOT');

  const [targetIndicator, setTargetIndicator] = useState<string>('TC-A.1.1');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [cropSeasonId, setCropSeasonId] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [customTitle, setCustomTitle] = useState<string>(
    'Báo cáo số hóa vùng trồng & Bản đồ danh mục thửa đất (Mẫu 01-PUC)'
  );

  // Fetch genuine production units from database
  const { data: productionUnits = [], isLoading: loadingUnits } = useQuery({
    queryKey: ['production-units-for-extract'],
    queryFn: async () => {
      try {
        const res: any = await apiClient.get('/production-units');
        return res.data?.data || res.data || [];
      } catch (err) {
        console.warn('Cannot fetch production units for auto extract:', err);
        return [];
      }
    },
  });

  // Fetch crop seasons for temporal scope filtering (past vs current seasons)
  const { data: cropSeasons = [], isLoading: loadingSeasons } = useQuery({
    queryKey: ['crop-seasons-for-extract'],
    queryFn: async () => {
      try {
        const res: any = await apiClient.get('/crop-seasons');
        return res.data?.data || res.data || [];
      } catch (err) {
        console.warn('Cannot fetch crop seasons for auto extract:', err);
        return [];
      }
    },
  });

  const handleSeasonChange = (seasonId: string) => {
    setCropSeasonId(seasonId);
    if (!seasonId) return;
    const found = (cropSeasons as any[]).find((s) => s.id === seasonId);
    if (found) {
      setDateFrom(found.start_date ? String(found.start_date).slice(0, 10) : '');
      const endRaw = found.actual_end_date || found.expected_end_date;
      setDateTo(endRaw ? String(endRaw).slice(0, 10) : '');
    }
  };

  const handleSourceChange = (src: 'FARM_PLOT' | 'LOCAL_LABOR' | 'MEMBER_CHAIN' | 'PHI_JOURNAL' | 'CAPITAL_EQUITY' | 'ALL') => {
    setSelectedSource(src);
    if (src === 'FARM_PLOT') {
      setTargetIndicator('TC-A.1.1');
      if (selectedUnitId) {
        const found = (productionUnits as any[]).find((u) => u.id === selectedUnitId);
        if (found) {
          setCustomTitle(`Báo cáo số hóa vùng trồng ${found.name} (${found.unit_code}) - ${found.area} ha & thửa đất (Mẫu 01-PUC)`);
          return;
        }
      }
      setCustomTitle('Báo cáo số hóa vùng trồng & Bản đồ danh mục thửa đất (Mẫu 01-PUC)');
    } else if (src === 'LOCAL_LABOR') {
      setTargetIndicator('TC-A.2.1');
      setCustomTitle('Báo cáo số hóa sử dụng lao động địa phương & danh bạ xã viên toàn HTX');
    } else if (src === 'MEMBER_CHAIN') {
      setTargetIndicator('TC-A.3.1');
      if (selectedUnitId) {
        const found = (productionUnits as any[]).find((u) => u.id === selectedUnitId);
        if (found) {
          setCustomTitle(`Danh bạ hộ nông dân liên kết chuỗi giá trị & cam kết bao tiêu ${found.name} (${found.unit_code})`);
          return;
        }
      }
      setCustomTitle('Danh bạ hộ nông dân liên kết chuỗi giá trị & cam kết bao tiêu sản phẩm');
    } else if (src === 'PHI_JOURNAL') {
      setTargetIndicator('TC-C.2.2');
      setCustomTitle('Sổ nhật ký canh tác điện tử VietGAP & Báo cáo kiểm soát cách ly PHI');
    } else if (src === 'CAPITAL_EQUITY') {
      setTargetIndicator('TC-A.2.1');
      setCustomTitle('Báo cáo tổng hợp vốn góp cổ phần xã viên & năng lực tài chính HTX');
    } else if (src === 'ALL') {
      setTargetIndicator('TC-A.1.1');
      setCustomTitle('Trích xuất đồng bộ toàn bộ 5 bộ minh chứng nội bộ HTX');
    }
  };

  const handleUnitChange = (unitId: string) => {
    setSelectedUnitId(unitId);
    if (!unitId) {
      if (selectedSource === 'FARM_PLOT') {
        setCustomTitle('Báo cáo số hóa vùng trồng & Bản đồ danh mục thửa đất (Mẫu 01-PUC)');
      } else if (selectedSource === 'MEMBER_CHAIN') {
        setCustomTitle('Danh bạ hộ nông dân liên kết chuỗi giá trị & cam kết bao tiêu sản phẩm');
      }
      return;
    }
    const found = (productionUnits as any[]).find((u) => u.id === unitId);
    if (found) {
      if (selectedSource === 'FARM_PLOT') {
        setCustomTitle(`Báo cáo số hóa vùng trồng ${found.name} (${found.unit_code}) - ${found.area} ha & thửa đất (Mẫu 01-PUC)`);
      } else if (selectedSource === 'MEMBER_CHAIN') {
        setCustomTitle(`Danh bạ hộ nông dân liên kết chuỗi giá trị & cam kết bao tiêu ${found.name} (${found.unit_code})`);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAttachEvidence({
      indicatorCode: targetIndicator,
      title: customTitle,
      sourceType: selectedSource,
      sourceRef: `AUTO-EXTRACT-${Date.now().toString().slice(-6)}`,
      summary: `Trích xuất tự động từ hệ thống HTX với tính toán băm bảo mật SHA-256`,
      productionUnitId: selectedUnitId || undefined,
      cropSeasonId: cropSeasonId || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex items-start gap-2.5">
        <Sparkles className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold text-emerald-950 text-xs">
            Trích xuất minh chứng tự động (Evidence Cross-Reference)
          </p>
          <p className="text-[11.5px] text-emerald-800 mt-0.5">
            Dữ liệu canh tác, vốn góp, chuỗi liên kết và sổ xã viên sẵn có trong HTX sẽ được tổng hợp thành tệp minh chứng số hóa có kèm mã băm SHA-256 tamper-evident.
          </p>
        </div>
      </div>

      {/* Select Source */}
      <div>
        <label className="block text-slate-700 font-bold mb-2">
          1. Chọn nguồn dữ liệu HTX trích xuất *
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div
            onClick={() => handleSourceChange('FARM_PLOT')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              selectedSource === 'FARM_PLOT'
                ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <MapPin className="w-4 h-4 text-emerald-700" />
              <span>Vùng trồng &amp; Thửa đất (Mẫu 01-PUC)</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Bản đồ số GIS, tọa độ GPS, số tờ/số thửa và định mức năng suất (TC-A.1.1).
            </p>
          </div>

          <div
            onClick={() => handleSourceChange('PHI_JOURNAL')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              selectedSource === 'PHI_JOURNAL'
                ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <FileCheck className="w-4 h-4 text-emerald-700" />
              <span>Nhật ký VietGAP &amp; PHI (TCVN 11892)</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Nhật ký làm đất, bón phân, tưới tiêu và kiểm soát cách ly PHI (TC-C.2.2).
            </p>
          </div>

          <div
            onClick={() => handleSourceChange('CAPITAL_EQUITY')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              selectedSource === 'CAPITAL_EQUITY'
                ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              <span>Vốn góp &amp; Cổ phần HTX</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Tổng hợp vốn điều lệ thực góp &amp; chứng nhận sở hữu xã viên (TC-A.2.1).
            </p>
          </div>

          <div
            onClick={() => handleSourceChange('ALL')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              selectedSource === 'ALL'
                ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <Boxes className="w-4 h-4 text-amber-700" />
              <span>Trích xuất Toàn bộ 5 Nguồn HTX</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Tạo trọn bộ 5 tài liệu minh chứng chuẩn hóa có mã SHA-256 trong 1 lần bấm.
            </p>
          </div>

          <div
            onClick={() => handleSourceChange('LOCAL_LABOR')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              selectedSource === 'LOCAL_LABOR'
                ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <Users className="w-4 h-4 text-indigo-700" />
              <span>Lao động địa phương (TC-A.2.1)</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Báo cáo tỷ lệ thường trú địa phương toàn HTX (QĐ 148: ≥ 80% = 5.0đ).
            </p>
          </div>

          <div
            onClick={() => handleSourceChange('MEMBER_CHAIN')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              selectedSource === 'MEMBER_CHAIN'
                ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <Boxes className="w-4 h-4 text-purple-700" />
              <span>Liên kết chuỗi nông hộ (TC-A.3.1)</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Danh bạ hộ nông dân trực tiếp canh tác và cam kết bao tiêu theo vùng trồng.
            </p>
          </div>
        </div>
      </div>

      {/* Specific Production Unit selector if FARM_PLOT or MEMBER_CHAIN is selected */}
      {(selectedSource === 'FARM_PLOT' || selectedSource === 'MEMBER_CHAIN') && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
          <label className="block text-slate-700 font-bold">
            {selectedSource === 'FARM_PLOT' ? '2. Vùng sản xuất trích xuất (Mẫu 01-PUC) *' : '2. Vùng sản xuất liên kết chuỗi nông hộ *'}
          </label>
          <select
            value={selectedUnitId}
            onChange={(e) => handleUnitChange(e.target.value)}
            disabled={loadingUnits}
            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="">-- Tự động khớp theo giống cây của sản phẩm OCOP --</option>
            {(productionUnits as any[]).map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} [{u.unit_code}] — {u.crop || 'Đa canh'} ({u.area} ha)
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-500">
            {selectedSource === 'FARM_PLOT'
              ? 'Trích xuất chính xác tọa độ GPS, danh mục thửa đất của vùng được chọn, tránh gom nhầm các vùng trồng nông sản khác của HTX.'
              : 'Trích xuất chính xác các hộ xã viên trực tiếp canh tác và ký cam kết bao tiêu tại vùng sản xuất của sản phẩm OCOP này.'}
          </p>
        </div>
      )}

      {/* Temporal Scope Selector: Crop Season & Custom Date Range */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
        <label className="block text-slate-700 font-bold">
          Phạm vi thời gian / Mùa vụ trích xuất (Tách biệt kỳ quá khứ &amp; hiện tại)
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="sm:col-span-3">
            <select
              aria-label="Mùa vụ canh tác"
              value={cropSeasonId}
              onChange={(e) => handleSeasonChange(e.target.value)}
              disabled={loadingSeasons}
              className="w-full p-2 bg-white border border-slate-200 rounded-lg font-bold text-slate-800"
            >
              <option value="">-- Lũy kế đến mốc khóa hồ sơ (Mặc định) --</option>
              {(cropSeasons as any[]).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({String(s.start_date || '').slice(0, 10)} &rarr; {String(s.actual_end_date || s.expected_end_date || 'Đang mở').slice(0, 10)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-500 mb-1">Từ ngày (date_from)</span>
            <input
              type="date"
              aria-label="Từ ngày"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono text-slate-800"
            />
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-500 mb-1">Đến ngày (date_to)</span>
            <input
              type="date"
              aria-label="Đến ngày"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono text-slate-800"
            />
          </div>
          <div className="flex items-end">
            {(cropSeasonId || dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setCropSeasonId('');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="w-full py-2 px-3 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg font-bold text-slate-600 cursor-pointer"
              >
                Xóa bộ lọc kỳ
              </button>
            )}
          </div>
        </div>
        <p className="text-[11px] text-slate-500">
          Nếu để trống, hệ thống trích xuất dữ liệu lũy kế đến thời điểm lập/nộp hồ sơ và đóng băng bản chụp vào phiên bản minh chứng.
        </p>
      </div>

      {/* Target OCOP Indicator */}
      <div>
        <label className="block text-slate-700 font-bold mb-1">
          Chỉ tiêu OCOP đích (QĐ 148/QĐ-TTg) *
        </label>
        <select
          value={indicatorList.some((i) => i.code === targetIndicator) ? targetIndicator : indicatorList[0]?.code || ''}
          onChange={(e) => setTargetIndicator(e.target.value)}
          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800"
        >
          {indicatorList.map((ind) => (
            <option key={ind.code} value={ind.code}>
              {ind.code} - {ind.name || ind.criterionName || ''}
            </option>
          ))}
        </select>
      </div>

      {/* Document Title */}
      <div>
        <label className="block text-slate-700 font-bold mb-1">
          Tên tài liệu trích xuất hiển thị trong hồ sơ *
        </label>
        <input
          type="text"
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
          required
        />
      </div>

      {/* Audit Hash Info Box */}
      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-[11px] text-slate-500 font-mono">
        <span className="flex items-center gap-1.5 text-slate-700 font-bold">
          <Database className="w-3.5 h-3.5 text-emerald-700" />
          Mã băm SHA-256 tamper-evident:
        </span>
        <span className="text-slate-400">Tự động tính băm từ dữ liệu thật</span>
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
        >
          Hủy
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer active:scale-98 transition-all disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Đang trích xuất & tạo băm SHA-256...</span>
            </>
          ) : (
            <>
              <span>Trích xuất & Đính kèm</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>
    </form>
  );
};
