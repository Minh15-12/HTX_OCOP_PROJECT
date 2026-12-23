import React, { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Package, Award, QrCode, Sparkles, Image as ImageIcon, X, MapPin, AlertTriangle, CheckSquare, Square } from 'lucide-react';
import { CreateProductPayload, OCOP_STANDARDS_CATEGORIES } from '@/services/productApi';
import { FarmPlot, ProductionUnit } from '@/services/farmPlotApi';
import { getVietnamDateString } from '@/utils/formatters';
import { apiClient } from '@/services/apiClient';
import { extractVersionList, selectIssuableVersions } from '@/features/ocop/utils/criteriaVersionSelection';
import { findSubProductSet, normalizeProductGroupCode } from '@/features/ocop/utils/productGroupCode';

/**
 * Thuật toán tính chữ số kiểm tra (check digit) GTIN-13 theo chuẩn GS1 Modulo 10
 */
export function generateGtin13(prefix7: string = '8938500'): string {
  const random5 = Math.floor(10000 + Math.random() * 90000).toString();
  const base12 = (prefix7.padEnd(7, '0').slice(0, 7) + random5).slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(base12[i], 10);
    const weight = (i + 1) % 2 === 0 ? 3 : 1;
    sum += digit * weight;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${base12}${checkDigit}`;
}

export function validateGtinCheckDigit(value: string): string | null {
  const digits = value.trim();
  if (!digits) return null;
  if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(digits)) {
    return 'Mã vạch GS1 GTIN phải gồm 8, 12, 13 hoặc 14 chữ số.';
  }
  const len = digits.length;
  let sum = 0;
  for (let i = 0; i < len - 1; i++) {
    const num = parseInt(digits[len - 2 - i], 10);
    sum += i % 2 === 0 ? num * 3 : num;
  }
  const expectedCheck = (10 - (sum % 10)) % 10;
  if (parseInt(digits[len - 1], 10) !== expectedCheck) {
    return `Mã vạch GS1 GTIN [${digits}] sai chữ số kiểm tra Modulo 10 (ký tự cuối phải là ${expectedCheck}).`;
  }
  return null;
}

interface CreateProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: CreateProductPayload;
  setForm: React.Dispatch<React.SetStateAction<CreateProductPayload>>;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
  plots?: FarmPlot[];
  productionUnits?: ProductionUnit[];
  mode?: 'create' | 'edit';
}

export const CreateProductModal: React.FC<CreateProductModalProps> = ({
  isOpen,
  onClose,
  form,
  setForm,
  onSubmit,
  isPending,
  plots = [],
  productionUnits = [],
  mode = 'create',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const { data: versionsRes } = useQuery({
    queryKey: ['ocop-criteria-versions-issuable'],
    queryFn: async () => apiClient.get('/ocop/criteria-versions', { params: { per_page: 100 } }),
    enabled: isOpen,
    staleTime: 5 * 60 * 1000,
  });

  const productGroupOptions = useMemo(() => {
    const issuable = selectIssuableVersions(extractVersionList(versionsRes));
    const map = new Map<string, { code: string; label: string }>();
    issuable.forEach((v) => {
      const code = normalizeProductGroupCode(v.product_group_code);
      if (!code || map.has(code)) return;
      const meta = findSubProductSet(code);
      const name = meta?.name?.replace(/^Bộ sản phẩm:\s*/i, '') || v.name || v.version_code || code;
      map.set(code, { code, label: `${code} — ${name}` });
    });
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [versionsRes]);

  if (!isOpen) return null;

  const handleDecisionDateChange = (val: string) => {
    let exp = '';
    const trimmed = val.trim();
    const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymd) {
      const nextYear = Number(ymd[1]) + 3;
      const day = ymd[2] === '02' && ymd[3] === '29' ? '28' : ymd[3];
      exp = `${nextYear}-${ymd[2]}-${day}`;
    } else if (trimmed) {
      const d = new Date(trimmed);
      if (!Number.isNaN(d.getTime())) {
        d.setFullYear(d.getFullYear() + 3);
        exp = getVietnamDateString(d);
      }
    }
    setForm({
      ...form,
      decision_date: val,
      expiry_date: exp,
    });
  };

  const handleValidatedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!form.product_code?.trim()) {
      setValidationError('Mã sản phẩm OCOP không được để trống.');
      return;
    }
    if (!form.product_name?.trim()) {
      setValidationError('Tên sản phẩm OCOP không được để trống.');
      return;
    }
    if (!form.category?.trim()) {
      setValidationError('Vui lòng chọn phân nhóm ngành hàng OCOP.');
      return;
    }
    if (form.ocop_status === 'CERTIFIED' && (!form.decision_number?.trim() || !form.decision_date)) {
      setValidationError('Sản phẩm Đã chứng nhận OCOP bắt buộc phải có Số Quyết định UBND và Ngày ban hành.');
      return;
    }
    if (form.gtin_barcode?.trim()) {
      const gtinErr = validateGtinCheckDigit(form.gtin_barcode);
      if (gtinErr) {
        setValidationError(gtinErr);
        return;
      }
    }
    if (Number(form.price ?? 0) < 0) {
      setValidationError('Giá bán tham chiếu không được nhỏ hơn 0.');
      return;
    }

    onSubmit(e);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-modal border border-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-2 text-emerald-800">
          <Package className="w-5 h-5 text-emerald-600" />
          <h3 className="text-lg font-extrabold text-slate-900">
            {mode === 'edit' ? 'Cập Nhật Sản Phẩm OCOP' : 'Thêm Sản Phẩm OCOP Mới'}
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          Khai báo sản phẩm thương phẩm và chuẩn hóa dữ liệu hồ sơ đánh giá theo Quyết định 148/QĐ-TTg & 1489/QĐ-TTg.
        </p>

        {validationError && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        <form noValidate onSubmit={handleValidatedSubmit} className="space-y-3.5 text-xs">
          {/* Nhóm 1: Thông tin cơ bản */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Mã sản phẩm *</label>
              <input
                type="text"
                value={form.product_code}
                onChange={(e) => setForm({ ...form, product_code: e.target.value })}
                disabled={mode === 'edit'}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 disabled:bg-slate-100 disabled:opacity-75"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Trạng thái OCOP pháp lý *</label>
              <select
                value={form.ocop_status || 'CANDIDATE'}
                onChange={(e) => {
                  const status = e.target.value as any;
                  setForm({
                    ...form,
                    ocop_status: status,
                    star_rating: status === 'CERTIFIED' ? (form.star_rating || 4) : undefined,
                  });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-emerald-900"
              >
                <option value="CANDIDATE">Dự kiến tham gia OCOP (Chưa có sao)</option>
                <option value="IN_EVALUATION">Đang thẩm định hồ sơ OCOP</option>
                <option value="CERTIFIED">Đã được UBND công nhận sao chính thức</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Tên sản phẩm OCOP *</label>
            <input
              type="text"
              value={form.product_name}
              onChange={(e) => setForm({ ...form, product_name: e.target.value })}
              placeholder="Ví dụ: Ớt Chuông Sweet Palermo Đỏ Đà Lạt"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Phân nhóm ngành hàng (Chuẩn QĐ 148) *
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium text-slate-900"
                required
              >
                {OCOP_STANDARDS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                {form.category && !OCOP_STANDARDS_CATEGORIES.includes(form.category) && (
                  <option value={form.category}>{form.category}</option>
                )}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Thương hiệu / Chủ thể</label>
              <input
                type="text"
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="Tên HTX hoặc nhãn hiệu bảo hộ"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-emerald-800"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Mã bộ sản phẩm OCOP liên kết (tự khớp khi lập hồ sơ)
            </label>
            <select
              value={normalizeProductGroupCode(form.product_group_code) || ''}
              onChange={(e) => setForm({ ...form, product_group_code: e.target.value || '' })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium text-slate-900"
            >
              <option value="">-- Chưa gán bộ sản phẩm cụ thể --</option>
              {productGroupOptions.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
              {form.product_group_code &&
                normalizeProductGroupCode(form.product_group_code) &&
                !productGroupOptions.some(
                  (opt) => opt.code === normalizeProductGroupCode(form.product_group_code)
                ) && (
                  <option value={normalizeProductGroupCode(form.product_group_code) || ''}>
                    {normalizeProductGroupCode(form.product_group_code)}
                  </option>
                )}
            </select>
          </div>

          {/* Nhóm 2: Quyết định công nhận sao (Chỉ hiển thị khi CERTIFIED) */}
          {form.ocop_status === 'CERTIFIED' && (
            <div className="p-3.5 bg-amber-50/80 border border-amber-300 rounded-xl space-y-3">
              <div className="flex items-center gap-1.5 font-bold text-amber-900 text-xs">
                <Award className="w-4 h-4 text-amber-600" />
                <span>Quyết Định Công Nhận OCOP & Chu Kỳ Hiệu Lực 36 Tháng</span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hạng sao OCOP *</label>
                  <select
                    value={form.star_rating || 4}
                    onChange={(e) => setForm({ ...form, star_rating: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg font-black text-amber-900 bg-white"
                  >
                    <option value={3}>3 sao (Cấp Tỉnh - QĐ 1489)</option>
                    <option value={4}>4 sao (Cấp Tỉnh)</option>
                    <option value={5}>5 sao (Cấp Trung Ương)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Số Quyết định UBND *</label>
                  <input
                    type="text"
                    value={form.decision_number || ''}
                    onChange={(e) => setForm({ ...form, decision_number: e.target.value })}
                    placeholder="QĐ-UBND-2026-089"
                    className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg font-mono font-bold bg-white"
                    required={form.ocop_status === 'CERTIFIED'}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ngày ban hành QĐ *</label>
                  <input
                    type="date"
                    value={form.decision_date || ''}
                    onChange={(e) => handleDecisionDateChange(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg font-mono bg-white"
                    required={form.ocop_status === 'CERTIFIED'}
                  />
                </div>
              </div>

              {form.expiry_date && (
                <div className="text-[11px] text-amber-800 bg-amber-100/60 p-2 rounded-lg flex items-center justify-between">
                  <span>Hạn chứng nhận OCOP 36 tháng:</span>
                  <strong className="font-mono text-rose-800 font-bold">{form.expiry_date}</strong>
                </div>
              )}
            </div>
          )}

          {/* Nhóm 3: Dữ liệu nguồn gốc OCOP (Vùng trồng PUC, Nhiều thửa đất, GTIN, Tiêu chuẩn) */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          {(() => {
            const selectedPlotIds = form.farm_plot_ids?.length
              ? form.farm_plot_ids
              : form.farm_plot_id
              ? [form.farm_plot_id]
              : [];
            const selectedUnitIds = form.production_unit_ids?.length
              ? form.production_unit_ids
              : form.production_unit_id
              ? [form.production_unit_id]
              : [];
            const visiblePlots =
              selectedUnitIds.length > 0
                ? plots.filter((p) => p.production_unit_id && selectedUnitIds.includes(p.production_unit_id))
                : plots;
            const selectedPlotObjects = plots.filter((p) => selectedPlotIds.includes(p.id));
            const totalSelectedArea = selectedPlotObjects.reduce((s, p) => s + Number(p.area || 0), 0);

            const resolveUnitsPucs = (unitIds: string[]) =>
              Array.from(
                new Set(
                  unitIds
                    .map((uid) => productionUnits.find((u) => u.id === uid))
                    .map((u) => u?.registration_information?.puc_code || u?.puc_code || u?.unit_code || '')
                    .map((s) => String(s).trim())
                    .filter(Boolean)
                )
              );

            const applyUnitIdsUpdate = (nextUnitIds: string[]) => {
              const filteredPlotIds =
                nextUnitIds.length > 0
                  ? selectedPlotIds.filter((pid) => {
                      const pl = plots.find((p) => p.id === pid);
                      return pl?.production_unit_id && nextUnitIds.includes(pl.production_unit_id);
                    })
                  : selectedPlotIds;
              const matchedPlots = plots.filter((p) => filteredPlotIds.includes(p.id));
              const pucCodes = resolveUnitsPucs(nextUnitIds);

              setForm({
                ...form,
                production_unit_ids: nextUnitIds,
                production_unit_id: nextUnitIds[0] || '',
                farm_plot_ids: filteredPlotIds,
                farm_plot_id: filteredPlotIds[0] || undefined,
                farm_plot_name: matchedPlots.map((p) => p.plot_code).join(', ') || undefined,
                puc_code: pucCodes.join(', '),
              });
            };

            const applyPlotIdsUpdate = (nextIds: string[]) => {
              const matched = plots.filter((p) => nextIds.includes(p.id));
              const plotUnitIds = Array.from(new Set(matched.map((p) => p.production_unit_id).filter(Boolean)));
              const mergedUnitIds = Array.from(new Set([...selectedUnitIds, ...plotUnitIds]));
              const plotPucs = Array.from(
                new Set(
                  matched
                    .map((p) => (p as any).puc_code || p.unit_code || '')
                    .map((s) => String(s).trim())
                    .filter(Boolean)
                )
              );
              const unitPucs = resolveUnitsPucs(mergedUnitIds);
              const finalPucs = plotPucs.length > 0 ? Array.from(new Set([...plotPucs, ...unitPucs])) : unitPucs;

              setForm({
                ...form,
                production_unit_ids: mergedUnitIds,
                production_unit_id: mergedUnitIds[0] || '',
                farm_plot_ids: nextIds,
                farm_plot_id: nextIds[0] || undefined,
                farm_plot_name: matched.map((p) => p.plot_code).join(', ') || undefined,
                puc_code: finalPucs.length > 0 ? finalPucs.join(', ') : '',
              });
            };

            const totalSelectedUnitsArea = selectedUnitIds.reduce((sum, uid) => {
              const u = productionUnits.find((item) => item.id === uid);
              return sum + Number(u?.area || 0);
            }, 0);

            return (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                    <MapPin className="w-4 h-4 text-emerald-600" />
                    Nguồn Gốc Xuất Xứ &amp; Chuẩn Hóa GS1 (Nhiều Vùng trồng PUC / Nhiều thửa đất)
                  </span>
                  {plots.length > 0 && (
                    <span className="text-[10.5px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      {productionUnits.length} vùng • {plots.length} thửa khả dụng
                    </span>
                  )}
                </div>

                {/* Cấp 1: Chọn 1 hoặc nhiều Vùng trồng (Multi-select Production Units) */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-slate-700">
                      1. Vùng trồng liên kết (Chọn 1 hoặc nhiều vùng • Đã chọn {selectedUnitIds.length} vùng
                      {totalSelectedUnitsArea > 0 ? ` — ${totalSelectedUnitsArea.toFixed(2)} ha` : ''})
                    </label>
                    <div className="flex items-center gap-2 text-[11px]">
                      {productionUnits.length > 0 && (
                        <button
                          type="button"
                          onClick={() => applyUnitIdsUpdate(productionUnits.map((u) => u.id))}
                          className="text-emerald-700 hover:underline font-bold cursor-pointer"
                        >
                          Chọn tất cả ({productionUnits.length})
                        </button>
                      )}
                      {selectedUnitIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => applyUnitIdsUpdate([])}
                          className="text-rose-600 hover:underline font-bold cursor-pointer"
                        >
                          Bỏ chọn
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-36 overflow-y-auto bg-white border border-slate-300 rounded-xl divide-y divide-slate-100">
                    {productionUnits.length === 0 ? (
                      <div className="p-3 text-center text-slate-400 italic">
                        Chưa có vùng trồng nào trong HTX.
                      </div>
                    ) : (
                      productionUnits.map((u) => {
                        const checked = selectedUnitIds.includes(u.id);
                        const pucLabel = u.registration_information?.puc_code || u.puc_code || u.unit_code;
                        return (
                          <label
                            key={u.id}
                            className={`flex items-center justify-between gap-2 px-3 py-1.5 cursor-pointer transition-colors ${
                              checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const nextUnits = checked
                                    ? selectedUnitIds.filter((id) => id !== u.id)
                                    : [...selectedUnitIds, u.id];
                                  applyUnitIdsUpdate(nextUnits);
                                }}
                                className="sr-only"
                              />
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-300 shrink-0" />
                              )}
                              <span className="font-bold text-slate-900 break-words whitespace-normal">
                                {u.name}
                              </span>
                              <span className="font-mono text-[10.5px] text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                                {pucLabel}
                              </span>
                            </div>
                            <span className="font-bold text-slate-700 shrink-0 text-[10.5px]">
                              {Number(u.area || 0).toFixed(2)} ha
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Cấp 2: Chọn 1 hoặc nhiều thửa đất (Multi-select) */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-slate-700">
                      2. Thửa đất liên kết (Tùy chọn • Đã chọn {selectedPlotIds.length} thửa
                      {totalSelectedArea > 0 ? ` — ${totalSelectedArea.toFixed(2)} ha` : ''})
                    </label>
                    <div className="flex items-center gap-2 text-[11px]">
                      {visiblePlots.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const visibleIds = visiblePlots.map((p) => p.id);
                            const merged = Array.from(new Set([...selectedPlotIds, ...visibleIds]));
                            applyPlotIdsUpdate(merged);
                          }}
                          className="text-emerald-700 hover:underline font-bold cursor-pointer"
                        >
                          Chọn tất cả ({visiblePlots.length})
                        </button>
                      )}
                      {selectedPlotIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => applyPlotIdsUpdate([])}
                          className="text-rose-600 hover:underline font-bold cursor-pointer"
                        >
                          Bỏ chọn
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-36 overflow-y-auto bg-white border border-slate-300 rounded-xl divide-y divide-slate-100">
                    {visiblePlots.length === 0 ? (
                      <div className="p-3 text-center text-slate-400 italic">
                        Không có thửa đất nào trong các vùng trồng đang chọn.
                      </div>
                    ) : (
                      visiblePlots.map((p) => {
                        const checked = selectedPlotIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className={`flex items-center justify-between gap-2 px-3 py-1.5 cursor-pointer transition-colors ${
                              checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const nextIds = checked
                                    ? selectedPlotIds.filter((id) => id !== p.id)
                                    : [...selectedPlotIds, p.id];
                                  applyPlotIdsUpdate(nextIds);
                                }}
                                className="sr-only"
                              />
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-300 shrink-0" />
                              )}
                              <span className="font-mono font-bold text-slate-900">{p.plot_code}</span>
                              {p.unit_name && (
                                <span className="text-[10.5px] text-slate-500 truncate">
                                  ({p.unit_name} • {p.unit_code})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0 text-[10.5px]">
                              {p.quarantine_until && (
                                <span className="text-amber-700 font-bold">Cách ly</span>
                              )}
                              <span className="font-bold text-slate-700">{Number(p.area || 0).toFixed(2)} ha</span>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>

                  <p className="text-[10.5px] text-slate-500">
                    {selectedPlotIds.length > 0
                      ? `Đã ghim ${selectedPlotIds.length} thửa đất cụ thể: chỉ cho phép gắn lô tem GS1 thu hoạch từ các thửa đã chọn.`
                      : selectedUnitIds.length > 0
                      ? `Đang liên kết toàn bộ ${selectedUnitIds.length} Vùng trồng đã chọn: chỉ cho phép gắn lô tem GS1 thu hoạch từ các vùng trồng này.`
                      : 'Chưa ghim vùng hay thửa cụ thể: có thể chọn nhiều vùng/thửa hoặc nhập Mã PUC bên dưới.'}
                  </p>
                </div>
              </>
            );
          })()}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mã vùng trồng (PUC)</label>
                <input
                  type="text"
                  value={form.puc_code || ''}
                  onChange={(e) => setForm({ ...form, puc_code: e.target.value })}
                  placeholder="VD: PUC-49-015-9923"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono bg-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">Mã vạch GS1 (GTIN-13)</label>
                  <button
                    type="button"
                    onClick={() => {
                      const newGtin = generateGtin13();
                      setForm({ ...form, gtin_barcode: newGtin });
                    }}
                    className="text-[10px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200 cursor-pointer inline-flex items-center gap-0.5"
                    title="Tự động tính chữ số kiểm tra Modulo 10 GS1"
                  >
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    Tự sinh GS1
                  </button>
                </div>
                <input
                  type="text"
                  value={form.gtin_barcode || ''}
                  onChange={(e) => setForm({ ...form, gtin_barcode: e.target.value })}
                  placeholder="VD: 8938501234015"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono bg-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tiêu chuẩn công bố</label>
                <input
                  type="text"
                  value={form.standard_applied || ''}
                  onChange={(e) => setForm({ ...form, standard_applied: e.target.value })}
                  placeholder="VietGAP / GlobalGAP / HACCP"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                />
              </div>
            </div>
          </div>

          {/* Khối Ảnh bao bì / Nhãn mác sản phẩm */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Ảnh bao bì / Nhãn mác thương phẩm OCOP
            </label>
            <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
              {form.image_url ? (
                <div className="relative w-16 h-16 rounded-xl border border-slate-200 overflow-hidden shrink-0 group bg-white shadow-2xs">
                  <img src={form.image_url} alt="Ảnh sản phẩm" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, image_url: '' })}
                    className="absolute inset-0 bg-slate-900/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity font-bold text-xs cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 bg-white shrink-0">
                  <ImageIcon className="w-5 h-5 text-slate-300" />
                  <span className="text-[9px] mt-0.5">Chưa có ảnh</span>
                </div>
              )}
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 rounded-lg font-bold text-xs cursor-pointer border border-slate-300 shadow-2xs transition-colors"
                  >
                    Tải ảnh từ máy tính
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = () => {
                          setForm({ ...form, image_url: reader.result as string });
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                  />
                  <span className="text-slate-400 text-xs">hoặc dán liên kết URL</span>
                </div>
                <input
                  type="text"
                  value={form.image_url?.startsWith('data:') ? '' : (form.image_url || '')}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="https://images.unsplash.com/... hoặc link ảnh nhãn mác"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-800 bg-white font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Quy cách đóng gói</label>
              <input
                type="text"
                value={form.specification || ''}
                onChange={(e) => setForm({ ...form, specification: e.target.value })}
                placeholder="Túi hút chân không 500g..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Giá bán tham chiếu (đ)</label>
              <input
                type="number"
                step="1000"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-black text-emerald-800 text-sm"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Đơn vị tính</label>
              <input
                type="text"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="Túi 500g, Hộp 1kg..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Tóm tắt Câu chuyện sản phẩm OCOP (Product Story)
            </label>
            <textarea
              rows={2}
              value={form.product_story || ''}
              onChange={(e) => setForm({ ...form, product_story: e.target.value })}
              placeholder="Giống thuần chủng bản địa canh tác bán thủy canh trên mùn xơ dừa vi sinh, giàu vitamin C và chất chống oxy hóa bản sắc xứ sở sương mù Đà Lạt..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2 bg-emerald-700 text-white rounded-xl font-extrabold hover:bg-emerald-800 shadow-md cursor-pointer transition-all"
            >
              {isPending ? 'Đang tạo...' : 'Lưu sản phẩm OCOP'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
