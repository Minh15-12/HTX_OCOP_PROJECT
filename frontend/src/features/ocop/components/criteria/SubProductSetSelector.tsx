import React from 'react';
import { CheckCircle2, FileEdit, Layers } from 'lucide-react';
import { OcopSubProductSet, OCOP_26_SUB_PRODUCT_SETS } from '../../data/criteriaCatalogData';
import type { CriteriaFrameworkVersionSummary } from '../../api/criteriaApi';
import { normalizeProductGroupCode } from '../../utils/productGroupCode';

interface SubProductSetSelectorProps {
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  selectedSubSetId: string;
  setSelectedSubSetId: (subId: string) => void;
  activeSubSet?: OcopSubProductSet;
  /** Map `SP01`..`SP26` -> phiên bản DB tương ứng trong Bộ tiêu chí tổng thể đang chọn */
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
  selectedSubSetId,
  setSelectedSubSetId,
  activeSubSet,
  versionsByProductGroup,
  frameworkName,
}) => {
  const categoryTabs = [
    { id: 'FOOD', label: '🌾 Thực phẩm', total: 10 },
    { id: 'DRINK', label: '🍵 Đồ uống', total: 7 },
    { id: 'HERB', label: '🌿 Thảo dược', total: 3 },
    { id: 'CRAFT', label: '🏺 Thủ công', total: 2 },
    { id: 'PLANT', label: '👘 SV Cảnh & May', total: 3 },
    { id: 'TOURISM', label: '🏡 Du lịch', total: 1 },
  ];

  const totalCovered = versionsByProductGroup
    ? OCOP_26_SUB_PRODUCT_SETS.filter((s) => {
        const code = normalizeProductGroupCode(s.id);
        return code && (versionsByProductGroup[code]?.length ?? 0) > 0;
      }).length
    : 0;

  const activeGroupCode = activeSubSet ? normalizeProductGroupCode(activeSubSet.id) : null;
  const activeVersions = activeGroupCode && versionsByProductGroup ? versionsByProductGroup[activeGroupCode] : undefined;
  const activeStatus = getGroupStatus(activeVersions);

  return (
    <div className="space-y-4 mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-600" />
          26 Bộ Sản Phẩm Chi Tiết {frameworkName ? `— ${frameworkName}` : '(Phụ lục III)'}
        </div>
        <div className="flex items-center gap-2">
          {versionsByProductGroup && (
            <span className="pill-badge pill-green text-[10.5px]">
              Đã nhập trong DB: {totalCovered} / 26 bộ SP
            </span>
          )}
        </div>
      </div>

      {/* Major Category Tabs */}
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
                if (target) setSelectedSubSetId(target.id);
              }}
              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-emerald-900 text-white border-emerald-950 font-bold shadow-xs ring-2 ring-emerald-500/30'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
              }`}
            >
              <div className="text-xs font-black">{cat.label}</div>
              <div
                className={`text-[10px] mt-0.5 ${
                  isSelected ? 'text-emerald-200' : 'text-slate-500'
                }`}
              >
                {versionsByProductGroup ? `${coveredInCat}/${cat.total} đã nhập` : `${cat.total} Bộ SP`}
              </div>
            </button>
          );
        })}
      </div>

      {/* 26 Sub-Product Sets Dropdown Selector */}
      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <label className="block text-xs font-black text-slate-800 shrink-0">
            Chọn Bộ Sản Phẩm Chi Tiết (SP01 - SP26):
          </label>
          <select
            aria-label="Chọn Bộ Sản Phẩm Chi Tiết"
            value={selectedSubSetId}
            onChange={(e) => {
              const subId = e.target.value;
              setSelectedSubSetId(subId);
              const found = OCOP_26_SUB_PRODUCT_SETS.find((s) => s.id === subId);
              if (found) setSelectedCategory(found.categoryKey);
            }}
            className="w-full md:w-auto flex-1 p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none shadow-xs cursor-pointer"
          >
            {OCOP_26_SUB_PRODUCT_SETS.map((sub) => {
              const code = normalizeProductGroupCode(sub.id) || '';
              const st = versionsByProductGroup ? getGroupStatus(versionsByProductGroup[code]) : null;
              const prefix = sub.stt < 10 ? `0${sub.stt}` : sub.stt;
              return (
                <option key={sub.id} value={sub.id}>
                  {prefix}. {sub.name.replace(/^Bộ sản phẩm:\s*/i, '')}
                  {st ? ` [${statusLabel(st)}]` : ` (${sub.page})`}
                </option>
              );
            })}
          </select>
        </div>

        {/* Selected Sub-Set Info Box */}
        {activeSubSet && (
          <div className="p-3 bg-emerald-50/90 border border-emerald-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="font-extrabold text-emerald-950">
                Đang chọn: {activeGroupCode} — {activeSubSet.name.replace(/^Bộ sản phẩm:\s*/i, '')}
              </span>
              <div className="text-[11px] text-emerald-800 mt-0.5">
                Ví dụ áp dụng: <span className="font-semibold italic">{activeSubSet.example}</span>
              </div>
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
              <span className="pill-badge pill-green border border-emerald-300 text-[10.5px]">
                📄 Phụ lục III - {activeSubSet.page}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
