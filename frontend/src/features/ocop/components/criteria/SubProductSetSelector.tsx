import React, { useMemo } from 'react';
import { CheckCircle2, FileEdit, Layers } from 'lucide-react';
import { OCOP_26_SUB_PRODUCT_SETS } from '../../data/criteriaCatalogData';
import type { CriteriaFrameworkVersionSummary } from '../../api/criteriaApi';
import { findSubProductSet, normalizeProductGroupCode } from '../../utils/productGroupCode';

interface SubProductSetSelectorProps {
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  selectedProductGroupCode: string;
  onSelectProductGroupCode: (groupCode: string) => void;
  /** Map mã bộ SP (bất kỳ: `SP01`, `SP27`, `DU-LICH-SO`...) -> các phiên bản DB thuộc Framework đang chọn */
  versionsByProductGroup?: Record<string, CriteriaFrameworkVersionSummary[]>;
  frameworkName?: string;
}

const getGroupStatus = (
  versions: CriteriaFrameworkVersionSummary[] | undefined
): 'PUBLISHED' | 'DRAFT' | 'ARCHIVED' | 'EMPTY' => {
  if (!versions || versions.length === 0) return 'EMPTY';
  if (versions.some((v) => v.status === 'PUBLISHED' || v.status === 'ACTIVE')) return 'PUBLISHED';
  if (versions.some((v) => v.status === 'DRAFT')) return 'DRAFT';
  return 'ARCHIVED';
};

const statusLabel = (st: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED' | 'EMPTY'): string => {
  if (st === 'PUBLISHED') return '✓ Đã phát hành';
  if (st === 'DRAFT') return '✎ Bản nháp';
  if (st === 'ARCHIVED') return 'Lưu trữ';
  return '○ Chưa nhập';
};

export const SubProductSetSelector: React.FC<SubProductSetSelectorProps> = ({
  selectedCategory,
  setSelectedCategory,
  selectedProductGroupCode,
  onSelectProductGroupCode,
  versionsByProductGroup,
  frameworkName,
}) => {
  const categoryTabs = [
    { id: 'FOOD', label: '🌾 Thực phẩm' },
    { id: 'DRINK', label: '🍵 Đồ uống' },
    { id: 'HERB', label: '🌿 Thảo dược' },
    { id: 'CRAFT', label: '🏺 Thủ công' },
    { id: 'PLANT', label: '👘 SV Cảnh & May' },
    { id: 'TOURISM', label: '🏡 Du lịch' },
  ];

  // Hợp nhất động toàn bộ bộ sản phẩm thực tế đã có trong DB (không giới hạn số bộ)
  const importedGroups = useMemo(() => {
    if (!versionsByProductGroup) return [];
    return Object.entries(versionsByProductGroup)
      .filter(([, vers]) => vers.length > 0)
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([code, vers]) => {
        const ref = findSubProductSet(code);
        const preferred =
          vers.find((v) => v.status === 'PUBLISHED' || v.status === 'ACTIVE') ||
          vers.find((v) => v.status === 'DRAFT') ||
          vers[0];
        return {
          code,
          name: preferred?.name || ref?.name.replace(/^Bộ sản phẩm:\s*/i, '') || code,
          status: getGroupStatus(vers),
          ref,
        };
      });
  }, [versionsByProductGroup]);

  const importedCodeSet = useMemo(() => new Set(importedGroups.map((g) => g.code)), [importedGroups]);

  const unimportedReferenceSets = useMemo(
    () =>
      OCOP_26_SUB_PRODUCT_SETS.filter((sub) => {
        const code = normalizeProductGroupCode(sub.id) || '';
        return !importedCodeSet.has(code);
      }),
    [importedCodeSet]
  );

  const activeNormalized = normalizeProductGroupCode(selectedProductGroupCode) || selectedProductGroupCode;
  const activeRef = findSubProductSet(activeNormalized);
  const activeVersions = versionsByProductGroup?.[activeNormalized];
  const activeStatus = getGroupStatus(activeVersions);
  const activeImported = importedGroups.find((g) => g.code === activeNormalized);

  return (
    <div className="space-y-4 mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-600" />
          Danh mục Bộ Sản Phẩm Chi Tiết {frameworkName ? `— ${frameworkName}` : ''}
        </div>
        <div className="flex items-center gap-2">
          {versionsByProductGroup && (
            <span className="pill-badge pill-green text-[10.5px]">
              Đã nhập trong DB: {importedGroups.length} bộ sản phẩm
            </span>
          )}
        </div>
      </div>

      {/* Thanh chọn nhanh các bộ sản phẩm đã có trong DB (hỗ trợ mọi mã SP kể cả ngoài 26 bộ tham chiếu) */}
      {importedGroups.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-600">
            Các bộ sản phẩm đã có trong Bộ tiêu chí này ({importedGroups.length}):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {importedGroups.map((item) => {
              const isSelected = item.code === activeNormalized;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    onSelectProductGroupCode(item.code);
                    if (item.ref) setSelectedCategory(item.ref.categoryKey);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-emerald-800 text-white border-emerald-900 shadow-xs'
                      : 'bg-white text-slate-800 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                  }`}
                >
                  <span className="font-mono">{item.code}</span>
                  <span className="max-w-[180px] truncate font-semibold">{item.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                      isSelected
                        ? 'bg-emerald-950/60 text-emerald-100'
                        : item.status === 'PUBLISHED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : item.status === 'DRAFT'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {item.status === 'PUBLISHED' ? 'Phát hành' : item.status === 'DRAFT' ? 'Nháp' : 'Lưu trữ'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Lọc nhanh theo 6 ngành hàng tham chiếu */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {categoryTabs.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          const catSubs = OCOP_26_SUB_PRODUCT_SETS.filter((s) => s.categoryKey === cat.id);
          const coveredInCat = versionsByProductGroup
            ? catSubs.filter((s) => {
                const code = normalizeProductGroupCode(s.id);
                return code && (versionsByProductGroup[code]?.length ?? 0) > 0;
              }).length
            : 0;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.id);
                const firstCovered = versionsByProductGroup
                  ? catSubs.find((s) => {
                      const code = normalizeProductGroupCode(s.id);
                      return code && (versionsByProductGroup[code]?.length ?? 0) > 0;
                    })
                  : undefined;
                const target = firstCovered || catSubs[0];
                if (target) {
                  const code = normalizeProductGroupCode(target.id);
                  if (code) onSelectProductGroupCode(code);
                }
              }}
              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-emerald-900 text-white border-emerald-950 font-bold shadow-xs ring-2 ring-emerald-500/30'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
              }`}
            >
              <div className="text-xs font-black">{cat.label}</div>
              <div className={`text-[10px] mt-0.5 ${isSelected ? 'text-emerald-200' : 'text-slate-500'}`}>
                {versionsByProductGroup ? `${coveredInCat} bộ đã nhập` : 'Ngành hàng'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Dropdown động hợp nhất Bộ sản phẩm trong DB + Danh mục tham chiếu chưa nhập */}
      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <label className="block text-xs font-black text-slate-800 shrink-0">
            Chọn Bộ Sản Phẩm Chi Tiết:
          </label>
          <select
            aria-label="Chọn Bộ Sản Phẩm Chi Tiết"
            value={activeNormalized}
            onChange={(e) => {
              const code = e.target.value;
              onSelectProductGroupCode(code);
              const found = findSubProductSet(code);
              if (found) setSelectedCategory(found.categoryKey);
            }}
            className="w-full md:w-auto flex-1 p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none shadow-xs cursor-pointer"
          >
            {importedGroups.length > 0 && (
              <optgroup label={`Đã nhập trong Bộ tiêu chí này (${importedGroups.length})`}>
                {importedGroups.map((item) => (
                  <option key={`imp-${item.code}`} value={item.code}>
                    {item.code}. {item.name} [{statusLabel(item.status)}]
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Danh mục tham chiếu QĐ 148 (chưa nhập trong bộ này)">
              {unimportedReferenceSets.map((sub) => {
                const code = normalizeProductGroupCode(sub.id) || sub.id;
                return (
                  <option key={sub.id} value={code}>
                    {code}. {sub.name.replace(/^Bộ sản phẩm:\s*/i, '')} [○ Chưa nhập]
                  </option>
                );
              })}
            </optgroup>
          </select>
        </div>

        {/* Selected Sub-Set Info Box */}
        <div className="p-3 bg-emerald-50/90 border border-emerald-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="font-extrabold text-emerald-950">
              Đang chọn: {activeNormalized} —{' '}
              {activeImported?.name || activeRef?.name.replace(/^Bộ sản phẩm:\s*/i, '') || 'Bộ sản phẩm tùy chỉnh'}
            </span>
            {activeRef && (
              <div className="text-[11px] text-emerald-800 mt-0.5">
                Ví dụ áp dụng: <span className="font-semibold italic">{activeRef.example}</span>
              </div>
            )}
          </div>
          <div className="shrink-0 flex items-center gap-1.5">
            {versionsByProductGroup && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${
                  activeStatus === 'PUBLISHED'
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                    : activeStatus === 'DRAFT'
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : activeStatus === 'ARCHIVED'
                    ? 'bg-slate-200 border-slate-300 text-slate-700'
                    : 'bg-white border-slate-300 text-slate-600'
                }`}
              >
                {activeStatus === 'PUBLISHED' && <CheckCircle2 className="w-3 h-3" />}
                {activeStatus === 'DRAFT' && <FileEdit className="w-3 h-3" />}
                {statusLabel(activeStatus)}
              </span>
            )}
            {activeRef && (
              <span className="pill-badge pill-green border border-emerald-300 text-[10.5px]">
                📄 Phụ lục III - {activeRef.page}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
