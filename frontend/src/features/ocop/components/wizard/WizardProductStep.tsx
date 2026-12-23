import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Award,
  ChevronRight,
  Layers,
  HelpCircle,
  CheckCircle,
  Star,
  Package,
  ShieldCheck,
  Tag,
  Barcode,
  FileText,
  MapPin,
  CalendarCheck,
  Info,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { WizardFormData } from './wizardTypes';
import {
  OCOP_6_NHOM_NGANH_HANG,
  findOcopCategoryMeta,
} from '../../data/ocopProductGroupsData';
import { FarmPlotMultiSelectModal } from './FarmPlotMultiSelectModal';
import { ProductQuickPickerModal } from './ProductQuickPickerModal';
import { ProductItem, productApi } from '@/services/productApi';
import { fetchAllPlots, FarmPlot } from '@/services/farmPlotApi';
import type { CriteriaVersionLite } from '../../utils/criteriaVersionSelection';
import { inferProductGroupCodeFromText, normalizeProductGroupCode, toSubSetId } from '../../utils/productGroupCode';

function summarizeSelectedPlots(matchedPlots: FarmPlot[]) {
  if (matchedPlots.length === 0) return null;
  let totalArea = 0;
  let totalYield = 0;
  const unitNames = new Set<string>();
  const pucCodes = new Set<string>();

  matchedPlots.forEach((p) => {
    const area = Number(p.area || 0);
    totalArea += area;
    const quota = p.max_harvest_quota_kg ? Number(p.max_harvest_quota_kg) / 1000 : area * 16;
    totalYield += quota;
    if (p.unit_name) unitNames.add(p.unit_name);
    if (p.unit_code) pucCodes.add(p.unit_code);
  });

  const unitStr = Array.from(unitNames).join(' & ') || 'Vùng trồng HTX';
  const pucStr = Array.from(pucCodes).join(', ');
  const locationText = pucStr
    ? `${unitStr} (Mã số vùng trồng: ${pucStr}) • ${matchedPlots.length} thửa đất liên kết`
    : `${unitStr} • ${matchedPlots.length} thửa đất liên kết`;

  return {
    totalAreaHa: Number(totalArea.toFixed(2)),
    totalYieldTons: Math.round(totalYield),
    locationText,
  };
}

interface WizardProductStepProps {
  formData: WizardFormData;
  setFormData: React.Dispatch<React.SetStateAction<WizardFormData>>;
  issuableVersions?: CriteriaVersionLite[];
  onNext: () => void;
  onBack: () => void;
}

export const WizardProductStep: React.FC<WizardProductStepProps> = ({
  formData,
  setFormData,
  issuableVersions = [],
  onNext,
  onBack,
}) => {
  const { data: allPlots = [] } = useQuery<FarmPlot[]>({
    queryKey: ['farmPlots', 'multi-select'],
    queryFn: () => fetchAllPlots(),
    staleTime: 5 * 60 * 1000,
  });

  const { data: allProducts = [] } = useQuery<ProductItem[]>({
    queryKey: ['products'],
    queryFn: () => productApi.getProducts(),
    staleTime: 5 * 60 * 1000,
  });

  // Tìm nhóm ngành và bộ sản phẩm tương ứng trong danh mục + các bộ động từ DB
  const { group: selectedGroup, set: selectedSet, availableSets } = useMemo(() => {
    return findOcopCategoryMeta(formData.category, formData.subCategory);
  }, [formData.category, formData.subCategory]);

  const dynamicExtraSets = useMemo(() => {
    const knownCodes = new Set(
      OCOP_6_NHOM_NGANH_HANG.flatMap((g) => g.sets.map((s) => `SP${String(s.setNumber).padStart(2, '0')}`))
    );
    const map = new Map<string, { code: string; name: string }>();
    issuableVersions.forEach((v) => {
      const code = normalizeProductGroupCode(v.product_group_code);
      if (!code || knownCodes.has(code) || map.has(code)) return;
      map.set(code, { code, name: v.name || v.version_code || code });
    });
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [issuableVersions]);

  const handleCategoryChange = (catName: string) => {
    const meta = findOcopCategoryMeta(catName);
    const firstSet = meta.availableSets[0]?.name || '';
    setFormData((prev) => ({
      ...prev,
      category: catName,
      subCategory: firstSet,
      productGroupCode: inferProductGroupCodeFromText(firstSet) || '',
    }));
  };

  const handleSubCategoryChange = (val: string) => {
    const dynamicMatch = dynamicExtraSets.find((d) => d.code === val);
    if (dynamicMatch) {
      setFormData((prev) => ({
        ...prev,
        subCategory: dynamicMatch.name,
        productGroupCode: dynamicMatch.code,
      }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      subCategory: val,
      productGroupCode: inferProductGroupCodeFromText(val) || '',
    }));
  };

  const [isPlotModalOpen, setIsPlotModalOpen] = useState(false);
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [quickPickNotice, setQuickPickNotice] = useState<string | null>(null);

  const resolvePlotsForProduct = useCallback(
    (product: ProductItem): FarmPlot[] => {
      if (!allPlots.length) return [];
      const explicitPlotIds = product.farm_plot_ids?.length
        ? product.farm_plot_ids
        : product.farm_plot_id
        ? [product.farm_plot_id]
        : [];
      if (explicitPlotIds.length > 0) {
        return allPlots.filter((p) => explicitPlotIds.includes(p.id));
      }
      if (product.production_unit_ids?.length) {
        return allPlots.filter((p) => p.production_unit_id && product.production_unit_ids!.includes(p.production_unit_id));
      }
      if (product.production_unit_id) {
        return allPlots.filter((p) => p.production_unit_id === product.production_unit_id);
      }
      if (product.puc_code) {
        const pucs = product.puc_code
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
        if (pucs.length > 0) {
          return allPlots.filter((p) =>
            pucs.includes(String((p as any).puc_code || p.unit_code || '').trim().toUpperCase())
          );
        }
      }
      return [];
    },
    [allPlots]
  );

  // Sync plots automatically when arriving via incomingProduct route state
  useEffect(() => {
    if (
      formData.selectedProductId &&
      (!formData.selectedPlots || formData.selectedPlots.length === 0) &&
      allPlots.length > 0 &&
      allProducts.length > 0
    ) {
      const prod = allProducts.find((p) => p.id === formData.selectedProductId);
      if (prod) {
        const matched = resolvePlotsForProduct(prod);
        const sum = summarizeSelectedPlots(matched);
        const unitIdsFromProd = prod.production_unit_ids?.length
          ? prod.production_unit_ids
          : prod.production_unit_id
          ? [prod.production_unit_id]
          : Array.from(new Set(matched.map((p) => p.production_unit_id).filter(Boolean) as string[]));
        if (sum && matched.length > 0) {
          setFormData((prev) => ({
            ...prev,
            rawLocation: sum.locationText,
            area: `${sum.totalAreaHa} ha`,
            yield: `${sum.totalYieldTons.toLocaleString('vi-VN')} tấn/năm`,
            selectedProductionUnitIds: unitIdsFromProd,
            selectedPlotIds: matched.map((p) => p.id),
            selectedPlots: matched,
            syncPlotsToProduct: prev.syncPlotsToProduct ?? true,
          }));
        }
      }
    }
  }, [formData.selectedProductId, formData.selectedPlots, allPlots, allProducts, resolvePlotsForProduct, setFormData]);

  const handleProductSelected = (product: ProductItem) => {
    const meta = findOcopCategoryMeta(product.category);
    const normalizedProdCode = normalizeProductGroupCode(product.product_group_code);
    const matchedStaticSet = normalizedProdCode
      ? OCOP_6_NHOM_NGANH_HANG.flatMap((g) => g.sets).find(
          (s) => `sp-${String(s.setNumber).padStart(2, '0')}` === toSubSetId(normalizedProdCode)
        )
      : undefined;
    const matchedDynamicSet = normalizedProdCode
      ? dynamicExtraSets.find((d) => d.code === normalizedProdCode)
      : undefined;
    const resolvedSubCategory =
      matchedStaticSet?.name || matchedDynamicSet?.name || meta.availableSets[0]?.name || '';
    const resolvedCategory = matchedStaticSet
      ? OCOP_6_NHOM_NGANH_HANG.find((g) => g.code === matchedStaticSet.groupCode)?.name || product.category
      : product.category;

    const packaging =
      typeof product.specification === 'string'
        ? product.specification
        : (product.specification as any)?.packaging ||
          (product.specification as any)?.package ||
          '';

    const regType =
      product.ocop_status === 'EXPIRED_RENEWAL'
        ? 'RE_EVALUATION'
        : product.ocop_status === 'CERTIFIED'
        ? 'UPGRADE'
        : 'FIRST_TIME';

    const targetStarVal =
      product.star_rating && product.star_rating >= 3
        ? String(Math.min(5, product.star_rating + 1))
        : '4';

    const matchedPlots = resolvePlotsForProduct(product);
    const plotSummary = summarizeSelectedPlots(matchedPlots);
    const unitIdsFromProd = product.production_unit_ids?.length
      ? product.production_unit_ids
      : product.production_unit_id
      ? [product.production_unit_id]
      : Array.from(new Set(matchedPlots.map((p) => p.production_unit_id).filter(Boolean) as string[]));

    setFormData((prev) => ({
      ...prev,
      selectedProductId: product.id,
      productName: product.product_name,
      productCode: product.product_code,
      productGroupCode: normalizedProdCode || inferProductGroupCodeFromText(resolvedSubCategory) || '',
      category: resolvedCategory,
      subCategory: resolvedSubCategory,
      rawLocation:
        plotSummary?.locationText ||
        product.puc_code ||
        product.farm_plot_name ||
        prev.rawLocation,
      area: plotSummary ? `${plotSummary.totalAreaHa} ha` : prev.area,
      yield: plotSummary
        ? `${plotSummary.totalYieldTons.toLocaleString('vi-VN')} tấn/năm`
        : prev.yield,
      selectedProductionUnitIds: unitIdsFromProd,
      selectedPlotIds: matchedPlots.map((p) => p.id),
      selectedPlots: matchedPlots,
      syncPlotsToProduct: true,
      packagingSpec: packaging || prev.packagingSpec,
      qualityStandard:
        product.standard_applied ||
        (product.quality_information as any)?.standard_applied ||
        prev.qualityStandard,
      brandName: product.brand || prev.brandName,
      gtinCode: product.gtin_barcode || prev.gtinCode,
      productStorySummary: product.product_story || prev.productStorySummary,
      registrationType: regType,
      targetStar: targetStarVal,
    }));

    setQuickPickNotice(
      matchedPlots.length > 0
        ? `Đã nạp đầy đủ thông tin và ${matchedPlots.length} thửa đất từ sản phẩm "${product.product_name}"!`
        : `Đã nạp đầy đủ thông tin từ sản phẩm "${product.product_name}" (Mã: ${product.product_code})!`
    );
    setTimeout(() => setQuickPickNotice(null), 5000);
  };

  const handlePlotSelectConfirm = (
    selectedPlots: any[],
    summary: { totalAreaHa: number; totalYieldTons: number; locationText: string; productionUnitIds?: string[] }
  ) => {
    setFormData((prev) => ({
      ...prev,
      rawLocation: summary.locationText,
      area: `${summary.totalAreaHa} ha`,
      yield: `${summary.totalYieldTons.toLocaleString('vi-VN')} tấn/năm`,
      selectedProductionUnitIds: summary.productionUnitIds || [],
      selectedPlotIds: selectedPlots.map((p) => p.id),
      selectedPlots: selectedPlots,
      syncPlotsToProduct: prev.syncPlotsToProduct ?? true,
    }));
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in">
      <div className="space-y-6">
        {/* Header Bước 2 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-3 gap-2">
          <div>
            <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600" /> 2. Thông tin sản phẩm đăng ký đánh giá
            </h3>
            <p className="text-[11.5px] text-slate-500 mt-0.5">
              Kê khai chuẩn hóa theo Biểu số 01 (Phiếu đăng ký) &amp; Biểu số 02 (Báo cáo tự đánh giá) — QĐ 148/QĐ-TTg.
            </p>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 self-start sm:self-auto">
            Chuẩn QĐ 148/QĐ-TTg • Biểu 01 &amp; 02
          </span>
        </div>

        {/* Nút hành động chọn nhanh từ danh mục sản phẩm OCOP của HTX */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-gradient-to-r from-emerald-50 via-teal-50/50 to-white border border-emerald-200 rounded-2xl gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-2xs">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-xs text-emerald-950 flex items-center gap-1.5">
                <span>Bạn đã khai báo sản phẩm trong kho OCOP của HTX?</span>
                <span className="text-[10px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-300">
                  Khuyến nghị
                </span>
              </div>
              <p className="text-[11px] text-emerald-800/80 mt-0.5">
                Chọn sản phẩm để tự động điền 100% tên, mã SKU, ngành hàng QĐ 148, mã PUC, GTIN và câu chuyện sản phẩm.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsProductPickerOpen(true)}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0 self-start sm:self-auto active:scale-98"
          >
            <Sparkles className="w-4 h-4 text-emerald-200" />
            <span>📦 Chọn Nhanh Từ Danh Mục HTX</span>
          </button>
        </div>

        {/* Thông báo nạp thông tin thành công */}
        {quickPickNotice && (
          <div className="p-3 bg-emerald-100/90 border border-emerald-300 rounded-xl text-xs text-emerald-900 flex items-center gap-2 animate-fade-in font-bold shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{quickPickNotice}</span>
          </div>
        )}

        {/* ================= KHỐI 1: ĐỊNH DANH SẢN PHẨM & PHÂN NHÓM 26 BỘ TIÊU CHÍ ================= */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
            A. Định danh &amp; Phân loại ngành hàng (Quyết định 148/QĐ-TTg)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-medium">
            <div className="md:col-span-2">
              <label className="block text-slate-700 font-bold mb-1">
                Tên sản phẩm OCOP đăng ký * <span className="text-slate-400 font-normal">(ghi đúng tên ghi trên nhãn bao bì thương phẩm)</span>
              </label>
              <input
                type="text"
                value={formData.productName}
                onChange={(e) => setFormData({ ...formData, productName: e.target.value })}
                placeholder="Ví dụ: Ớt Chuông Sweet Palermo Đỏ Đà Lạt"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-black text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Mã sản phẩm nội bộ HTX</label>
              <input
                type="text"
                value={formData.productCode}
                onChange={(e) => setFormData({ ...formData, productCode: e.target.value })}
                placeholder="SP-PALERMO-RED-01"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1 flex items-center justify-between">
                <span>Phân nhóm ngành hàng (6 nhóm theo QĐ 148) *</span>
                {selectedGroup && (
                  <span className="text-[10.5px] font-black text-emerald-600">
                    {selectedGroup.sets.length} bộ sản phẩm
                  </span>
                )}
              </label>
              <select
                value={formData.category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-emerald-900 font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="">-- Chọn ngành hàng OCOP --</option>
                {OCOP_6_NHOM_NGANH_HANG.map((group) => (
                  <option key={group.code} value={group.name}>
                    {group.shortName} ({group.sets.length} bộ tiêu chí)
                  </option>
                ))}
                {formData.category &&
                  !OCOP_6_NHOM_NGANH_HANG.some(
                    (g) => g.name === formData.category || g.shortName === formData.category
                  ) && <option value={formData.category}>{formData.category}</option>}
              </select>
            </div>

            {/* Dropdown Bộ tiêu chí chuyên biệt (động theo DB + danh mục QĐ 148) */}
            <div className="md:col-span-2">
              <label className="block text-slate-700 font-bold mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  Bộ tiêu chí sản phẩm (động theo các phiên bản đã phát hành) *
                </span>
                {(formData.productGroupCode || selectedSet) && (
                  <span className="text-[10.5px] font-mono font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Mã bộ: {normalizeProductGroupCode(formData.productGroupCode) || `SP${String(selectedSet?.setNumber ?? 0).padStart(2, '0')}`}
                  </span>
                )}
              </label>
              <select
                value={
                  dynamicExtraSets.some((d) => d.code === normalizeProductGroupCode(formData.productGroupCode))
                    ? normalizeProductGroupCode(formData.productGroupCode) || ''
                    : formData.subCategory || ''
                }
                onChange={(e) => handleSubCategoryChange(e.target.value)}
                disabled={!formData.category && dynamicExtraSets.length === 0}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-emerald-900 font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
              >
                <option value="">
                  {formData.category
                    ? `-- Chọn bộ tiêu chí trong ngành ${selectedGroup?.shortName || ''} --`
                    : '-- Vui lòng chọn phân nhóm ngành hàng trước --'}
                </option>
                {availableSets.map((s) => (
                  <option key={s.id} value={s.name}>
                    SP{s.setNumber.toString().padStart(2, '0')}: {s.name}
                  </option>
                ))}
                {dynamicExtraSets.length > 0 && (
                  <optgroup label="Bộ tiêu chí mở rộng từ CSDL">
                    {dynamicExtraSets.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code}: {d.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              {/* Chi tiết hướng dẫn bộ sản phẩm theo QĐ 148 */}
              {selectedSet && (
                <div className="mt-2 p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 space-y-1">
                  <div className="flex items-start gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>Phạm vi áp dụng (QĐ 148):</strong> {selectedSet.description}
                    </div>
                  </div>
                  <div className="pl-5 text-slate-600">
                    <span className="font-semibold text-slate-700">Ví dụ nông sản điển hình:</span>{' '}
                    {selectedSet.examples}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ================= KHỐI 2: ĐĂNG KÝ PHÂN CẤP & HẠNG SAO MỤC TIÊU (BIỂU SỐ 01) ================= */}
        <div className="space-y-3 pt-3 border-t">
          <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            B. Cấp độ đánh giá &amp; Hạng sao mục tiêu (Biểu số 01 — QĐ 148)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-medium">
            {/* Lần đăng ký đánh giá */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5 flex items-center gap-1.5">
                <CalendarCheck className="w-3.5 h-3.5 text-amber-600" />
                Lần đăng ký đánh giá * <span className="text-[10px] text-slate-400 font-normal">(Mục 4 Biểu 01)</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'FIRST_TIME', label: 'Lần đầu', desc: 'Sản phẩm mới' },
                  { value: 'UPGRADE', label: 'Nâng hạng', desc: 'Từ 3 lên 4-5 sao' },
                  { value: 'RE_EVALUATION', label: 'Đánh giá lại', desc: 'Hết hạn 36 tháng' },
                ].map((type) => {
                  const isSelected = (formData.registrationType || 'FIRST_TIME') === type.value;
                  return (
                    <button
                      key={type.value}
                      type="button"
                      onClick={() => setFormData({ ...formData, registrationType: type.value })}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-amber-500 bg-amber-50/80 text-amber-950 ring-2 ring-amber-400/30'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <div className="font-bold text-xs">{type.label}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{type.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hạng sao mục tiêu đề xuất */}
            <div>
              <label className="block text-slate-700 font-bold mb-1.5 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                Hạng sao mục tiêu đề xuất * <span className="text-[10px] text-slate-400 font-normal">(Thẩm quyền phân cấp)</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: '3', label: '3 Sao', desc: 'UBND Cấp Tỉnh (QĐ 1489)' },
                  { value: '4', label: '4 Sao', desc: 'UBND Cấp Tỉnh' },
                  { value: '5', label: '5 Sao', desc: 'Trung ương (Bộ NN&MT)' },
                ].map((star) => {
                  const isSelected = (formData.targetStar || '4') === star.value;
                  return (
                    <button
                      key={star.value}
                      type="button"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          targetStar: star.value,
                          evalLevel: star.value === '5' ? 'Trung ương' : 'Cấp tỉnh',
                        })
                      }
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/90 text-emerald-950 ring-2 ring-emerald-500/30'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <div className="font-black text-xs flex items-center gap-1 text-emerald-700">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {star.label}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{star.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* ================= KHỐI 3: VÙNG NGUYÊN LIỆU & QUY MÔ SẢN XUẤT ================= */}
        <div className="space-y-3 pt-3 border-t">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
              C. Vùng nguyên liệu &amp; Quy mô canh tác (Biểu số 02 — Phần II)
            </div>
            <button
              type="button"
              onClick={() => setIsPlotModalOpen(true)}
              className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-300 flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs self-start sm:self-auto active:scale-98"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              <span>🌾 Chọn từ CSDL Vùng trồng HTX</span>
              {formData.selectedPlotIds && formData.selectedPlotIds.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-emerald-600 text-white rounded-full text-[10px] font-black">
                  {formData.selectedPlotIds.length}
                </span>
              )}
            </button>
          </div>

          {((formData.selectedPlots && formData.selectedPlots.length > 0) ||
            (formData.selectedProductionUnitIds && formData.selectedProductionUnitIds.length > 0)) && (
            <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-900 space-y-2 animate-fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    {formData.selectedPlots && formData.selectedPlots.length > 0 ? (
                      <>
                        Đã liên kết <strong>{formData.selectedPlots.length} thửa đất</strong>
                        {formData.selectedProductionUnitIds && formData.selectedProductionUnitIds.length > 0
                          ? ` thuộc ${formData.selectedProductionUnitIds.length} vùng trồng`
                          : ' thuộc vùng trồng HTX'}
                      </>
                    ) : (
                      <>
                        Đã liên kết <strong>{formData.selectedProductionUnitIds?.length || 0} vùng trồng</strong> (Toàn bộ thửa thuộc các vùng trồng đã chọn)
                      </>
                    )}{' '}
                    (Tổng diện tích: <strong className="text-blue-950">{formData.area}</strong> &bull; Sản lượng:{' '}
                    <strong className="text-blue-950">{formData.yield}</strong>).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPlotModalOpen(true)}
                  className="text-blue-700 hover:text-blue-900 font-bold text-[11px] underline cursor-pointer shrink-0 ml-2"
                >
                  Chỉnh sửa danh sách thửa
                </button>
              </div>
              {formData.selectedProductId && (
                <label className="flex items-center gap-2 text-[11px] font-semibold text-blue-800 cursor-pointer pt-1 border-t border-blue-200/70">
                  <input
                    type="checkbox"
                    checked={formData.syncPlotsToProduct ?? true}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, syncPlotsToProduct: e.target.checked }))
                    }
                    className="rounded border-blue-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    Đồng bộ danh sách Vùng trồng / Thửa đất &amp; mã PUC này về Sản phẩm OCOP gốc (chỉ cho phép gắn lô tem GS1 từ đúng vùng/thửa đã chọn)
                  </span>
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-medium">
            <div className="md:col-span-3">
              <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                Vùng nguyên liệu canh tác / Mã số vùng trồng (PUC)
              </label>
              <input
                type="text"
                value={formData.rawLocation}
                onChange={(e) => setFormData({ ...formData, rawLocation: e.target.value })}
                placeholder="Ví dụ: Vùng trồng công nghệ cao Đạ Sar - Lạc Dương & Hòn Bồ - Đà Lạt (Mã PUC-VN-LĐ-018)"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Quy mô diện tích (ha)</label>
              <input
                type="text"
                value={formData.area}
                onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                placeholder="Ví dụ: 24.5 ha"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Sản lượng bình quân / năm</label>
              <input
                type="text"
                value={formData.yield}
                onChange={(e) => setFormData({ ...formData, yield: e.target.value })}
                placeholder="Ví dụ: 380 tấn/năm"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1.5">
                <Barcode className="w-3.5 h-3.5 text-slate-600" />
                Mã vạch GS1 / GTIN thương phẩm
              </label>
              <input
                type="text"
                value={formData.gtinCode || ''}
                onChange={(e) => setFormData({ ...formData, gtinCode: e.target.value })}
                placeholder="Ví dụ: 8938501234567"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono font-bold"
              />
            </div>
          </div>
        </div>

        {/* ================= KHỐI 4: QUY CÁCH ĐÓNG GÓI, TIÊU CHUẨN & SỞ HỮU TRÍ TUỆ (BIỂU 02) ================= */}
        <div className="space-y-3 pt-3 border-t">
          <div className="flex items-center gap-2 text-xs font-black text-slate-800 uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-purple-600"></span>
            D. Quy cách thương phẩm, Tiêu chuẩn &amp; Sở hữu trí tuệ (Biểu số 02 — Mục 7)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-medium">
            <div>
              <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-purple-600" />
                Quy cách đóng gói &amp; Khối lượng tịnh *
              </label>
              <input
                type="text"
                value={formData.packagingSpec || ''}
                onChange={(e) => setFormData({ ...formData, packagingSpec: e.target.value })}
                placeholder="Ví dụ: Túi Zip 500g định lượng & Thùng carton 5kg có xốp lưới chống dập"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Tiêu chuẩn chất lượng công bố áp dụng *
              </label>
              <input
                type="text"
                value={formData.qualityStandard || ''}
                onChange={(e) => setFormData({ ...formData, qualityStandard: e.target.value })}
                placeholder="Ví dụ: VietGAP (TCVN 11892-1:2017) & TCCS 01:2024/HTXTT"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold text-emerald-900"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-indigo-600" />
                Thương hiệu / Nhãn hiệu &amp; Tình trạng Sở hữu trí tuệ
              </label>
              <input
                type="text"
                value={formData.brandName || ''}
                onChange={(e) => setFormData({ ...formData, brandName: e.target.value })}
                placeholder="Ví dụ: Sweet Palermo - Giấy chứng nhận quyền sử dụng Nhãn hiệu chứng nhận Rau Đà Lạt"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-600" />
                Tóm tắt đặc tính cảm quan &amp; Nét độc đáo (Biểu số 02 — Phần II &amp; TC-B.2)
              </label>
              <textarea
                rows={2}
                value={formData.productStorySummary || ''}
                onChange={(e) => setFormData({ ...formData, productStorySummary: e.target.value })}
                placeholder="Ví dụ: Ớt chuông Sweet Palermo ngọt thanh không hăng cay, độ Brix ≥ 8, giàu Vitamin C, hình dáng xoắn dài đặc thù, canh tác VietGAP tại vùng đất cao nguyên khí hậu ôn đới mát mẻ quanh năm..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Nút hành động chuyển bước */}
      <div className="flex justify-between pt-4 border-t">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
        >
          Quay lại Bước 1
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!formData.selectedProductId}
          title={!formData.selectedProductId ? 'Vui lòng chọn một Sản phẩm OCOP từ danh mục trước khi tiếp tục' : undefined}
          className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-black text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer active:scale-98 transition-all"
        >
          {formData.selectedProductId
            ? <>Tiếp tục Bước 3: Hồ sơ minh chứng <ChevronRight className="w-4 h-4" /></>
            : <span>Chọn sản phẩm trước khi tiếp tục</span>}
        </button>
      </div>

      {/* Modal chọn vùng trồng & thửa đất từ CSDL HTX */}
      <FarmPlotMultiSelectModal
        isOpen={isPlotModalOpen}
        onClose={() => setIsPlotModalOpen(false)}
        selectedPlotIds={formData.selectedPlotIds || []}
        initialSelectedUnitIds={formData.selectedProductionUnitIds || []}
        onConfirm={handlePlotSelectConfirm}
      />

      {/* Modal chọn nhanh sản phẩm từ kho danh mục OCOP của HTX */}
      <ProductQuickPickerModal
        isOpen={isProductPickerOpen}
        onClose={() => setIsProductPickerOpen(false)}
        onSelectProduct={handleProductSelected}
        selectedProductId={formData.productCode}
      />
    </div>
  );
};
