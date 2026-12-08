import React, { useState, useMemo } from 'react';
import {
  X,
  Search,
  MapPin,
  CheckSquare,
  Square,
  Layers,
  Sparkles,
  UserCheck,
  CheckCircle2,
  Filter,
  Loader2,
  Info,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchAllPlots, fetchProductionUnits, FarmPlot } from '@/services/farmPlotApi';

interface FarmPlotMultiSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedPlotIds: string[];
  initialSelectedUnitIds?: string[];
  onConfirm: (
    selectedPlots: FarmPlot[],
    summary: {
      totalAreaHa: number;
      totalYieldTons: number;
      locationText: string;
      plotCodesSummary: string;
      productionUnitIds: string[];
      pucCodes: string[];
    }
  ) => void;
}

export const FarmPlotMultiSelectModal: React.FC<FarmPlotMultiSelectModalProps> = ({
  isOpen,
  onClose,
  selectedPlotIds: initialSelectedPlotIds,
  initialSelectedUnitIds = [],
  onConfirm,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>(initialSelectedUnitIds || []);
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedPlotIds || []);

  // Fetch real plots and production units from database
  const { data: allPlots = [], isLoading: isLoadingPlots } = useQuery({
    queryKey: ['farmPlots', 'multi-select'],
    queryFn: () => fetchAllPlots(),
    enabled: isOpen,
    staleTime: 5 * 60 * 1000,
  });

  const { data: units = [], isLoading: isLoadingUnits } = useQuery({
    queryKey: ['productionUnits', 'multi-select'],
    queryFn: () => fetchProductionUnits(),
    enabled: isOpen,
    staleTime: 5 * 60 * 1000,
  });

  // Keep state in sync with prop when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setSelectedIds(initialSelectedPlotIds || []);
      setSelectedUnitIds(initialSelectedUnitIds || []);
    }
  }, [isOpen, initialSelectedPlotIds, initialSelectedUnitIds]);

  const handleToggleUnit = (unitId: string) => {
    setSelectedUnitIds((prev) =>
      prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
    );
  };

  // Filter plots by search term and multi-selected production units
  const filteredPlots = useMemo(() => {
    return allPlots.filter((plot) => {
      const matchUnit =
        selectedUnitIds.length === 0 ||
        (plot.production_unit_id && selectedUnitIds.includes(plot.production_unit_id));

      if (!matchUnit) return false;

      if (!searchTerm.trim()) return true;

      const q = searchTerm.toLowerCase();
      const codeMatch = plot.plot_code?.toLowerCase().includes(q);
      const unitMatch = plot.unit_name?.toLowerCase().includes(q) || plot.unit_code?.toLowerCase().includes(q);
      const memberMatch = plot.assignments?.some((a) => a.member_name?.toLowerCase().includes(q));
      const parcelMatch =
        plot.land_sheet_number?.toLowerCase().includes(q) ||
        plot.land_parcel_number?.toLowerCase().includes(q);

      return codeMatch || unitMatch || memberMatch || parcelMatch;
    });
  }, [allPlots, selectedUnitIds, searchTerm]);

  // Toggle single plot
  const handleTogglePlot = (plotId: string) => {
    setSelectedIds((prev) =>
      prev.includes(plotId) ? prev.filter((id) => id !== plotId) : [...prev, plotId]
    );
  };

  // Select all currently filtered plots
  const handleSelectAllFiltered = () => {
    const filteredIds = filteredPlots.map((p) => p.id);
    const allSelected = filteredIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  // Selected plots objects
  const selectedPlotObjects = useMemo(() => {
    return allPlots.filter((p) => selectedIds.includes(p.id));
  }, [allPlots, selectedIds]);

  // Summary calculation across selected plots and/or selected production units
  const summary = useMemo(() => {
    let totalArea = 0;
    let totalYield = 0;
    const unitNames = new Set<string>();
    const pucCodes = new Set<string>();
    const effectiveUnitIds = new Set<string>(selectedUnitIds);

    if (selectedPlotObjects.length > 0) {
      selectedPlotObjects.forEach((p) => {
        const area = Number(p.area || 0);
        totalArea += area;
        const quota = p.max_harvest_quota_kg ? Number(p.max_harvest_quota_kg) / 1000 : area * 16;
        totalYield += quota;
        if (p.production_unit_id) effectiveUnitIds.add(p.production_unit_id);
        if (p.unit_name) unitNames.add(p.unit_name);
        if ((p as any).puc_code || p.unit_code) pucCodes.add((p as any).puc_code || p.unit_code!);
      });
    } else if (selectedUnitIds.length > 0) {
      units
        .filter((u: any) => selectedUnitIds.includes(u.id))
        .forEach((u: any) => {
          const area = Number(u.area || 0);
          totalArea += area;
          totalYield += area * 16;
          if (u.name) unitNames.add(u.name);
          const puc = u.registration_information?.puc_code || u.puc_code || u.unit_code;
          if (puc) pucCodes.add(puc);
        });
    }

    const unitStr = Array.from(unitNames).join(' & ') || 'Vùng trồng HTX';
    const pucArr = Array.from(pucCodes);
    const pucStr = pucArr.join(', ');
    const scopeSuffix =
      selectedPlotObjects.length > 0
        ? ` • ${selectedPlotObjects.length} thửa đất liên kết`
        : effectiveUnitIds.size > 0
        ? ` • Toàn bộ ${effectiveUnitIds.size} vùng trồng đã chọn`
        : '';
    const locationText = pucStr
      ? `${unitStr} (Mã số vùng trồng: ${pucStr})${scopeSuffix}`
      : `${unitStr}${scopeSuffix}`;
    const plotCodesSummary =
      selectedPlotObjects.length > 0
        ? selectedPlotObjects.map((p) => p.plot_code).slice(0, 5).join(', ') +
          (selectedPlotObjects.length > 5 ? ` (+${selectedPlotObjects.length - 5} thửa)` : '')
        : `${effectiveUnitIds.size} vùng trồng`;

    return {
      totalAreaHa: Number(totalArea.toFixed(2)),
      totalYieldTons: Math.round(totalYield),
      locationText,
      plotCodesSummary,
      productionUnitIds: Array.from(effectiveUnitIds),
      pucCodes: pucArr,
    };
  }, [selectedPlotObjects, selectedUnitIds, units]);

  const handleApply = () => {
    onConfirm(selectedPlotObjects, summary);
    onClose();
  };

  if (!isOpen) return null;

  const isAllFilteredSelected =
    filteredPlots.length > 0 && filteredPlots.every((p) => selectedIds.includes(p.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                🌾 Chọn Nhiều Vùng trồng &amp; Thửa đất cho Sản phẩm / Hồ sơ OCOP
              </h3>
              <p className="text-[11.5px] text-slate-500">
                Chọn 1 hoặc nhiều Vùng trồng (mã PUC) và ghim thửa đất cụ thể nếu cần giới hạn tem GS1 theo thửa.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-unit selector + Search */}
        <div className="p-4 border-b border-slate-200 bg-white space-y-3 text-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-emerald-600" />
                Chọn nhanh nhiều Vùng trồng (PUC):
              </span>
              {selectedUnitIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedUnitIds([])}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Bỏ lọc vùng ({selectedUnitIds.length})
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {isLoadingUnits ? (
                <span className="text-slate-400 italic">Đang tải danh sách vùng trồng...</span>
              ) : (
                units.map((u: any) => {
                  const active = selectedUnitIds.includes(u.id);
                  const pucLabel = u.registration_information?.puc_code || u.unit_code;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleToggleUnit(u.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                      }`}
                    >
                      {active ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5 text-slate-400" />}
                      <span>{u.name}</span>
                      <span className={`font-mono text-[10px] ${active ? 'text-emerald-100' : 'text-emerald-700'}`}>
                        ({pucLabel})
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm thửa đất theo mã thửa, tên xã viên, số tờ, số thửa..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Batch action bar */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold">
          <button
            type="button"
            onClick={handleSelectAllFiltered}
            className="flex items-center gap-2 text-slate-700 hover:text-emerald-700 cursor-pointer"
          >
            {isAllFilteredSelected ? (
              <CheckSquare className="w-4 h-4 text-emerald-600" />
            ) : (
              <Square className="w-4 h-4 text-slate-400" />
            )}
            <span>
              {isAllFilteredSelected ? 'Bỏ chọn toàn bộ trang này' : 'Chọn toàn bộ thửa đất đang hiển thị'}
            </span>
          </button>

          <span className="text-[11px] text-slate-500">
            Hiển thị <strong>{filteredPlots.length}</strong> / {allPlots.length} thửa đất HTX
          </span>
        </div>

        {/* Table of Plots */}
        <div className="flex-1 overflow-y-auto p-4">
          {isLoadingPlots ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span className="text-xs">Đang tải cơ sở dữ liệu vùng trồng &amp; thửa đất...</span>
            </div>
          ) : filteredPlots.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-xs">
              <Info className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              Không tìm thấy thửa đất nào phù hợp với điều kiện tìm kiếm.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredPlots.map((plot) => {
                const isSelected = selectedIds.includes(plot.id);
                const areaHa = Number(plot.area || 0);
                const quotaTons = plot.max_harvest_quota_kg
                  ? (Number(plot.max_harvest_quota_kg) / 1000).toFixed(1)
                  : (areaHa * 16).toFixed(1);
                const ownerName =
                  plot.assignments?.[0]?.member_name || plot.unit_name || 'Xã viên liên kết';

                return (
                  <div
                    key={plot.id}
                    onClick={() => handleTogglePlot(plot.id)}
                    className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 text-xs ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/70 shadow-xs ring-1 ring-emerald-400/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="text-emerald-600 shrink-0">
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300" />
                        )}
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-slate-900 font-mono text-xs">
                            {plot.plot_code}
                          </span>
                          <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded font-semibold text-[10px]">
                            {plot.unit_name || 'Chưa phân vùng'}
                          </span>
                          <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded font-mono text-[10px]">
                            Tờ: {plot.land_sheet_number || '—'} / Thửa: {plot.land_parcel_number || '—'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <span className="flex items-center gap-1 font-medium text-slate-700">
                            <UserCheck className="w-3 h-3 text-slate-400" />
                            {ownerName}
                          </span>
                          <span>&bull;</span>
                          <span>Quy hoạch: {plot.greenhouse_type || 'Chưa cập nhật'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-bold text-slate-900 text-xs">
                        {areaHa.toFixed(2)} ha
                      </div>
                      <div className="text-[10.5px] text-emerald-700 font-semibold">
                        ~{quotaTons} tấn/năm
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Summary & Action Bar */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs font-bold text-slate-800 flex-wrap">
            <div>
              Đã chọn:{' '}
              <span className="text-emerald-700 font-black text-sm">
                {summary.productionUnitIds.length}
              </span>{' '}
              vùng &bull;{' '}
              <span className="text-emerald-700 font-black text-sm">{selectedIds.length}</span> thửa đất
            </div>
            <div className="h-4 w-px bg-slate-300"></div>
            <div>
              Tổng diện tích: <span className="text-emerald-700 font-black text-sm">{summary.totalAreaHa}</span> ha
            </div>
            <div className="h-4 w-px bg-slate-300"></div>
            <div>
              Sản lượng ước tính: <span className="text-emerald-700 font-black text-sm">{summary.totalYieldTons}</span> tấn/năm
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={selectedIds.length === 0 && selectedUnitIds.length === 0}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-black text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer active:scale-98 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              {selectedIds.length > 0
                ? `Áp dụng vào hồ sơ OCOP (${selectedIds.length} thửa)`
                : `Áp dụng vào hồ sơ OCOP (${selectedUnitIds.length} vùng trồng)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
